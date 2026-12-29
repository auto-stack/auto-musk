"""Verification harness for PLAN-209: @deepseek-ai/dsh-api-job-controller (full package 8/8)."""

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


class Plan209ApiJobControllerTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-209-src-") as td:
            res = _run_verify(
                "check-source",
                "209",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=209", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "job-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-209-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "d056e288e4fceb9381176aac2a4938a2b6d9a325"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "209",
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
                "rows_wakes_on_output",
                "packages/api/job-controller/src/rows.at",
                'if ty.tag() == TAG_STR && ty.as_str() == "output" {',
                "if false {",
            ),
            (
                "observe_lossy_leaks_to_all_frames",
                "packages/api/job-controller/src/observe.at",
                "flagged_lossy = false",
                "flagged_lossy = flagged_lossy",
            ),
            (
                "kill_wrong_reason_string",
                "packages/api/job-controller/src/index.at",
                'JsVal.of_str("cancelled by the user")',
                'JsVal.of_str("cancelled")',
            ),
            (
                "model_tail_splits_surrogate",
                "packages/api/job-controller/src/client/model.at",
                "var skip_low_surrogate = true",
                "var skip_low_surrogate = false",
            ),
            (
                "service_refcount_never_shares",
                "packages/api/job-controller/src/client/service.at",
                'if !(cj_gp(existing.share(), "stopped").as_bool()) {',
                "if false {",
            ),
            (
                "observe_accepts_negative_from",
                "packages/api/job-controller/src/observe.at",
                "return v.as_int() >= 0",
                "return true",
            ),
            (
                "index_wrong_remote_method_key",
                "packages/api/job-controller/src/index.at",
                'marker.set_str("method", JsVal.of_str(name))',
                'marker.set_str("name", JsVal.of_str(name))',
            ),
            (
                "index_bare_proto_chain",
                "packages/api/job-controller/src/index.at",
                'var p = JsVal.of_object_with_proto(ji_gp(typert_remote_service_ctor(), "prototype"))',
                "var p = JsVal.of_object()",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-209-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "209",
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
        with tempfile.TemporaryDirectory(prefix="dsh-209-cmp-") as td:
            res = _run_verify(
                "compare",
                "209",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=209", res.stdout)


if __name__ == "__main__":
    unittest.main()
