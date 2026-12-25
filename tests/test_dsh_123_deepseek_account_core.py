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


class Plan123DeepSeekAccountCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh123-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "123", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=123", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 6)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(
                lock_data["leaves"]["123"]["scc_deferred_sources"],
                ["packages/credentials/deepseek-account/src/index.ts"],
            )

        pkg_root = REPO_ROOT / "packages" / "credentials" / "deepseek-account"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/credentials/deepseek-account/pac.at",
            "packages/credentials/deepseek-account/src/types.at",
            "packages/credentials/deepseek-account/src/client_metadata.at",
            "packages/credentials/deepseek-account/src/protocol.at",
            "packages/credentials/deepseek-account/src/details.at",
            "packages/credentials/deepseek-account/src/notifications.at",
            "packages/credentials/deepseek-account/src/account_tasks.at",
            "packages/credentials/deepseek-account/src/logout.at",
            "packages/credentials/deepseek-account/tests/dsh_deepseek_account_core.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh123-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "b7a6a234a6a5838c7f935cf2e69d796a33dccd28"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "123", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh123-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            target_path = iso / "packages" / "credentials" / "deepseek-account" / "src" / "account_tasks.at"
            text = target_path.read_text(encoding="utf-8")
            old_imp = "use dsh_llm.index.is_llm_error"
            self.assertEqual(text.count(old_imp), 1)
            target_path.write_text(
                text.replace(old_imp, "use dsh_llm.other.is_llm_error", 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "123", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        mutations = (
            (
                "protocol_40003_unauth_skipped",
                "packages/credentials/deepseek-account/src/protocol.at",
                "if code_v.tag() == TAG_INT && code_v.as_int() == 40003 && has_auth {",
                "if false {",
            ),
            (
                "protocol_body_limit_skipped",
                "packages/credentials/deepseek-account/src/protocol.at",
                "if cur_size > MAX_RESPONSE_BYTES {",
                "if false {",
            ),
            (
                "details_unauth_swallowed",
                "packages/credentials/deepseek-account/src/details.at",
                "if is_account_unauthorized_error(err.share()) {",
                "if false {",
            ),
            (
                "notifications_id_mismatch_accepted",
                "packages/credentials/deepseek-account/src/notifications.at",
                'if nf_gp(item.share(), "id").as_str() != expected_id {',
                "if false {",
            ),
            (
                "account_tasks_provider_guard_skipped",
                "packages/credentials/deepseek-account/src/account_tasks.at",
                'return prov.tag() == TAG_STR && prov.as_str() == "deepseek-account"',
                "return true",
            ),
        )

        for name, rel, old, _new in mutations:
            src = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src.count(old), 1, f"anchor not unique for {name}: {old}")

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh123-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                target.write_text(src.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "123", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return name, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} unexpectedly survived:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh123-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "123", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("compare PASS plan=123", proc.stdout)


if __name__ == "__main__":
    unittest.main()
