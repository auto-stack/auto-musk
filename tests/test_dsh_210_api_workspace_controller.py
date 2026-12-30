"""Verification harness for PLAN-210: @deepseek-ai/dsh-api-workspace-controller host (7/10)."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERIFY = ROOT / "tools" / "dsh" / "verify.py"
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def _make_isolated_root(dest: Path) -> Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(
            ROOT / rel,
            dest / rel,
            ignore=shutil.ignore_patterns("__pycache__", ".tmp-*", "target"),
        )
    return dest


def _run_verify(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan210ApiWorkspaceControllerTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-210-src-") as td:
            res = _run_verify(
                "check-source",
                "210",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=210", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "workspace-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-210-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "f275eb3d121b1f69dc47de1d096c56bcbfd5d09c"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "210",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
                "--out-dir",
                str(out_dir),
            )
            self.assertNotEqual(res.returncode, 0, "tampered blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "default_ws_wrong_title_match",
                "packages/api/workspace-controller/src/default_workspace.at",
                "if title == DEFAULT_WORKSPACE_DIRECTORY {",
                "if false {",
            ),
            (
                "default_dir_accepts_rooted_win",
                "packages/api/workspace-controller/src/default_directory.at",
                'if !is_abs || (is_win && (root == "\\\\" || root == "/")) {',
                "if !is_abs {",
            ),
            (
                "picker_skips_name_validation",
                "packages/api/workspace-controller/src/directory_picker.at",
                'if dp_trim(nm.clone()).len() == 0 || nm == "." || nm == ".." || dp_has_slash(nm) {',
                "if false {",
            ),
            (
                "picker_wrong_cancelled_code",
                "packages/api/workspace-controller/src/directory_picker.at",
                'return remote_error_create("gateway/cancelled", cancelled, JsVal.of_object(), opts)',
                'return remote_error_create("gateway/internal", cancelled, JsVal.of_object(), opts)',
            ),
            (
                "commands_skip_blank_rename",
                "packages/api/workspace-controller/src/commands.at",
                "if title.len() == 0 {",
                "if false {",
            ),
            (
                "commands_wrong_conflict_code",
                "packages/api/workspace-controller/src/commands.at",
                '"workspace/name-conflict"',
                '"workspace/not-found"',
            ),
            (
                "index_wrong_remote_method_key",
                "packages/api/workspace-controller/src/index.at",
                'marker.set_str("method", JsVal.of_str(name))',
                'marker.set_str("name", JsVal.of_str(name))',
            ),
            (
                "index_revoke_emits_remove",
                "packages/api/workspace-controller/src/index.at",
                'var base = wi_call_0(wi_gp(feed.share(), "baseline"), feed)\n                        emitted = JsVal.of_object()\n                        emitted.set_str("type", JsVal.of_str("replace"))',
                'var base = wi_call_0(wi_gp(feed.share(), "baseline"), feed)\n                        emitted = JsVal.of_object()\n                        emitted.set_str("type", JsVal.of_str("remove"))',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-210-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "210",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(out_dir),
                )
                return (name, res.returncode, res.stdout + "\n" + res.stderr)

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, combined in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!")
            self.assertIn("TS vs Auto divergence", combined, f"mutation {name} failed wrong way:\n{combined}")

    def test_04_compare_full(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-210-cmp-") as td:
            res = _run_verify(
                "compare",
                "210",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=210", res.stdout)


if __name__ == "__main__":
    unittest.main()
