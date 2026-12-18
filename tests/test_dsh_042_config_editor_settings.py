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


def run_verify(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY_PY), *args],
        cwd=str(REPO_ROOT),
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


def run_cmd(cmd: list[str], cwd: pathlib.Path, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    exe = cmd[0]
    if os.name == "nt" and not pathlib.Path(exe).exists():
        resolved = shutil.which(exe)
        if resolved:
            cmd = [resolved, *cmd[1:]]
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan042ConfigEditorSettingsTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh042-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "042", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "042")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 3)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["042"]["scc_deferred_sources"], [])
            self.assertEqual(graph["leaves"]["042"]["source_blob"], "5e9a9cd59d020b6b2eddc11640bba3702f8007f2")
            self.assertGreaterEqual(check["covered_source_count"], 85)

            allowed_prefixes = (
                "cosmokit.index.",
                "schemastery.index.",
                "cordis.index.",
                "loader.index.",
                "include.index.",
                "group.index.",
                "atomic_write.index.",
                "native_command.index.",
                "home_paths.index.",
                "package_manifest.index.",
                "official_bundles.index.",
                "launch_environment.index.",
                "brand.index.",
                "util_values.index.",
                "app_boot.index.",
                "config_editor.index.",
                "settings.index.",
                "redact.",
                "types.",
                "schema.",
            )
            src_rels = (
                "packages/boot/config-editor/src/index.at",
                "packages/settings/settings/src/types.at",
                "packages/settings/settings/src/schema.at",
                "packages/settings/settings/src/index.at",
                "packages/settings/settings/tests/config_editor_settings.spec.at",
            )
            for rel in src_rels:
                txt = (REPO_ROOT / rel).read_text(encoding="utf-8")
                self.assertNotIn("use.rs", txt, msg=rel)
                self.assertNotIn('extern "C"', txt, msg=rel)
                for line in txt.splitlines():
                    stripped = line.strip()
                    if stripped.startswith("use "):
                        self.assertTrue(
                            stripped[4:].startswith(allowed_prefixes),
                            msg=f"disallowed non-barrel import in {rel}: {stripped}",
                        )

            for pkg_dir in ("packages/boot/config-editor", "packages/settings/settings"):
                rs_files = list((REPO_ROOT / pkg_dir).rglob("*.rs"))
                self.assertEqual(rs_files, [], msg=f"unexpected Rust files in {pkg_dir}: {rs_files}")

            # Negative control 1: corrupt peer source_blob for leaf 042 (config-editor/src/index.ts)
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "8fe686e4784f5dec0a09afa2646cf4f8cdc391e9", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "042", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)

            # Negative control 2: bypass barrel import inside packages/settings/settings/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            idx2 = iso2 / "packages" / "settings" / "settings" / "src" / "index.at"
            idx2.write_text(
                idx2.read_text(encoding="utf-8").replace(
                    "use config_editor.index.ConfigEditor",
                    "use config_editor.internal.ConfigEditor",
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "042", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)

            # Negative control 3: introduce forbidden extern "C" token
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            ce3 = iso3 / "packages" / "boot" / "config-editor" / "src" / "index.at"
            ce3.write_text(ce3.read_text(encoding="utf-8") + '\n// extern "C" forbidden\n', encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "042", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh042-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "042", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")

            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 37)
            self.assertEqual(len(receipt["vitest_cases"]), 37)
            self.assertEqual(receipt["vitest_pending_count"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["trace_steps_compared"], 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

    def test_03_semantic_mutations_cause_real_trace_diffs(self) -> None:
        mutations: list[tuple[str, str, str, str]] = [
            (
                "mut1_schema_project_form_drops_fields",
                "packages/settings/settings/src/schema.at",
                "                if field.tag() != JS_UNDEFINED {\n                    out.set_str(k, project_form(child_schema, field))\n                }",
                "                if false && field.tag() != JS_UNDEFINED {\n                    out.set_str(k, project_form(child_schema, field))\n                }",
            ),
            (
                "mut2_config_editor_matches_override_always_false",
                "packages/boot/config-editor/src/index.at",
                "fn matches_override(patch JsVal, entry JsVal) bool {",
                "fn matches_override(patch JsVal, entry JsVal) bool {\n    if true { return false }",
            ),
            (
                "mut3_settings_conflict_error_drops_code",
                "packages/settings/settings/src/index.at",
                '    err.set_str("code", JsVal.of_str("SETTINGS_CONFLICT"))',
                '    err.set_str("code", JsVal.of_str("WRONG_CONFLICT"))',
            ),
        ]

        with tempfile.TemporaryDirectory(prefix="dsh042-mut-") as td:
            for name, rel_path, old, new in mutations:
                with self.subTest(name=name):
                    iso = make_isolated_root(pathlib.Path(td) / name)
                    target = iso / rel_path
                    src = target.read_text(encoding="utf-8")
                    self.assertIn(old, src, msg=f"mutation anchor missing for {name}")
                    target.write_text(src.replace(old, new, 1), encoding="utf-8")
                    out_dir = pathlib.Path(td) / f"{name}-out"
                    proc = run_cmd(
                        [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "042", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)],
                        cwd=iso,
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")
                    receipt_file = out_dir / "compare-receipt.json"
                    if receipt_file.exists():
                        receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
                        self.assertIsNotNone(receipt.get("first_diff"))

    def test_04_typeprobe_negative_and_positive_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh042-ctrl-") as td:
            td_path = pathlib.Path(td)
            rc_src = subprocess.check_output(
                ["git", "-C", str(DSH_REPO), "show", f"{PINNED_COMMIT}:packages/settings/settings/src/schema.ts"],
                text=True,
                encoding="utf-8",
            )
            schema_file = td_path / "schema.ts"
            schema_file.write_text(
                rc_src.replace(
                    "./redact.ts",
                    str((DSH_REPO / "packages/settings/settings/src/redact.ts")).replace("\\", "/"),
                ),
                encoding="utf-8",
            )
            bad_probe = td_path / "bad-probe.ts"
            bad_probe.write_text(
                f"import {{ isVolatilePath }} from '{schema_file.as_posix()}'\n"
                "import Schema from '@deepseek-ai/schemastery'\n"
                "const bad: number = isVolatilePath(Schema.object({ a: Schema.string() }), ['a'])\n"
                "void bad\n",
                encoding="utf-8",
            )
            tsconfig = {
                "extends": str((DSH_REPO / "tsconfig.base.json").resolve()).replace("\\", "/"),
                "compilerOptions": {
                    "noEmit": True,
                    "strict": True,
                    "composite": False,
                    "incremental": False,
                    "types": ["node"],
                },
                "files": [str(bad_probe).replace("\\", "/")],
            }
            tp_cfg = td_path / "tsconfig.bad.json"
            tp_cfg.write_text(json.dumps(tsconfig), encoding="utf-8")
            tsc_res = run_cmd(["node", str(DSH_REPO / "node_modules" / "typescript" / "bin" / "tsc"), "-p", str(tp_cfg)], cwd=td_path)
            self.assertNotEqual(tsc_res.returncode, 0, msg="negative type probe should fail tsc")


if __name__ == "__main__":
    unittest.main()
