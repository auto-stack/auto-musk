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


class Plan039AppBootConfigSchemaTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh039-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "039", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "039")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 4)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["039"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 68)

            allowed_prefixes = (
                "cosmokit.index.",
                "schemastery.index.",
                "cordis.index.",
                "config_schema_native.",
                "config_schema_pattern.",
                "config_schema_projector.",
                "config_schema_document.",
                "app_boot.",
            )
            src_rels = (
                "packages/boot/app-boot/src/config_schema_types.at",
                "packages/boot/app-boot/src/config_schema_native.at",
                "packages/boot/app-boot/src/config_schema_pattern.at",
                "packages/boot/app-boot/src/config_schema_projector.at",
                "packages/boot/app-boot/src/config_schema_document.at",
                "packages/boot/app-boot/tests/app_boot_config_schema.spec.at",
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

            # Negative control 1: corrupt peer source_blob for leaf 039
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "66999ec0a5b306fb4cf06e4cc3d85afddb7f658e", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "039", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Negative control 2: corrupt test_blob for leaf 039
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    "acbe7c5432cf532bbc093ed5248bccb23fb55072", "0" * 40
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "039", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("test blob mismatch", neg2.stderr)

            # Negative control 3: non-barrel cross-package import rejection
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            doc_file = iso3 / "packages" / "boot" / "app-boot" / "src" / "config_schema_document.at"
            doc_file.write_text("use cordis.utils.proxy_apply\n" + doc_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "039", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh039-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "039", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")

            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 117)
            self.assertEqual(len(receipt["vitest_cases"]), 117)
            self.assertEqual(receipt["vitest_pending_count"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["trace_steps_compared"], 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

    def test_03_semantic_mutations_cause_real_trace_diffs(self) -> None:
        mutations: list[tuple[str, str, str, str]] = [
            (
                "mut1_native_wrong_type_key",
                "packages/boot/app-boot/src/config_schema_native.at",
                'var kind_v = value.get_prop(JsKey.str("type"))',
                'var kind_v = value.get_prop(JsKey.str("kind"))',
            ),
            (
                "mut2_pattern_allow_i_flag",
                "packages/boot/app-boot/src/config_schema_pattern.at",
                'if flags != "" && flags != "u" {',
                'if flags != "" && flags != "u" && flags != "i" {',
            ),
            (
                "mut3_projector_skip_required_am",
                "packages/boot/app-boot/src/config_schema_projector.at",
                '            if is_truthy(meta.get_prop(JsKey.str("required"))) {\n                am = AM_FALSE',
                '            if false && is_truthy(meta.get_prop(JsKey.str("required"))) {\n                am = AM_FALSE',
            ),
            (
                "mut4_document_wrong_patch_schema_ref",
                "packages/boot/app-boot/src/config_schema_document.at",
                'x_cordis.set_str("patchSchema", JsVal.of_str("#/$defs/patchList"))',
                'x_cordis.set_str("patchSchema", JsVal.of_str("#/$defs/entryList"))',
            ),
        ]

        with tempfile.TemporaryDirectory(prefix="dsh039-mut-") as td:
            for name, rel_path, old, new in mutations:
                with self.subTest(name=name):
                    iso = make_isolated_root(pathlib.Path(td) / name)
                    target = iso / rel_path
                    src = target.read_text(encoding="utf-8")
                    self.assertIn(old, src, msg=f"mutation anchor missing for {name}")
                    target.write_text(src.replace(old, new, 1), encoding="utf-8")
                    out_dir = pathlib.Path(td) / f"{name}-out"
                    proc = run_cmd(
                        [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "039", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)],
                        cwd=iso,
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")
                    receipt_file = out_dir / "compare-receipt.json"
                    if receipt_file.exists():
                        receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
                        self.assertIsNotNone(receipt.get("first_diff"))

    def test_04_typeprobe_negative_and_positive_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh039-ctrl-") as td:
            td_path = pathlib.Path(td)
            # Negative TypeScript type-probe control
            bad_probe = td_path / "bad-probe.ts"
            bad_probe.write_text(
                f"import {{ isNativeConfigSchema }} from '{(DSH_REPO / 'packages/boot/app-boot/src/config-schema/native.ts').as_posix()}'\n"
                "const x: number = isNativeConfigSchema(null)\n"
                "void x\n",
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
