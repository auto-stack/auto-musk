from __future__ import annotations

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


class Plan067SandboxPolicyTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh067-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "067", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "067")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["067"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "sandbox" / "sandbox-policy"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("use dsh_sandbox.roots.", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt session-mode.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "0bc7110efc3bf4c3a0a614d4eec768cf43d7adfd", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "067", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/sandbox/sandbox-policy/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            idx_file = iso2 / "packages" / "sandbox" / "sandbox-policy" / "src" / "index.at"
            idx_file.write_text(
                "use dsh_sandbox.roots.sandbox_invalid_root_error_create\n" + idx_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "067", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `dsh_sandbox.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh067-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "067", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            exp_pending = 1 if sys.platform == "win32" else 0
            exp_passed = 29 if sys.platform == "win32" else 30
            self.assertEqual(rep["vitest_pending_count"], exp_pending)
            self.assertEqual(rep["vitest_total_count"], 30)
            self.assertEqual(len(rep["vitest_cases"]), exp_passed)
            self.assertTrue(all(vc.get("status") == "passed" for vc in rep["vitest_cases"]))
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
            for src_rel in (
                "packages/sandbox/sandbox-policy/src/index.ts",
                "packages/sandbox/sandbox-policy/src/session-mode.ts",
            ):
                self.assertIn(src_rel, rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = [
            (
                "resolve-default-mode-mutated",
                "packages/sandbox/sandbox-policy/src/index.at",
                '    if mode_v.tag() == TAG_UNDEFINED {\n        mode_v = sp_gp(st.share(), "defaultMode")\n    }',
                '    if mode_v.tag() == TAG_UNDEFINED {\n        mode_v = JsVal.of_str("danger-full-access")\n    }',
            ),
            (
                "extra-roots-skip-dedup",
                "packages/sandbox/sandbox-policy/src/index.at",
                "        if !sp_list_has(seen, r.clone()) {",
                "        if true {",
            ),
            (
                "render-policy-context-ro-mutated",
                "packages/sandbox/sandbox-policy/src/index.at",
                '    if mode == "read-only" {\n        return "Current DSH file policy: read-only.',
                '    if mode == "read-only" {\n        return "Current DSH file policy: read-write.',
            ),
            (
                "proj-apply-ignore-sandbox-mode",
                "packages/sandbox/sandbox-policy/src/index.at",
                '        if ty.tag() == TAG_STR && ty.as_str() == "sandbox/mode" {',
                '        if false && ty.tag() == TAG_STR && ty.as_str() == "sandbox/mode" {',
            ),
        ]
        for label, rel, old, new in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh067-mut-{label}-") as td:
                    iso = make_isolated_root(pathlib.Path(td) / "iso")
                    target = iso / rel
                    src = target.read_text(encoding="utf-8")
                    self.assertEqual(src.count(old), 1, f"expected unique target for {label}")
                    target.write_text(src.replace(old, new, 1), encoding="utf-8")
                    out_dir = pathlib.Path(td) / "out"
                    proc = run_verify(["compare", "067", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)], root=iso)
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {label} unexpectedly passed!\n{proc.stdout}\n{proc.stderr}")


if __name__ == "__main__":
    unittest.main()
