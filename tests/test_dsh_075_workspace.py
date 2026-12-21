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


class Plan075WorkspaceTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh075-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "075", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "075")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["075"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "workspace" / "workspace"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)
                self.assertNotIn("use dsh_storage_domain.domain.", text)

            # Neg 1: corrupt paths.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "9d660471aa322126bb9cfd2d637ac88bb8d69a3c", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "075", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/workspace/workspace/src/workspace_spec.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            spec_file = iso2 / "packages" / "workspace" / "workspace" / "src" / "workspace_spec.at"
            spec_file.write_text(
                "use dsh_storage_domain.domain.domain_impl_create\n" + spec_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "075", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `dsh_storage_domain.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh075-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "075", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 84)
            self.assertEqual(rep["vitest_pending_count"], 3 if sys.platform == "win32" else 0)
            self.assertEqual(len(rep["vitest_cases"]), 81 if sys.platform == "win32" else 84)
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
            for expected_rel in (
                "packages/workspace/workspace/src/index.ts",
                "packages/workspace/workspace/src/entity.ts",
                "packages/workspace/workspace/src/paths.ts",
                "packages/workspace/workspace/src/spec.ts",
            ):
                self.assertIn(expected_rel, rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "accept-drive-relative-path",
                "packages/workspace/workspace/src/paths.at",
                "    return ws_win32_root_len(norm) > 0",
                "    return path.len() > 0",
            ),
            (
                "disable-pending-recovery",
                "packages/workspace/workspace/src/index.at",
                "    if pending.tag() == TAG_UNDEFINED {\n        return promise_resolve(JsVal.of_undefined())\n    }",
                "    if true {\n        return promise_resolve(JsVal.of_undefined())\n    }",
            ),
            (
                "allow-pin-archived-session",
                "packages/workspace/workspace/src/index.at",
                "        if wr_arr_includes_str(wr_gp(cur_st, \"archivedSessionIds\"), sid_s.clone()) {\n            return promise_reject(workspace_archived_session_pin_error(sid_s))\n        }",
                "        if false {\n            return promise_reject(workspace_archived_session_pin_error(sid_s))\n        }",
            ),
            (
                "skip-symlink-title-preservation",
                "packages/workspace/workspace/src/index.at",
                "        var orig_path = wr_gp(state.share(), \"path\").as_str()",
                "        var orig_path = wr_gp(state.share(), \"canonical\").as_str()",
            ),
            (
                "drop-headerless-createdat-fallback",
                "packages/workspace/workspace/src/index.at",
                "    var ca = wr_gp(rec, \"createdAt\")\n    if ca.tag() == TAG_STR {\n        return ws_parse_iso_ms(ca.as_str())\n    }",
                "    return 0.0d",
            ),
        )
        with tempfile.TemporaryDirectory(prefix="dsh075-mut-") as td:
            for name, rel_path, target, repl in mutations:
                iso = make_isolated_root(pathlib.Path(td) / name)
                fp = iso / rel_path
                src = fp.read_text(encoding="utf-8")
                self.assertIn(target, src, msg=f"mutation anchor missing for {name}")
                fp.write_text(src.replace(target, repl, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "075", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")


if __name__ == "__main__":
    unittest.main()
