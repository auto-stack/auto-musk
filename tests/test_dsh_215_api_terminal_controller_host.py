"""Verification harness for PLAN-215: @deepseek-ai/dsh-api-terminal-controller Host (8/16)."""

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


class Plan215ApiTerminalControllerHostTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-215-src-") as td:
            res = _run_verify(
                "check-source",
                "215",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=215", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "terminal-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-215-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "a782ce8428ccb7d52f8aec16ce666dea4ffaea40"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "215",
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
                "agent_close_skip_control_check",
                "packages/api/terminal-controller/src/agent.at",
                'if ctrl.tag() != TAG_STR || ctrl.as_str() != "agent" {',
                "if false {",
            ),
            (
                "terminal_skip_typed_takeover",
                "packages/api/terminal-controller/src/terminal.at",
                'if typed && cur_ctrl == "agent" {',
                "if false {",
            ),
            (
                "terminal_wrong_read_only_reason",
                "packages/api/terminal-controller/src/terminal.at",
                'det2.set_str("reason", JsVal.of_str("read-only"))',
                'det2.set_str("reason", JsVal.of_str("not-running"))',
            ),
            (
                "terminal_skip_screen_disposed_guard",
                "packages/api/terminal-controller/src/terminal.at",
                'if bt_to_bool(bt_gp(raw, "screenDisposed")) {',
                "if false {",
            ),
            (
                "index_skip_max_terminals_check",
                "packages/api/terminal-controller/src/index.at",
                "if count >= limit {",
                "if false {",
            ),
            (
                "index_skip_max_agent_terminals_check",
                "packages/api/terminal-controller/src/index.at",
                "if cnt >= max_ag {",
                "if false {",
            ),
            (
                "index_skip_closed_id_check",
                "packages/api/terminal-controller/src/index.at",
                'if tc_has_own(tc_gp(owner, "closedIds"), id) {',
                "if false {",
            ),
            (
                "index_skip_history_cleanup",
                "packages/api/terminal-controller/src/index.at",
                'var keeps_history = plat == "posix" && mode == "workspace-write"',
                "var keeps_history = false",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-215-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "215",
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

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, combined in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!")
            self.assertIn("TS vs Auto divergence", combined, f"mutation {name} failed wrong way:\n{combined}")

    def test_04_compare_full(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-215-cmp-") as td:
            res = _run_verify(
                "compare",
                "215",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=215", res.stdout)


if __name__ == "__main__":
    unittest.main()
