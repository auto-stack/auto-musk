"""Verification harness for PLAN-219: @deepseek-ai/dsh-api-session-controller Client Core (15/40, cumulative 31/40)."""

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


class Plan219ApiSessionControllerClientCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-219-src-") as td:
            res = _run_verify(
                "check-source",
                "219",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=219", res.stdout)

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
        with tempfile.TemporaryDirectory(prefix="dsh-219-cmp-") as td:
            res = _run_verify(
                "compare",
                "219",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=219", res.stdout)

    def test_03_mutations_killed_by_divergence(self) -> None:
        mutations = [
            (
                "events_settle_skip_filter",
                "packages/api/session-controller/src/client/contract/events.at",
                '            if !(is_trans && match_id) {',
                '            if true || !(is_trans && match_id) {',
            ),
            (
                "ordered_baseline_append_instead_of_insert",
                "packages/api/session-controller/src/client/ordered_baseline.at",
                '                        if known != -1 {\n                            insertion = known\n                            break\n                        }',
                '                        if known != -1 {\n                            insertion = merged_items.len()\n                            break\n                        }',
            ),
            (
                "wire_event_allow_neg_zero",
                "packages/api/session-controller/src/client/session_wire_event.at",
                ' || seq_v.tag() == TAG_NEG_ZERO || ',
                ' || false || ',
            ),
            (
                "lineage_keep_agent_available",
                "packages/api/session-controller/src/client/sessions/lineage.at",
                '        if k != "agentAvailable" {',
                '        if true || k != "agentAvailable" {',
            ),
            (
                "notifier_skip_frame_upgrade",
                "packages/api/session-controller/src/client/sessions/notifier.at",
                '        if nt_str(nt_gp(st.share(), "scheduled")) == "microtask" {',
                '        if nt_str(nt_gp(st.share(), "scheduled")) != "none" {',
            ),
            (
                "projection_store_skip_seq_monotonic",
                "packages/api/session-controller/src/client/sessions/projection_store.at",
                '        if ps_num_f64(seq.share()) <= ps_num_f64(ps_gp(row, "seq")) {',
                '        if false && ps_num_f64(seq.share()) <= ps_num_f64(ps_gp(row, "seq")) {',
            ),
            (
                "assistant_stream_wrong_transient_seq",
                "packages/api/session-controller/src/client/sessions/assistant_stream.at",
                '    var seq_f = cursor_f + 1.0d - 1.0d / (gap_int + 1).to(f64)',
                '    var seq_f = cursor_f + 1.0d - 1.0d / gap_int.to(f64)',
            ),
            (
                "transport_skip_asst_revision_check",
                "packages/api/session-controller/src/client/transport.at",
                '        if got_rev.tag() == TAG_UNDEF || tr_num_f64(got_rev.share()) != expected {',
                '        if false && (got_rev.tag() == TAG_UNDEF || tr_num_f64(got_rev.share()) != expected) {',
            ),
        ]

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh-219-mut-{name}-") as td:
                iso = _make_isolated_root(Path(td) / "root")
                out = Path(td) / "out"
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                if txt.count(old) != 1:
                    return (name, -1, f"anchor count={txt.count(old)} for {old!r}")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                res = _run_verify(
                    "compare",
                    "219",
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
        with tempfile.TemporaryDirectory(prefix="dsh-219-iso-") as td:
            iso = _make_isolated_root(Path(td) / "root")
            out = Path(td) / "out"
            res = _run_verify(
                "compare",
                "219",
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
            self.assertIn("compare PASS plan=219", res.stdout)


if __name__ == "__main__":
    unittest.main()
