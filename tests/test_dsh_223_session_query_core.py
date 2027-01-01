"""Verification test suite for PLAN-223 (`@deepseek-ai/dsh-session-query` Batch 1, 9/12)."""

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


class Plan223SessionQueryCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-223-src-") as td:
            res = _run_verify(
                "check-source",
                "223",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=223", res.stdout)

        pkg_dir = ROOT / "packages" / "session-query" / "session-query"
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
        with tempfile.TemporaryDirectory(prefix="dsh-223-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "0cd3fccfbb8e5f740bd88014d36b52bf23a4740a"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "223",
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
                "config_drop_cause",
                "packages/session-query/session-query/src/config.at",
                "if has_cause {",
                "if false {",
            ),
            (
                "sources_skip_depth_default",
                "packages/session-query/session-query/src/sources.at",
                "var eq_depth = src_strict_eq(src_depth_val(a.share()), src_depth_val(b))",
                "var eq_depth = src_strict_eq(src_gp(a.share(), \"delegationDepth\"), src_gp(b, \"delegationDepth\"))",
            ),
            (
                "cold_read_swallow_close_on_ok",
                "packages/session-query/session-query/src/cold_read.at",
                "return promise_then(close_p, cr_mk_cb(\"finish_ok\", st), JsVal.of_undefined())",
                "return promise_then(close_p, cr_mk_cb(\"finish_ok\", st.share()), cr_mk_cb(\"finish_ok\", st))",
            ),
            (
                "extraction_skip_tool_error_code",
                "packages/session-query/session-query/src/extraction.at",
                "err_code = ex_str(ex_gp(err, \"code\"))",
                "err_code = \"\"",
            ),
            (
                "documents_shadowed_as_current",
                "packages/session-query/session-query/src/documents.at",
                "result.set_str(sk, JsVal.of_str(\"shadowed\"))",
                "result.set_str(sk, JsVal.of_str(\"current\"))",
            ),
            (
                "filters_skip_range_order_check",
                "packages/session-query/session-query/src/filters.at",
                "if has_from && has_to && fl_num_f64(from_v) > fl_num_f64(to_v) {",
                "if false {",
            ),
            (
                "filters_disable_unicode_case_fold",
                "packages/session-query/session-query/src/filters.at",
                "if u >= 0xC0 && u <= 0xD6 {",
                "if false {",
            ),
            (
                "tracing_invert_child_id_sort",
                "packages/session-query/session-query/src/tracing.at",
                "else if prev_t == cur_t && tr_compare_str(prev_id, cur_id.clone()) > 0 {",
                "else if prev_t == cur_t && tr_compare_str(prev_id, cur_id.clone()) < 0 {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-223-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "223",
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

    def test_04_compare_full_pass(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-223-cmp-") as td:
            res = _run_verify(
                "compare",
                "223",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=223", res.stdout)


if __name__ == "__main__":
    unittest.main()
