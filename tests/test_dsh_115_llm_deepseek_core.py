from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import tomllib
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DSH_REPO = pathlib.Path("D:/github/deepseek-harness")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"

ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def run_cmd(cmd: list[str], cwd: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        cwd=str(cwd or REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def run_verify(args: list[str], root: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    base = root or REPO_ROOT
    return run_cmd([sys.executable, "-B", str(base / "tools" / "dsh" / "verify.py"), *args], cwd=base)


def make_isolated_root(dest: pathlib.Path) -> pathlib.Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(REPO_ROOT / rel, dest / rel)
    return dest


class Plan115LlmDeepSeekCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh115-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "115", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=115", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 8)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(len(lock_data["leaves"]["115"]["scc_deferred_sources"]), 20)

        pkg_root = REPO_ROOT / "packages" / "llm" / "llm-deepseek"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/llm/llm-deepseek/pac.at",
            "packages/llm/llm-deepseek/src/types.at",
            "packages/llm/llm-deepseek/src/wire_types.at",
            "packages/llm/llm-deepseek/src/defaults.at",
            "packages/llm/llm-deepseek/src/models.at",
            "packages/llm/llm-deepseek/src/image_tokens.at",
            "packages/llm/llm-deepseek/src/request_pricing.at",
            "packages/llm/llm-deepseek/src/model_info.at",
            "packages/llm/llm-deepseek/src/credential.at",
            "packages/llm/llm-deepseek/src/config.at",
            "packages/llm/llm-deepseek/tests/llm_deepseek_core.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh115-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "630ccea010c8216df0f24525eea4ecb26662bb3a"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "115", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh115-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            target_path = iso / "packages" / "llm" / "llm-deepseek" / "src" / "config.at"
            text = target_path.read_text(encoding="utf-8")
            old_imp = "use util_values.index.deep_equal_json"
            self.assertEqual(text.count(old_imp), 1)
            target_path.write_text(
                text.replace(old_imp, "use util_values.core.deep_equal_json", 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "115", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        mutations = (
            (
                "config_public_base_url",
                "packages/llm/llm-deepseek/src/config.at",
                'pub const PUBLIC_BASE_URL Str = "https://api.deepseek.com/anthropic"',
                'pub const PUBLIC_BASE_URL Str = "https://api.deepseek.com/v1"',
            ),
            (
                "model_info_default_effort",
                "packages/llm/llm-deepseek/src/model_info.at",
                'var def_eff = "high"',
                'var def_eff = "low"',
            ),
            (
                "credential_service_authoritative",
                "packages/llm/llm-deepseek/src/credential.at",
                'if !is_nullable(credentials) {',
                'if false {',
            ),
            (
                "image_tokens_min_pixels",
                "packages/llm/llm-deepseek/src/image_tokens.at",
                'const MIN_PIXELS f64 = 295936.0d // 544 * 544',
                'const MIN_PIXELS f64 = 10000.0d // 100 * 100',
            ),
            (
                "request_pricing_max_dim",
                "packages/llm/llm-deepseek/src/request_pricing.at",
                'pub const REQUEST_IMAGE_MAX_DIMENSION int = 4096',
                'pub const REQUEST_IMAGE_MAX_DIMENSION int = 2048',
            ),
        )

        for name, rel, old, _new in mutations:
            src = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src.count(old), 1, f"anchor not unique for {name}: {old}")

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh115-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                target.write_text(src.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "115", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return name, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} unexpectedly survived:\n{output}")


if __name__ == "__main__":
    unittest.main()
