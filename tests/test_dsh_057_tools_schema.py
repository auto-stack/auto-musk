import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest


REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
VERIFY_PY = REPO_ROOT / "tools" / "dsh" / "verify.py"
DSH_REPO = pathlib.Path(r"D:\github\deepseek-harness")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"


def run_verify(args: list[str], cwd: pathlib.Path = REPO_ROOT) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY_PY), *args],
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def make_isolated_root(tmp: pathlib.Path) -> pathlib.Path:
    root = tmp / "root"
    shutil.copytree(REPO_ROOT / "upstream", root / "upstream")
    shutil.copytree(REPO_ROOT / "vendor", root / "vendor")
    shutil.copytree(REPO_ROOT / "packages", root / "packages")
    shutil.copytree(REPO_ROOT / "tools", root / "tools")
    return root


def run_cmd(cmd: list[str], cwd: pathlib.Path) -> subprocess.CompletedProcess[str]:
    exe = cmd[0]
    if os.name == "nt" and not pathlib.Path(exe).exists():
        resolved = shutil.which(exe)
        if resolved:
            cmd = [resolved, *cmd[1:]]
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan057ToolsSchemaTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh057-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "057", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "057")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(
                graph["leaves"]["057"]["scc_deferred_sources"],
                [
                    "packages/core/tools/src/batch.ts",
                    "packages/core/tools/src/pipeline.ts",
                    "packages/core/tools/src/index.ts",
                ],
            )

            pkg_root = REPO_ROOT / "packages" / "core" / "tools"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("use util_values.core.", text)
                self.assertNotIn("use dsh_llm.error.", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt schema.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "eb6b6f30f9115d3e5c3f19cd1b6b869b0e2cffb2", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "057", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/core/tools/src/schema.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            sc_file = iso2 / "packages" / "core" / "tools" / "src" / "schema.at"
            sc_file.write_text("use util_values.core.snapshot_json_value\n" + sc_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "057", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `util_values.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh057-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "057", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 36)
            self.assertTrue(all(vc.get("status") == "passed" for vc in rep["vitest_cases"]))
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            proof = rep["proof"]
            self.assertEqual(proof["engine"], "a2r")
            self.assertEqual(proof["legacy_dispatches"], 0)
            self.assertGreater(proof["a2r_dispatches"], 0)
            ts_out = (out_dir / "ts-traces.jsonl").read_text(encoding="utf-8")
            auto_out = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8")
            self.assertIn("ALL_SPEC_PASS|4", auto_out)
            self.assertIn("ALL_SPEC_PASS|4", ts_out)
            ts_paths = {item["resolved_rel"] for item in rep["ts_resolved_imports"]}
            self.assertIn("packages/core/tools/src/schema.ts", ts_paths)
            self.assertIn("packages/core/tools/src/json-schema.ts", ts_paths)
            self.assertIn("packages/core/tools/src/contracts.ts", ts_paths)
            self.assertIn("packages/core/tools/src/executor.ts", ts_paths)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = [
            (
                "neg-contracts-drops-reachable-from",
                pathlib.Path("packages/core/tools/src/contracts.at"),
                "    if reachable_from.tag() != TAG_UNDEFINED {",
                "    if false && reachable_from.tag() != TAG_UNDEFINED {",
            ),
            (
                "neg-json-schema-allows-neg-zero",
                pathlib.Path("packages/core/tools/src/json_schema.at"),
                "    if t == TAG_FLOAT {",
                "    if t == TAG_FLOAT || t == TAG_NEG_ZERO {",
            ),
            (
                "neg-json-schema-oneof-accepts-two",
                pathlib.Path("packages/core/tools/src/json_schema.at"),
                "                    if matches != 1 {",
                "                    if matches < 1 {",
            ),
            (
                "neg-schema-define-tool-skips-timeout-check",
                pathlib.Path("packages/core/tools/src/schema.at"),
                "            if !ok_t {",
                "            if false && !ok_t {",
            ),
        ]
        for name, rel_path, old_s, new_s in mutations:
            with self.subTest(name=name), tempfile.TemporaryDirectory(prefix=f"dsh057-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target_file = iso / rel_path
                src = target_file.read_text(encoding="utf-8")
                self.assertIn(old_s, src)
                target_file.write_text(src.replace(old_s, new_s, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "057", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"{name} unexpectedly passed")
