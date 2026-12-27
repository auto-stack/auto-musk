"""Verification harness for PLAN-151: @deepseek-ai/dsh-util-file-drag (1/1 complete)."""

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


def _run_verify(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan151UtilFileDragTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-151-src-") as td:
            res = _run_verify(
                "check-source",
                "151",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=151", res.stdout)

        pkg_root = ROOT / "packages" / "util" / "file-drag"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-151-tamper-") as td:
            tmp_root = Path(td) / "repo"
            shutil.copytree(
                ROOT,
                tmp_root,
                ignore=shutil.ignore_patterns(".git", ".tmp-*", "__pycache__", "target"),
            )
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "02cc43cba86a4ded2f3b066c8c85177a953f7501"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "151",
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
                "skip_compatible_check",
                "packages/util/file-drag/src/index.at",
                'if suffix == "" || (preferred != "" && !compatible) {',
                'if suffix == "" || preferred != "" {',
            ),
            (
                "skip_win_reserved_superscript",
                "packages/util/file-drag/src/index.at",
                "return (d >= 0x31 && d <= 0x39) || d == 0xb9 || d == 0xb2 || d == 0xb3",
                "return (d >= 0x31 && d <= 0x39)",
            ),
            (
                "wrong_ext_tail_cap",
                "packages/util/file-drag/src/index.at",
                "var ext_tail = fd_truncate_utf8(tail, 32)",
                "var ext_tail = fd_truncate_utf8(tail, 16)",
            ),
            (
                "skip_explicit_ext_strip_invalid",
                "packages/util/file-drag/src/index.at",
                "if is_az || is_dig || u == 0x5f || u == 0x2d {",
                "if u > 0 {",
            ),
            (
                "wrong_utf8_total_budget",
                "packages/util/file-drag/src/index.at",
                "var head = fd_truncate_utf8(stem, 255 - ext_bytes)",
                "var head = fd_truncate_utf8(stem, 200 - ext_bytes)",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-151-mut-{name}-") as td:
                tmp_root = Path(td) / "repo"
                shutil.copytree(
                    ROOT,
                    tmp_root,
                    ignore=shutil.ignore_patterns(".git", ".tmp-*", "__pycache__", "target"),
                )
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "151",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(out_dir),
                )
                return name, res.returncode, f"{res.stdout}\n{res.stderr}"

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} wrong error:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-151-cmp-") as td:
            res = _run_verify(
                "compare",
                "151",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=151", res.stdout)


if __name__ == "__main__":
    unittest.main()
