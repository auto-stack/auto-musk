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


class Plan044TypertProtocolTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh044-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "044", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "044")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 7)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["044"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "typert" / "protocol"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)
                self.assertNotIn("use cordis.service.", text)
                self.assertNotIn("use cordis.utils.", text)
                self.assertNotIn("use cordis.context.", text)

            # Neg 1: corrupt peer blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "323cc31ea0bb5ce0b9e439013799e80850752aee", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "044", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/typert/protocol/src/remote_info.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            ri_file = iso2 / "packages" / "typert" / "protocol" / "src" / "remote_info.at"
            ri_file.write_text("use cordis.runtime.Context\n" + ri_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "044", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh044-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "044", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 37)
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
            self.assertIn("packages/typert/protocol/src/index.ts", ts_paths)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = [
            (
                "neg-json-neg-zero",
                pathlib.Path("packages/typert/protocol/src/json_value.at"),
                "    if t == JS_NULL || t == JS_STR || t == JS_BOOL || t == JS_INT {",
                "    if t == JS_NULL || t == JS_STR || t == JS_BOOL || t == JS_INT || t == 11 {",
            ),
            (
                "neg-principal-owner-leak",
                pathlib.Path("packages/typert/protocol/src/principal.at"),
                '    if kind_v.tag() == TAG_STR && kind_v.as_str() == "owner" {',
                '    if kind_v.tag() == TAG_STR && kind_v.as_str() == "never-owner" {',
            ),
            (
                "neg-descriptor-enumerable",
                pathlib.Path("packages/typert/protocol/src/index.at"),
                "        false,\n        false,\n        true",
                "        false,\n        true,\n        true",
            ),
            (
                "neg-remote-info-strict-cache",
                pathlib.Path("packages/typert/protocol/src/remote_info.at"),
                '            var slot_key = "in0"\n            if strict {',
                '            var slot_key = "in0"\n            if false && strict {',
            ),
        ]
        for name, rel_path, old_s, new_s in mutations:
            with self.subTest(name=name), tempfile.TemporaryDirectory(prefix=f"dsh044-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target_file = iso / rel_path
                src = target_file.read_text(encoding="utf-8")
                self.assertIn(old_s, src)
                target_file.write_text(src.replace(old_s, new_s, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "044", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"{name} unexpectedly passed")
