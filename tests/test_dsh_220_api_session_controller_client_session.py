"""Verification harness for PLAN-220: @deepseek-ai/dsh-api-session-controller Client Session (1/40, cumulative 32/40)."""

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


class Plan220ApiSessionControllerClientSessionTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-220-src-") as td:
            res = _run_verify(
                "check-source",
                "220",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=220", res.stdout)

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
        with tempfile.TemporaryDirectory(prefix="dsh-220-cmp-") as td:
            res = _run_verify(
                "compare",
                "220",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=220", res.stdout)

    def test_03_mutations_killed_by_divergence(self) -> None:
        mutations = [
            (
                "session_prompt_skip_first_prompt_reset",
                "packages/api/session-controller/src/client/sessions/session.at",
                '            if first_prompt {\n                inner.set_str("firstPromptPendingTurn", JsVal.of_bool(false))\n            }',
                '            if false && first_prompt {\n                inner.set_str("firstPromptPendingTurn", JsVal.of_bool(false))\n            }',
            ),
            (
                "session_subagent_allow_file",
                "packages/api/session-controller/src/client/sessions/session.at",
                '        if has_file {',
                '        if false && has_file {',
            ),
            (
                "session_accept_skip_blank_clear",
                "packages/api/session-controller/src/client/sessions/session.at",
                '    st.set_str("promptAttempted", JsVal.of_bool(true))\n    st.set_str("blankBit", JsVal.of_bool(false))',
                '    st.set_str("promptAttempted", JsVal.of_bool(true))\n    st.set_str("blankBit", JsVal.of_bool(true))',
            ),
            (
                "session_rename_skip_projection_apply",
                "packages/api/session-controller/src/client/sessions/session.at",
                '        var _a = ss_call_3(ss_gp(proj.share(), "apply"), proj, JsVal.of_str("title"), title.share(), seq.share())',
                '        var _a = JsVal.of_undefined()',
            ),
            (
                "session_cancel_op_wrong",
                "packages/api/session-controller/src/client/sessions/session.at",
                '            pe.set_str("op", JsVal.of_str("stop"))',
                '            pe.set_str("op", JsVal.of_str("send"))',
            ),
            (
                "session_load_older_skip_error_status",
                "packages/api/session-controller/src/client/sessions/session.at",
                '        if is_err {\n            inner.set_str("historyLoadStatus", JsVal.of_str("error"))',
                '        if false && is_err {\n            inner.set_str("historyLoadStatus", JsVal.of_str("error"))',
            ),
            (
                "session_load_through_skip_reverse",
                "packages/api/session-controller/src/client/sessions/session.at",
                '        var pi = pn - 1\n        while pi >= 0 {\n            var pg = pages.arr_get(pi)\n            var gn = pg.arr_len()\n            var gi = 0\n            while gi < gn {\n                flat.arr_push(pg.arr_get(gi))\n                gi = gi + 1\n            }\n            pi = pi - 1\n        }',
                '        var pi = 0\n        while pi < pn {\n            var pg = pages.arr_get(pi)\n            var gn = pg.arr_len()\n            var gi = 0\n            while gi < gn {\n                flat.arr_push(pg.arr_get(gi))\n                gi = gi + 1\n            }\n            pi = pi + 1\n        }',
            ),
            (
                "session_dispose_skip_retire_failed",
                "packages/api/session-controller/src/client/sessions/session.at",
                '                if admitted.tag() != TAG_UNDEF {\n                    ss_schedule_observed_retirement(st.share(), req_id, admitted)\n                } else {\n                    ss_retire_failed_submission(st.share(), req_id)\n                }',
                '                if admitted.tag() != TAG_UNDEF {\n                    ss_schedule_observed_retirement(st.share(), req_id, admitted)\n                }',
            ),
        ]

        # Pre-check exact single-occurrence anchors on source files before cloning trees.
        for name, rel, old, _new in mutations:
            text = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(text.count(old), 1, f"mutation anchor not unique for {name}")

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh-220-mut-{name}-") as td:
                iso = _make_isolated_root(Path(td) / "repo")
                target = iso / rel
                content = target.read_text(encoding="utf-8")
                target.write_text(content.replace(old, new, 1), encoding="utf-8", newline="\n")
                res = subprocess.run(
                    [
                        sys.executable,
                        "-B",
                        str(iso / "tools" / "dsh" / "verify.py"),
                        "compare",
                        "220",
                        "--repo",
                        str(UPSTREAM),
                        "--commit",
                        COMMIT,
                        "--out-dir",
                        str(Path(td) / "out"),
                    ],
                    cwd=iso,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                )
                return name, res.returncode, res.stdout, res.stderr

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        failures = []
        for name, rc, out, err in results:
            combined = out + "\n" + err
            if rc == 0:
                failures.append(f"{name}: unexpectedly passed")
            elif "TS vs Auto divergence" not in combined:
                failures.append(f"{name}: died without divergence (rc={rc}): {combined[:400]}")
        self.assertEqual(failures, [], "mutation failures:\n" + "\n".join(failures))

    def test_04_lock_and_map_integrity(self) -> None:
        import tomllib

        lock = tomllib.loads((ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
        leaf = lock["leaves"]["220"]
        self.assertEqual(leaf["package"], "@deepseek-ai/dsh-api-session-controller")
        self.assertEqual(leaf["source"], "packages/api/session-controller/src/client/sessions/session.ts")
        self.assertEqual(len(leaf["scc_deferred_sources"]), 8)
        self.assertEqual(len(leaf["extra_tests"]), 2)
        sym_map = tomllib.loads((ROOT / leaf["map"]).read_text(encoding="utf-8"))
        self.assertFalse(sym_map["rust_ffi"])
        self.assertEqual(sym_map["plan_id"], "PLAN-220")
        self.assertIn("gaps", sym_map)


if __name__ == "__main__":
    unittest.main()
