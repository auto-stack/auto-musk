from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DSH_REPO = pathlib.Path("D:/github/deepseek-harness")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"

ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def run_cmd(cmd: list[str], cwd: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        cwd=str(cwd or REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def run_verify(args: list[str], root: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    base = root or REPO_ROOT
    return run_cmd([sys.executable, "-B", str(base / "tools" / "dsh" / "verify.py"), *args], cwd=base)


def make_isolated_root(dest: pathlib.Path) -> pathlib.Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(REPO_ROOT / rel, dest / rel)
    return dest


class Plan101ToolExecutorPtcTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh101-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "101", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "101")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["101"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "core" / "tool-executor-ptc"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt src/index.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "6dd807d7b9a8be4ce63a3827bbd1ad274f87be7d", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "101", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/core/tool-executor-ptc/src/ptc.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            t_file = iso2 / "packages" / "core" / "tool-executor-ptc" / "src" / "ptc.at"
            t_file.write_text(
                "use cordis.runtime.Fiber\n" + t_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "101", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh101-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "101", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(rep["vitest_total_count"], 179)
            self.assertEqual(len(rep["vitest_cases"]), 179)
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            self.assertEqual(rep["proof"]["engine"], "a2r")
            self.assertEqual(rep["proof"]["legacy_dispatches"], 0)
            self.assertGreater(rep["proof"]["a2r_dispatches"], 0)
            resolved = json.loads((out_dir / "ts-resolved-imports.json").read_text(encoding="utf-8"))
            rels = {x.get("resolved_rel") for x in resolved}
            self.assertIn("packages/core/tool-executor-ptc/src/index.ts", rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "skip-reset-retention-on-err",
                "packages/core/tool-executor-ptc/src/ptc_calls.at",
                '        reset_rec.set_str("settled", JsVal.of_bool(true))\n        // Intentionally retain failed reset entry in `resets` until a later reset succeeds.',
                '        reset_rec.set_str("settled", JsVal.of_bool(true))\n        pc_map_delete(pc_gp(pc_gp(state, "st"), "resets"), pc_gp(state, "sessionId").as_str())',
            ),
            (
                "wrong-mode-change-abort",
                "packages/core/tool-executor-ptc/src/ptc_calls.at",
                '                    if cm_str != next_mode {',
                '                    if cm_str == next_mode {',
            ),
            (
                "wrong-empty-output-text",
                "packages/core/tool-executor-ptc/src/ptc.at",
                '        var text = "(run_code completed with no output)"',
                '        var text = "(no output)"',
            ),
            (
                "skip-timeout-available-check",
                "packages/core/tool-executor-ptc/src/ptc.at",
                '        if tmo.tag() != TAG_UNDEFINED && pt_gp(runtime.share(), "timeout").tag() == TAG_UNDEFINED {',
                '        if false {',
            ),
            (
                "wrong-reset-notice-kind",
                "packages/core/tool-executor-ptc/src/index.at",
                '        src.set_str("kind", JsVal.of_str("ptc-mode"))',
                '        src.set_str("kind", JsVal.of_str("wrong-kind"))',
            ),
        )

        def run_mutation(item: tuple[str, str, str, str]) -> tuple[str, int]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh101-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td) / "iso")
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                if old not in src:
                    raise AssertionError(f"mutation anchor not found in {rel}: {old!r}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "101", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                return name, proc.returncode

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_mutation, mutations))
        for name, rc in results:
            self.assertNotEqual(rc, 0, msg=f"mutation {name} unexpectedly passed compare 101")
