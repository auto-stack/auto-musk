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


class Plan043R4CoreLeavesTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh043-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "043", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "043")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 5)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["043"]["scc_deferred_sources"], [])

            # Neg 1: corrupt peer blob for util/crypto in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "cfb55b57a5d868974b17a478902d98813eea5906", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "043", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/core/scope/src/store.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            sc_file = iso2 / "packages" / "core" / "scope" / "src" / "store.at"
            sc_file.write_text("use cordis.runtime.Context\n" + sc_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "043", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh043-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "043", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 60)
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
            self.assertIn("packages/util/crypto/src/index.ts", ts_paths)
            self.assertIn("packages/util/timeout/src/index.ts", ts_paths)
            self.assertIn("packages/core/scope/src/index.ts", ts_paths)
            self.assertIn("packages/core/scope/src/store.ts", ts_paths)
            self.assertIn("packages/llm/deepseek-llm-api-extensions/src/index.ts", ts_paths)

    def test_03_negative_mutations_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh043-neg-") as td:
            td_path = pathlib.Path(td)

            # Mut 1: flip v4 version nibble in packages/util/crypto/src/index.at
            iso1 = make_isolated_root(td_path / "m1")
            f1 = iso1 / "packages" / "util" / "crypto" / "src" / "index.at"
            t1 = f1.read_text(encoding="utf-8")
            self.assertIn("b = (b & 0x0f) | 0x40", t1)
            f1.write_text(t1.replace("b = (b & 0x0f) | 0x40", "b = (b & 0x0f) | 0x50", 1), encoding="utf-8")
            m1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "compare", "043", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(m1.returncode, 0)

            # Mut 2: drop max clamp check in packages/util/timeout/src/index.at
            iso2 = make_isolated_root(td_path / "m2")
            f2 = iso2 / "packages" / "util" / "timeout" / "src" / "index.at"
            t2 = f2.read_text(encoding="utf-8")
            self.assertIn("if base_v <= max_v {\n        return base\n    }", t2)
            f2.write_text(
                t2.replace("if base_v <= max_v {\n        return base\n    }", "if true {\n        return base\n    }", 1),
                encoding="utf-8",
            )
            m2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "compare", "043", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(m2.returncode, 0)

            # Mut 3: invert ancestor chain direction in packages/core/scope/src/store.at
            iso3 = make_isolated_root(td_path / "m3")
            f3 = iso3 / "packages" / "core" / "scope" / "src" / "store.at"
            t3 = f3.read_text(encoding="utf-8")
            self.assertIn("var i = chain.arr_len() - 1\n    while i >= 0 {", t3)
            f3.write_text(
                t3.replace("var i = chain.arr_len() - 1\n    while i >= 0 {\n        var lyr = layers_peek_impl(state.share(), chain.arr_get(i))\n        if !is_nullable(lyr) && lyr.tag() != JS_UNDEFINED {\n            layers.arr_push(lyr)\n        }\n        i = i - 1\n    }",
                           "var i = 0\n    while i < chain.arr_len() {\n        var lyr = layers_peek_impl(state.share(), chain.arr_get(i))\n        if !is_nullable(lyr) && lyr.tag() != JS_UNDEFINED {\n            layers.arr_push(lyr)\n        }\n        i = i + 1\n    }", 1),
                encoding="utf-8",
            )
            m3 = run_cmd(
                [sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "compare", "043", "--repo", str(DSH_REPO)],
                cwd=iso3,
            )
            self.assertNotEqual(m3.returncode, 0)

            # Mut 4: skip warn-once tracking in packages/llm/deepseek-llm-api-extensions/src/index.at
            iso4 = make_isolated_root(td_path / "m4")
            f4 = iso4 / "packages" / "llm" / "deepseek-llm-api-extensions" / "src" / "index.at"
            t4 = f4.read_text(encoding="utf-8")
            self.assertIn("var prev = warned.get_str(field)\n    var prev_f bool = prev.is_falsy()\n    if !prev_f {\n        return\n    }", t4)
            f4.write_text(
                t4.replace("var prev = warned.get_str(field)\n    var prev_f bool = prev.is_falsy()\n    if !prev_f {\n        return\n    }", "var prev = JsVal.of_bool(false)\n    var prev_f bool = prev.is_falsy()\n    if !prev_f {\n        return\n    }", 1),
                encoding="utf-8",
            )
            m4 = run_cmd(
                [sys.executable, "-B", str(iso4 / "tools" / "dsh" / "verify.py"), "compare", "043", "--repo", str(DSH_REPO)],
                cwd=iso4,
            )
            self.assertNotEqual(m4.returncode, 0)


if __name__ == "__main__":
    unittest.main()
