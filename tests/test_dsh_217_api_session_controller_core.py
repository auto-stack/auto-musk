"""Verification harness for PLAN-217: @deepseek-ai/dsh-api-session-controller Host base (10/40)."""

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


class Plan217ApiSessionControllerCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-217-src-") as td:
            res = _run_verify(
                "check-source",
                "217",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=217", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "session-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            for tok in ("use.rs", 'extern "C"', "prop_own_value"):
                self.assertNotIn(tok, text, f"forbidden token {tok} in {p}")
        for forbidden_dir in ("deps", ".am"):
            self.assertFalse((pkg_root / forbidden_dir).exists(), f"unexpected {forbidden_dir}")

    def test_02_compare_ts_and_auto(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-217-cmp-") as td:
            res = _run_verify(
                "compare",
                "217",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=217", res.stdout)

    def test_03_mutations_killed_by_divergence(self) -> None:
        mutations = [
            (
                "gate_skip_subagent_lineage",
                "packages/api/session-controller/src/archived_session_gate.at",
                'if origin != "subagent" || parent_id_v.tag() == TAG_UNDEF {',
                'if origin == "subagent" || parent_id_v.tag() == TAG_UNDEF {',
            ),
            (
                "assistant_stream_skip_gap_clear",
                "packages/api/session-controller/src/assistant_stream.at",
                '    if frev != cur_rev + 1 {\n        raw.set_str("_active", JsVal.of_undefined())',
                '    if frev != cur_rev + 1 && false {\n        raw.set_str("_active", JsVal.of_undefined())',
            ),
            (
                "catalog_keep_empty_groups",
                "packages/api/session-controller/src/catalog.at",
                'if cat_gp(grp.share(), "models").arr_len() > 0 {',
                'if cat_gp(grp.share(), "models").arr_len() >= 0 {',
            ),
            (
                "continuation_skip_retry_empty",
                "packages/api/session-controller/src/continuation.at",
                '|| (kind == "retry" && clen == 0)',
                '|| (kind == "retry" && clen > 0)',
            ),
            (
                "control_skip_aborted_reject",
                "packages/api/session-controller/src/control.at",
                '            if ctl_bool(ctl_gp(sig.share(), "aborted")) {\n                st.set_str("closed", JsVal.of_bool(true))\n                return promise_reject(ctl_abort_reason(sig))',
                '            if ctl_bool(ctl_gp(sig.share(), "aborted")) && false {\n                st.set_str("closed", JsVal.of_bool(true))\n                return promise_reject(ctl_abort_reason(sig))',
            ),
            (
                "file_refs_drop_query_arg",
                "packages/api/session-controller/src/file_references.at",
                'return fr_call_3(fr_gp(fref.share(), "list"), fref, fr_arg(args, 0), fr_arg(args, 1), fr_arg(args, 2))',
                'return fr_call_3(fr_gp(fref.share(), "list"), fref, fr_arg(args, 0), JsVal.of_str("wrong"), fr_arg(args, 2))',
            ),
            (
                "media_refs_skip_oversize_413",
                "packages/api/session-controller/src/media_references.at",
                'return mr_fail_resp(method, 413, "file exceeds byte limit")',
                'return mr_fail_resp(method, 200, "file exceeds byte limit")',
            ),
            (
                "history_skip_source_group_start",
                "packages/api/session-controller/src/history.at",
                'if s < group_start {',
                'if s > group_start {',
            ),
        ]

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh-217-mut-{name}-") as td:
                iso = _make_isolated_root(Path(td) / "root")
                out = Path(td) / "out"
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                if txt.count(old) != 1:
                    return (name, -1, f"anchor count={txt.count(old)} for {old!r}")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                res = _run_verify(
                    "compare",
                    "217",
                    "--root",
                    str(iso),
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--out-dir",
                    str(out),
                )
                return (name, res.returncode, res.stderr + "\n" + res.stdout)

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, log in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!\n{log}")
            self.assertIn("TS vs Auto divergence", log, f"mutation {name} failed for wrong reason:\n{log}")

    def test_04_isolated_root_replay(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-217-iso-") as td:
            iso = _make_isolated_root(Path(td) / "root")
            out = Path(td) / "out"
            res = _run_verify(
                "compare",
                "217",
                "--root",
                str(iso),
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(out),
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=217", res.stdout)


if __name__ == "__main__":
    unittest.main()
