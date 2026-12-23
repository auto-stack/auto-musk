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


class Plan102AgentPresetRegistryCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh102-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "102", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "102")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(
                graph["leaves"]["102"]["scc_deferred_sources"],
                [
                    "packages/preset/agent-preset-registry/src/mount.ts",
                    "packages/preset/agent-preset-registry/src/index.ts",
                ],
            )

            pkg_root = REPO_ROOT / "packages" / "preset" / "agent-preset-registry"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt src/composition-inventory.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "fdeac70a3c2093e7bed2ff390286a6a565aaec3b", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "102", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside composition_inventory.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            t_file = iso2 / "packages" / "preset" / "agent-preset-registry" / "src" / "composition_inventory.at"
            t_file.write_text(
                "use loader.config_utils.evaluate\n" + t_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "102", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `loader.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh102-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "102", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(rep["vitest_total_count"], 6)
            self.assertEqual(len(rep["vitest_cases"]), 6)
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
            self.assertIn("packages/preset/agent-preset-registry/src/composition-inventory.ts", rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "wrong-row-index-base",
                "packages/preset/agent-preset-registry/src/definition.at",
                "        var idx_str = (i + 1).to(Str)",
                "        var idx_str = i.to(Str)",
            ),
            (
                "ignore-name-on-builtin-check",
                "packages/preset/agent-preset-registry/src/display.at",
                "    if name_v.tag() != TAG_UNDEFINED {\n        return false\n    }",
                "    if false {\n        return false\n    }",
            ),
            (
                "wrong-projection-state-version",
                "packages/preset/agent-preset-registry/src/session.at",
                '    def.set_str("stateVersion", JsVal.of_int(1))',
                '    def.set_str("stateVersion", JsVal.of_int(2))',
            ),
            (
                "wrong-combine-disabled-priority",
                "packages/preset/agent-preset-registry/src/composition_inventory.at",
                "    if outer == 1 || own == 1 {\n        return 1\n    }",
                "    if outer == 2 || own == 2 {\n        return 2\n    }",
            ),
            (
                "skip-active-fiber-check",
                "packages/preset/agent-preset-registry/src/composition_inventory.at",
                "        if !is_grp && !is_dis && is_active {",
                "        if !is_grp && !is_dis {",
            ),
        )

        def run_mutation(item: tuple[str, str, str, str]) -> tuple[str, int]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh102-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td) / "iso")
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                if old not in src:
                    raise AssertionError(f"mutation anchor not found in {rel}: {old!r}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "102", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                return name, proc.returncode

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_mutation, mutations))
        for name, rc in results:
            self.assertNotEqual(rc, 0, msg=f"mutation {name} unexpectedly passed compare 102")
