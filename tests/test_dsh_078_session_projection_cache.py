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


class Plan078SessionProjectionCacheTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh078-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "078", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "078")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["078"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "session" / "session-projection-cache"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt spec.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "8da5b250bf60829b74694d8c7b49f846f4e36b61", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "078", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/session/session-projection-cache/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            idx_file = iso2 / "packages" / "session" / "session-projection-cache" / "src" / "index.at"
            idx_file.write_text(
                "use dsh_session_projection.types.SessionProjectionMap\n" + idx_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "078", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `dsh_session_projection.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh078-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "078", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 48)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 48)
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
                "packages/session/session-projection-cache/src/index.ts",
                "packages/session/session-projection-cache/src/spec.ts",
            ):
                self.assertIn(expected_rel, rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "accept-non-json-row-val",
                "packages/session/session-projection-cache/src/cache_spec.at",
                "    if !(is_json_value(val_v.share())) {\n        return pc_fail(\"checkpoint state must be losslessly JSON-serializable\")\n    }",
                "    if false {\n        return pc_fail(\"checkpoint state must be losslessly JSON-serializable\")\n    }",
            ),
            (
                "allow-unseeded-nonzero-cut",
                "packages/session/session-projection-cache/src/index.at",
                "    if !is_seeded && spc_num_f64(cut.share()) != 0.0d {",
                "    if false {",
            ),
            (
                "pick-highest-watermark",
                "packages/session/session-projection-cache/src/index.at",
                "                if !has_as_of || seq_num < as_of_num {",
                "                if !has_as_of || seq_num > as_of_num {",
            ),
            (
                "allow-current-as-predecessor",
                "packages/session/session-projection-cache/src/index.at",
                "    } else if spc_is_num(s_fv.share()) && spc_is_num(e_fv.share()) && spc_num_f64(s_fv) < spc_num_f64(e_fv) {",
                "    } else if spc_is_num(s_fv.share()) && spc_is_num(e_fv.share()) && spc_num_f64(s_fv) <= spc_num_f64(e_fv) {",
            ),
            (
                "skip-hydrate-retry",
                "packages/session/session-projection-cache/src/index.at",
                "        if threw {\n            return spc_call_4(spc_gp(sp.share(), \"hydrate\"), sp, session, JsVal.of_object(), events, zero)\n        }",
                "        if false {\n            return spc_call_4(spc_gp(sp.share(), \"hydrate\"), sp, session, JsVal.of_object(), events, zero)\n        }",
            ),
        )
        with tempfile.TemporaryDirectory(prefix="dsh078-mut-") as td:
            for name, rel_path, target, repl in mutations:
                iso = make_isolated_root(pathlib.Path(td) / name)
                fp = iso / rel_path
                src = fp.read_text(encoding="utf-8")
                self.assertIn(target, src, msg=f"mutation anchor missing for {name}")
                fp.write_text(src.replace(target, repl, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "078", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")


if __name__ == "__main__":
    unittest.main()
