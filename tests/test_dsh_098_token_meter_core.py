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


class Plan098TokenMeterCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh098-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "098", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "098")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(
                graph["leaves"]["098"]["scc_deferred_sources"],
                [
                    "packages/llm/token-meter/src/surface-projection.ts",
                    "packages/llm/token-meter/src/measurement-projection.ts",
                    "packages/llm/token-meter/src/breakdown-projection.ts",
                    "packages/llm/token-meter/src/usage-projection.ts",
                    "packages/llm/token-meter/src/index.ts",
                ],
            )

            pkg_root = REPO_ROOT / "packages" / "llm" / "token-meter"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt src/estimate.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "ca54abf6b225a251dad09d61cbcbc90dea57dcd2", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "098", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/llm/token-meter/src/turn_usage.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            t_file = iso2 / "packages" / "llm" / "token-meter" / "src" / "turn_usage.at"
            t_file.write_text(
                "use dsh_llm.assistant_stream.last_assistant_stream_chunk\n" + t_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "098", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `dsh_llm.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh098-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "098", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 47)
            self.assertEqual(len(rep["vitest_cases"]), 47)
            self.assertEqual(rep["vitest_pending_count"], 0)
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
            self.assertIn("packages/llm/token-meter/src/turn-usage.ts", rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "wrong-role-overhead",
                "packages/llm/token-meter/src/estimate.at",
                "pub const ROLE_OVERHEAD int = 4",
                "pub const ROLE_OVERHEAD int = 5",
            ),
            (
                "skip-system-empty-zero",
                "packages/llm/token-meter/src/estimate.at",
                "    if content.tag() != TAG_ARRAY || content.arr_len() == 0 {\n        return 0\n    }",
                "    if content.tag() != TAG_ARRAY {\n        return 0\n    }",
            ),
            (
                "wrong-replace-delta-sign",
                "packages/llm/token-meter/src/surface_fold.at",
                '    plan.set_str("deltaTokens", JsVal.of_int(tokens - removed))',
                '    plan.set_str("deltaTokens", JsVal.of_int(tokens + removed))',
            ),
            (
                "skip-image-count-mismatch",
                "packages/llm/token-meter/src/route_pricing.at",
                "        if prices.arr_len() != img_count {",
                "        if false {",
            ),
            (
                "skip-reasoning-gt-output-check",
                "packages/llm/token-meter/src/turn_usage.at",
                "        if rs > outp { return JsVal.of_undefined() }",
                "        if false { return JsVal.of_undefined() }",
            ),
        )

        def run_mutation(item: tuple[str, str, str, str]) -> tuple[str, int]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh098-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td) / "iso")
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                self.assertIn(old, src, msg=f"anchor missing for {name}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "098", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                return name, proc.returncode

        with ThreadPoolExecutor(max_workers=2) as pool:
            for name, rc in pool.map(run_mutation, mutations):
                with self.subTest(mutation=name):
                    self.assertNotEqual(rc, 0, msg=f"mutation {name} unexpectedly passed")


if __name__ == "__main__":
    unittest.main()
