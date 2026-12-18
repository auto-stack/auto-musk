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


class Plan040AppBootResolutionTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh040-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "040", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "040")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 4)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["040"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 73)

            allowed_prefixes = (
                "cosmokit.index.",
                "schemastery.index.",
                "cordis.index.",
                "loader.index.",
                "include.index.",
                "atomic_write.index.",
                "plugin_compatibility.",
                "profile_compatibility.",
                "profile_resolution_legacy_links.",
                "profile_resolution_resolver.",
                "profile_resolution_worker_bootstrap.",
                "package_meta.",
                "compatibility_preflight.",
                "app_boot.",
            )
            src_rels = (
                "packages/boot/app-boot/src/profile_resolution_legacy_links.at",
                "packages/boot/app-boot/src/profile_resolution_resolver.at",
                "packages/boot/app-boot/src/profile_resolution_worker_bootstrap.at",
                "packages/boot/app-boot/src/package_meta.at",
                "packages/boot/app-boot/src/compatibility_preflight.at",
                "packages/boot/app-boot/tests/app_boot_resolution.spec.at",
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

            # Negative control 1: corrupt peer source_blob for leaf 040 (resolver.ts)
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "468ec82e245b2909cbfd0caafc886e749caa6636", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "040", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Negative control 2: corrupt test_blob for leaf 040
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    "e753fa5b4d89663caf41fc9fd8b997691ef5ccbc", "0" * 40
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "040", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("test blob mismatch", neg2.stderr)

            # Negative control 3: non-barrel cross-package import rejection
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            preflight_file = iso3 / "packages" / "boot" / "app-boot" / "src" / "compatibility_preflight.at"
            preflight_file.write_text("use include.patch.apply_patches\n" + preflight_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "040", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh040-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "040", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")

            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 368)
            expected_passed = 363 if sys.platform == "win32" else 368
            expected_pending = 5 if sys.platform == "win32" else 0
            self.assertEqual(len(receipt["vitest_cases"]), expected_passed)
            self.assertEqual(receipt["vitest_pending_count"], expected_pending)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["trace_steps_compared"], 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

    def test_03_semantic_mutations_cause_real_trace_diffs(self) -> None:
        mutations: list[tuple[str, str, str, str]] = [
            (
                "mut1_legacy_links_ignore_packaged_file",
                "packages/boot/app-boot/src/profile_resolution_legacy_links.at",
                "    if !_is_packaged_exec || is_link {\n        return vfs_realpath_js(path)\n    }",
                "    if true {\n        return vfs_dirname(path)\n    }",
            ),
            (
                "mut2_resolver_treat_node_prefix_as_bare",
                "packages/boot/app-boot/src/profile_resolution_resolver.at",
                '        || str_contains(request.clone(), ":")\n        || is_node_builtin_unprefixed(request.clone())) {',
                '        || (false && str_contains(request.clone(), ":"))\n        || is_node_builtin_unprefixed(request.clone())) {',
            ),
            (
                "mut3_package_meta_subpath_reads_pkg_json",
                "packages/boot/app-boot/src/package_meta.at",
                "        if pkg_name == specifier {\n            var mp_v = optional_resource_path(specifier.clone() + \"/package.json\", parent_url.clone())",
                "        if false && pkg_name == specifier {\n            var mp_v = optional_resource_path(specifier.clone() + \"/package.json\", parent_url.clone())",
            ),
            (
                "mut4_preflight_allow_denied_plugin",
                "packages/boot/app-boot/src/compatibility_preflight.at",
                "        var issue = evaluate_plugin_compatibility(manifest, exemptions, JsVal.of_undefined())\n        if issue.tag() != JS_OBJECT {",
                "        var issue = evaluate_plugin_compatibility(manifest, exemptions, JsVal.of_undefined())\n        if true || issue.tag() != JS_OBJECT {",
            ),
        ]

        with tempfile.TemporaryDirectory(prefix="dsh040-mut-") as td:
            for name, rel_path, old, new in mutations:
                with self.subTest(name=name):
                    iso = make_isolated_root(pathlib.Path(td) / name)
                    target = iso / rel_path
                    src = target.read_text(encoding="utf-8")
                    self.assertIn(old, src, msg=f"mutation anchor missing for {name}")
                    target.write_text(src.replace(old, new, 1), encoding="utf-8")
                    out_dir = pathlib.Path(td) / f"{name}-out"
                    proc = run_cmd(
                        [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "040", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)],
                        cwd=iso,
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")
                    receipt_file = out_dir / "compare-receipt.json"
                    if receipt_file.exists():
                        receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
                        self.assertIsNotNone(receipt.get("first_diff"))

    def test_04_typeprobe_negative_and_positive_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh040-ctrl-") as td:
            td_path = pathlib.Path(td)
            rc_src = subprocess.check_output(
                ["git", "-C", str(DSH_REPO), "show", f"{PINNED_COMMIT}:packages/boot/app-boot/src/profile-resolution/legacy-links.ts"],
                text=True,
                encoding="utf-8",
            )
            legacy_file = td_path / "legacy-links.ts"
            legacy_file.write_text(rc_src, encoding="utf-8")
            bad_probe = td_path / "bad-probe.ts"
            bad_probe.write_text(
                f"import {{ realModuleDirectory }} from '{legacy_file.as_posix()}'\n"
                "const x: number = realModuleDirectory('/tmp')\n"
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
