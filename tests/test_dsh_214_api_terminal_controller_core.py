"""Verification harness for PLAN-214: @deepseek-ai/dsh-api-terminal-controller core Host modules (5/16)."""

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


class Plan214ApiTerminalControllerCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-214-src-") as td:
            res = _run_verify(
                "check-source",
                "214",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=214", res.stdout)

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
        with tempfile.TemporaryDirectory(prefix="dsh-214-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "80a70bceef0a827f354b34c139ed8008f45ccf87"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "214",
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
                "screen_skip_wrap_join",
                "packages/api/terminal-controller/src/screen.at",
                "if has_current && is_wrapped {",
                "if false {",
            ),
            (
                "screen_skip_byte_bound",
                "packages/api/terminal-controller/src/screen.at",
                "if bytes + next > max_bytes {",
                "if false {",
            ),
            (
                "shells_wrong_pwsh_arg",
                "packages/api/terminal-controller/src/shells.at",
                'args.arr_push(JsVal.of_str("-NoLogo"))',
                'args.arr_push(JsVal.of_str("-i"))',
            ),
            (
                "shells_swallow_all_errors",
                "packages/api/terminal-controller/src/shells.at",
                'if nm.tag() == TAG_STR && nm.as_str() == "SubprocessExecutableNotFoundError" {',
                "if nm.tag() == TAG_STR {",
            ),
            (
                "stream_skip_overflow_guard",
                "packages/api/terminal-controller/src/stream.at",
                "if cur_bytes + sz > max_bytes {",
                "if false {",
            ),
            (
                "stream_skip_finish_drain",
                "packages/api/terminal-controller/src/stream.at",
                "if !st_is_active(raw.share()) {",
                "if st_gp(raw.share(), \"closed\").as_bool() {",
            ),
            (
                "retention_ignore_holders",
                "packages/api/terminal-controller/src/retention.at",
                "if !closing && (holders.arr_len() > 0 || unattended == 0.0d) {",
                "if !closing && unattended == 0.0d {",
            ),
            (
                "retention_wrong_unavailable_code",
                "packages/api/terminal-controller/src/retention.at",
                '"terminal/unavailable"',
                '"terminal/closed"',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-214-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "214",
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
        with tempfile.TemporaryDirectory(prefix="dsh-214-cmp-") as td:
            res = _run_verify(
                "compare",
                "214",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=214", res.stdout)


if __name__ == "__main__":
    unittest.main()
