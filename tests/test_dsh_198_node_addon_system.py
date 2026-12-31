"""Verification test suite for PLAN-198 (`@deepseek-ai/node-addon-system`)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
VERIFY = ROOT / "tools" / "dsh" / "verify.py"

FORBIDDEN_TOKENS = ("use.rs", 'extern "C"', "prop_own_value")


def _run_verify(*args: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=str(cwd or ROOT),
        text=True,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
    )


def _make_isolated_root(dst: Path) -> Path:
    def ignore(_dir: str, names: list[str]) -> set[str]:
        return {n for n in names if n in {".git", ".worktrees", ".wt", "target", "__pycache__", "node_modules"}}

    for name in ("upstream", "vendor", "packages", "tools"):
        src = ROOT / name
        if src.exists():
            shutil.copytree(src, dst / name, ignore=ignore)
    return dst


class Plan198NodeAddonSystemTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-198-src-") as td:
            res = _run_verify(
                "check-source",
                "198",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=198", res.stdout)

        pkg_dir = ROOT / "packages" / "native" / "node-addon-system"
        rs_files = list(pkg_dir.rglob("*.rs"))
        self.assertEqual(rs_files, [], f"unexpected .rs files: {rs_files}")
        for f in sorted(pkg_dir.rglob("*")):
            if not f.is_file():
                continue
            raw = f.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF found in {f}")
            txt = raw.decode("utf-8")
            for tok in FORBIDDEN_TOKENS:
                self.assertNotIn(tok, txt, f"forbidden token {tok!r} in {f}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-198-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "5a6c5f955f435f77c0f3941ca2cf97af50c6def4"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "198",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertNotEqual(res.returncode, 0, "tampered source_blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "wrong_launcher_failure_exit",
                "packages/native/node-addon-system/src/index.at",
                "pub const LAUNCHER_FAILURE_EXIT int = 125",
                "pub const LAUNCHER_FAILURE_EXIT int = 127",
            ),
            (
                "swap_ro_rw_flag",
                "packages/native/node-addon-system/src/index.at",
                'out.arr_push(JsVal.of_str("--ro"))',
                'out.arr_push(JsVal.of_str("--rw"))',
            ),
            (
                "wrong_launcher_bin",
                "packages/native/node-addon-system/src/index.at",
                'pub const LAUNCHER_BIN Str = "landlock-run"',
                'pub const LAUNCHER_BIN Str = "landlock-bad"',
            ),
            (
                "probe_non_zero_full",
                "packages/native/node-addon-system/src/index.at",
                'if status.tag() != TAG_INT || status.as_int() != 0 {\n        return "unusable"\n    }',
                'if status.tag() != TAG_INT || status.as_int() != 0 {\n        return "full"\n    }',
            ),
            (
                "wrong_flock_unsupported_code",
                "packages/native/node-addon-system/src/flock.at",
                'throw_js_val(fl_make_err(msg, "ERR_FLOCK_UNSUPPORTED_PLATFORM", false, 0))',
                'throw_js_val(fl_make_err(msg, "ERR_WRONG", false, 0))',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-198-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "198",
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
        with tempfile.TemporaryDirectory(prefix="dsh-198-cmp-") as td:
            res = _run_verify(
                "compare",
                "198",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=198", res.stdout)


if __name__ == "__main__":
    unittest.main()
