"""Verification harness for PLAN-208: @deepseek-ai/dsh-client-store (full package 2/2)."""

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


class Plan208ClientStoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-208-src-") as td:
            res = _run_verify(
                "check-source",
                "208",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=208", res.stdout)

        pkg_root = ROOT / "packages" / "client" / "store"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-208-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "09414e95e68895021df4aded5b3f42ea7f2c9c66"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "208",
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
                "shallow_equal_ignores_neg_zero",
                "packages/client/store/src/index.at",
                "if ta == TAG_NEG_ZERO || tb == TAG_NEG_ZERO {",
                "if false {",
            ),
            (
                "notify_swallow_stops_loop",
                "packages/client/store/src/index.at",
                'cs_report_error(label.clone() + " subscriber failed:", err)',
                'cs_report_error(label.clone() + " subscriber failed:", err)\n            return',
            ),
            (
                "raf_flush_double_schedules",
                "packages/client/store/src/index.at",
                'if cs_gp(st.share(), "scheduled").as_bool() {',
                "if false {",
            ),
            (
                "dev_freeze_skipped_outside_prod",
                "packages/client/store/src/index.at",
                "if cs_is_production() {\n        return value\n    }",
                "if true {\n        return value\n    }",
            ),
            (
                "persist_scope_key_missing_suffix",
                "packages/client/store/src/index.at",
                'persist_key = JsVal.of_str(decl_p.as_str() + "." + scope_v.as_str())',
                "persist_key = decl_p",
            ),
            (
                "shallow_equal_ignores_value_diff",
                "packages/client/store/src/index.at",
                "if !cs_object_is(va, vb) {\n            return false\n        }",
                "if false {\n            return false\n        }",
            ),
            (
                "skip_arr_flush_children",
                "packages/client/store/src/index.at",
                "cs_draft_flush_arr_children(did, copy.share())",
                "var _skip_flush = 0",
            ),
            (
                "draft_find_child_hits_tombstone",
                "packages/client/store/src/index.at",
                "if keys.arr_get(i).as_str() == key && cid >= 0 {",
                "if keys.arr_get(i).as_str() == key {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-208-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "208",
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
        with tempfile.TemporaryDirectory(prefix="dsh-208-cmp-") as td:
            res = _run_verify(
                "compare",
                "208",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=208", res.stdout)


if __name__ == "__main__":
    unittest.main()
