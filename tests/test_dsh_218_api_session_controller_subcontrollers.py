"""Verification harness for PLAN-218: @deepseek-ai/dsh-api-session-controller Host sub-controllers (6/40, cumulative 16/40)."""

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


class Plan218ApiSessionControllerSubcontrollersTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-218-src-") as td:
            res = _run_verify(
                "check-source",
                "218",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=218", res.stdout)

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
        with tempfile.TemporaryDirectory(prefix="dsh-218-cmp-") as td:
            res = _run_verify(
                "compare",
                "218",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=218", res.stdout)

    def test_03_mutations_killed_by_divergence(self) -> None:
        mutations = [
            (
                "hist_listener_skip_seq_gap_check",
                "packages/api/session-controller/src/history/listener.at",
                '            if ev_f != nx_f {\n                throw_js_val(remote_error_create("gateway/internal", "session event stream skipped seq " + hl_num_str(next), JsVal.of_object(), JsVal.of_undefined()))',
                '            if ev_f != nx_f && false {\n                throw_js_val(remote_error_create("gateway/internal", "session event stream skipped seq " + hl_num_str(next), JsVal.of_object(), JsVal.of_undefined()))',
            ),
            (
                "hist_listener_drop_prepend_front",
                "packages/api/session-controller/src/history/listener.at",
                '    if op == "lb_prepend" {\n        var buf = hl_gp(st.share(), "buf")\n        if hl_bool(hl_gp(buf.share(), "closed")) { return JsVal.of_undefined() }\n        hl_dq_push_front(hl_gp(buf.share(), "values"), hl_arg(args, 0))\n        hl_dq_push_front(hl_gp(buf.share(), "transformIds"), hl_gp(st, "tid"))',
                '    if op == "lb_prepend" {\n        var buf = hl_gp(st.share(), "buf")\n        if hl_bool(hl_gp(buf.share(), "closed")) { return JsVal.of_undefined() }\n        hl_dq_push_back(hl_gp(buf.share(), "values"), hl_arg(args, 0))\n        hl_dq_push_back(hl_gp(buf.share(), "transformIds"), hl_gp(st, "tid"))',
            ),
            (
                "hist_asst_wrong_zero_seq_cursor",
                "packages/api/session-controller/src/history/assistant_stream.at",
                '    if s == 0 {\n        return JsVal.of_int(-1)\n    }',
                '    if s == 0 {\n        return JsVal.of_int(0)\n    }',
            ),
            (
                "hist_ctrl_skip_neg_zero_through",
                "packages/api/session-controller/src/history/controller.at",
                'if !hc_is_safe_int(through_v.share()) || hc_num_f64(through_v.share()) < -1.0d || through_v.tag() == TAG_NEG_ZERO {',
                'if !hc_is_safe_int(through_v.share()) || hc_num_f64(through_v.share()) < -1.0d {',
            ),
            (
                "hist_ctrl_skip_truncated_flag",
                "packages/api/session-controller/src/history/controller.at",
                '                    trunc_out.set_str("truncated", JsVal.of_bool(true))',
                '                    trunc_out.set_str("truncated", JsVal.of_bool(false))',
            ),
            (
                "state_listener_skip_target_filter",
                "packages/api/session-controller/src/state/listener.at",
                '    if sl_str(id) != sl_str(sl_gp(raw.share(), "target")) { return }',
                '    if false && sl_str(id) != sl_str(sl_gp(raw.share(), "target")) { return }',
            ),
            (
                "state_ctrl_drop_rpc_id",
                "packages/api/session-controller/src/state/controller.at",
                '        if sc_str(sc_gp(src.share(), "kind")) == "user" && sc_has_own(src.share(), "rpcId") {\n            it.set_str("rpcId", sc_gp(src, "rpcId"))\n        }',
                '        if false && sc_str(sc_gp(src.share(), "kind")) == "user" && sc_has_own(src.share(), "rpcId") {\n            it.set_str("rpcId", sc_gp(src, "rpcId"))\n        }',
            ),
            (
                "web_ctrl_skip_promote_on_prepared",
                "packages/api/session-controller/src/web/controller.at",
                'if wc_bool(wc_gp(req, "activate")) && !wc_bool(wc_gp(sig, "aborted")) && origin != "subagent" && src == "prepared" {',
                'if false && wc_bool(wc_gp(req, "activate")) && !wc_bool(wc_gp(sig, "aborted")) && origin != "subagent" && src == "prepared" {',
            ),
        ]

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh-218-mut-{name}-") as td:
                iso = _make_isolated_root(Path(td) / "root")
                out = Path(td) / "out"
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                if txt.count(old) != 1:
                    return (name, -1, f"anchor count={txt.count(old)} for {old!r}")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                res = _run_verify(
                    "compare",
                    "218",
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
        with tempfile.TemporaryDirectory(prefix="dsh-218-iso-") as td:
            iso = _make_isolated_root(Path(td) / "root")
            out = Path(td) / "out"
            res = _run_verify(
                "compare",
                "218",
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
            self.assertIn("compare PASS plan=218", res.stdout)


if __name__ == "__main__":
    unittest.main()
