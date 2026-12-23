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


class Plan096PermissionPresetsTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh096-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "096", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "096")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["096"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "interaction" / "permission-presets"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt src/types.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "d1d5fb530ee412ec7e69aacb53da8cf81f852a30", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "096", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/interaction/permission-presets/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            i_file = iso2 / "packages" / "interaction" / "permission-presets" / "src" / "index.at"
            i_file.write_text(
                "use cordis.runtime.Context\n" + i_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "096", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh096-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "096", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 45)
            self.assertEqual(len(rep["vitest_cases"]), 45)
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
            self.assertIn("packages/interaction/permission-presets/src/index.ts", rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "wrong-custom-const",
                "packages/interaction/permission-presets/src/index.at",
                'pub const CUSTOM_PRESET Str = "custom"',
                'pub const CUSTOM_PRESET Str = "other"',
            ),
            (
                "drop-auto-never-match",
                "packages/interaction/permission-presets/src/index.at",
                'if pname == AUTO_PRESET && sp_sb.tag() == TAG_STR && sp_sb.as_str() == sb_str && ap_str == "never" {',
                'if pname == AUTO_PRESET && sp_sb.tag() == TAG_STR && sp_sb.as_str() == sb_str && ap_str == "never_disabled" {',
            ),
            (
                "skip-noop-preset-guard",
                "packages/interaction/permission-presets/src/index.at",
                '    if current != name {\n        pp_append_preset(session.share(), name)\n    }',
                '    pp_append_preset(session.share(), name)',
            ),
            (
                "skip-unconfined-guard",
                "packages/interaction/permission-presets/src/index.at",
                '    if sb.tag() == TAG_UNDEFINED {',
                '    if false {',
            ),
            (
                "wrong-custom-label",
                "packages/interaction/permission-presets/src/index.at",
                '        co.set_str("name", JsVal.of_str("Custom"))',
                '        co.set_str("name", JsVal.of_str("Other"))',
            ),
        )

        def run_mutation(item: tuple[str, str, str, str]) -> tuple[str, int]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh096-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td) / "iso")
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                self.assertIn(old, src, msg=f"anchor missing for {name}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "096", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                return name, proc.returncode

        with ThreadPoolExecutor(max_workers=2) as pool:
            for name, rc in pool.map(run_mutation, mutations):
                with self.subTest(mutation=name):
                    self.assertNotEqual(rc, 0, msg=f"mutation {name} unexpectedly passed")


if __name__ == "__main__":
    unittest.main()
