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


class Plan091UtilWorkspacePathTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh091-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "091", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "091")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["091"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "util" / "workspace-path"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt src/file-address.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "a5ddad2cfc1057339be2fb4dfbb16bb17735f53c", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "091", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/util/workspace-path/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            i_file = iso2 / "packages" / "util" / "workspace-path" / "src" / "index.at"
            i_file.write_text(
                "use cosmokit.misc.JsVal\n" + i_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "091", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `cosmokit.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh091-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "091", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 84)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 84)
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
            self.assertIn("packages/util/workspace-path/src/index.ts", rels)
            self.assertIn("packages/util/workspace-path/src/file-address.ts", rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "encode-colon-in-segment",
                "packages/util/workspace-path/src/file_address.at",
                '        if cp == 58 && keep_colon {',
                '        if false && keep_colon {',
            ),
            (
                "accept-empty-unc",
                "packages/util/workspace-path/src/file_address.at",
                "        if first_str.len() == 0 {\n            return FileAddress.none()\n        }",
                "        if false {\n            return FileAddress.none()\n        }",
            ),
            (
                "wrong-relativize-boundary",
                "packages/util/workspace-path/src/index.at",
                '    if starts_with_str(text.clone(), root.clone() + "/") || starts_with_str(text.clone(), root.clone() + "\\\\") {',
                '    if starts_with_str(text.clone(), root.clone()) {',
            ),
            (
                "allow-unc-media-url",
                "packages/util/workspace-path/src/index.at",
                "    if pu.len() >= 2 && is_sep(pu.get(0)) && is_sep(pu.get(1)) {\n        return JsVal.of_undefined()\n    }",
                "    if false {\n        return JsVal.of_undefined()\n    }",
            ),
            (
                "wrong-home-boundary",
                "packages/util/workspace-path/src/index.at",
                '    var root_slash = root.clone() + "/"',
                '    var root_slash = root.clone()',
            ),
        )
        for name, rel, old, new in mutations:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"dsh091-{name}-") as td:
                    iso = make_isolated_root(pathlib.Path(td) / "iso")
                    target = iso / rel
                    text = target.read_text(encoding="utf-8")
                    self.assertIn(old, text, msg=f"anchor missing for {name}")
                    target.write_text(text.replace(old, new, 1), encoding="utf-8")
                    proc = run_cmd(
                        [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "091", "--repo", str(DSH_REPO)],
                        cwd=iso,
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")


if __name__ == "__main__":
    unittest.main()
