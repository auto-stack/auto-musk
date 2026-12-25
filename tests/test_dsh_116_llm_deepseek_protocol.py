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


class Plan116LlmDeepSeekProtocolTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh116-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "116", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=116", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 6)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(len(lock_data["leaves"]["116"]["scc_deferred_sources"]), 13)

        pkg_root = REPO_ROOT / "packages" / "llm" / "llm-deepseek"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/llm/llm-deepseek/pac.at",
            "packages/llm/llm-deepseek/src/transport.at",
            "packages/llm/llm-deepseek/src/messages_api.at",
            "packages/llm/llm-deepseek/src/request_extensions.at",
            "packages/llm/llm-deepseek/src/replay.at",
            "packages/llm/llm-deepseek/src/serialize.at",
            "packages/llm/llm-deepseek/src/sse.at",
            "packages/llm/llm-deepseek/src/translate.at",
            "packages/llm/llm-deepseek/tests/llm_deepseek_protocol.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh116-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "f08412c0e9f20deef48c164be5784b24d0f49b11"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "116", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh116-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            target_path = iso / "packages" / "llm" / "llm-deepseek" / "src" / "serialize.at"
            text = target_path.read_text(encoding="utf-8")
            old_imp = "use util_crypto.index.bytes_to_base64"
            self.assertEqual(text.count(old_imp), 1)
            target_path.write_text(
                text.replace(old_imp, "use util_crypto.other.bytes_to_base64", 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "116", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        mutations = (
            (
                "transport_auth_status",
                "packages/llm/llm-deepseek/src/transport.at",
                'out_code = "AUTH"',
                'out_code = "QUOTA"',
            ),
            (
                "messages_api_v1_check",
                "packages/llm/llm-deepseek/src/messages_api.at",
                'if ma_ends_with(pn, "/v1") {',
                'if false {',
            ),
            (
                "replay_block_count_check",
                "packages/llm/llm-deepseek/src/replay.at",
                'if raw_blocks.tag() != TAG_ARRAY || raw_blocks.arr_len() != content.arr_len() {',
                'if false {',
            ),
            (
                "serialize_tool_result_order",
                "packages/llm/llm-deepseek/src/serialize.at",
                'var wire_role = role\n                if role == "tool" { wire_role = "user" }',
                'var wire_role = role',
            ),
            (
                "translate_refusal_usage",
                "packages/llm/llm-deepseek/src/translate.at",
                'if refused_v.tag() != TAG_UNDEFINED {\n        var uc = JsVal.of_object()',
                'if false {\n        var uc = JsVal.of_object()',
            ),
        )

        for name, rel, old, _new in mutations:
            src = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src.count(old), 1, f"anchor not unique for {name}: {old}")

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh116-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                target.write_text(src.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "116", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return name, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} unexpectedly survived:\n{output}")


if __name__ == "__main__":
    unittest.main()
