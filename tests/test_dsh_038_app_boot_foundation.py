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
AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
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


class Plan038AppBootFoundationTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh038-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "038", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "038")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 3)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["038"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 63)

            allowed_prefixes = (
                "cosmokit.index.",
                "schemastery.index.",
                "cordis.index.",
                "loader.index.",
                "atomic_write.index.",
                "native_command.index.",
                "plugin_compatibility.",
                "app_boot.",
            )
            src_rels = (
                "packages/boot/app-boot/src/bundle_platform.at",
                "packages/boot/app-boot/src/plugin_compatibility.at",
                "packages/boot/app-boot/src/profile_compatibility.at",
                "packages/boot/app-boot/src/startup_diagnostics.at",
                "packages/boot/app-boot/tests/app_boot_foundation.spec.at",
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

            # Neg 1: corrupt peer blob for plugin-compatibility.ts in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "2e4ca5736a775aceadb0a2a10140af61f94ed2ac", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "038", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: corrupt test_blob for leaf 038 in dsh.lock
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    "92455ac4ff20ab98a9a6305345b55aaeea929646", "0" * 40
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "038", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("test blob mismatch", neg2.stderr)

            # Neg 3: native_command barrel bypass in packages/boot/app-boot/src/bundle_platform.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            bp_file = iso3 / "packages" / "boot" / "app-boot" / "src" / "bundle_platform.at"
            bp_file.write_text("use native_command.host_environment.is_wsl\n" + bp_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "038", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh038-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "038", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 140)
            self.assertEqual(len(receipt["vitest_cases"]), 140)
            self.assertEqual(receipt["vitest_pending_count"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["trace_steps_compared"], 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

    def test_03_negative_mutations_rejected(self) -> None:
        mutations: list[tuple[str, str, str, str]] = [
            (
                "mut1_bundle_platform_skip_wsl_fallback",
                "packages/boot/app-boot/src/bundle_platform.at",
                "if is_wsl(merged) {",
                "if false && is_wsl(merged) {",
            ),
            (
                "mut2_plugin_compat_engines_rewrite_workspace",
                "packages/boot/app-boot/src/plugin_compatibility.at",
                "if !satisfies(runtime_version, r.as_str()) {",
                "if !satisfies(runtime_version, r.as_str()) && !is_workspace_alias(r.as_str()) {",
            ),
            (
                "mut3_profile_compat_skip_accept_risk_guard",
                "packages/boot/app-boot/src/profile_compatibility.at",
                "if enabled && !accept_risk {",
                "if false && enabled && !accept_risk {",
            ),
            (
                "mut4_startup_diag_skip_inactive_first_sort",
                "packages/boot/app-boot/src/startup_diagnostics.at",
                "        var is_act = row_is_active.get(si)\n        if !is_act {",
                "        var is_act = row_is_active.get(si)\n        if true {",
            ),
        ]
        with tempfile.TemporaryDirectory(prefix="dsh038-mut-") as td:
            for name, rel_path, old, new in mutations:
                iso = make_isolated_root(pathlib.Path(td) / name)
                target = iso / rel_path
                src = target.read_text(encoding="utf-8")
                self.assertIn(old, src, msg=f"mutation anchor missing for {name}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "038", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")

    def test_04_typeprobe_and_cross_pkg_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh038-ctrl-") as td:
            td_path = pathlib.Path(td)
            # 1. Negative TypeScript type-probe control
            bad_probe = td_path / "bad-probe.ts"
            bad_probe.write_text(
                f"import {{ assertBundlePlatform }} from '{(DSH_REPO / 'packages/boot/app-boot/src/bundle-platform.ts').as_posix()}'\n"
                "assertBundlePlatform(['linux'], 42)\n",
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

            # 2. Positive & negative Auto cross-package consumption across all 4 app_boot modules
            iso = make_isolated_root(td_path / "iso")
            app = td_path / "consumer-app"
            (app / "src").mkdir(parents=True, exist_ok=True)
            rel_cosmokit = os.path.relpath(iso / "vendor" / "cosmokit", app).replace("\\", "/")
            rel_schemastery = os.path.relpath(iso / "vendor" / "schemastery", app).replace("\\", "/")
            rel_cordis = os.path.relpath(iso / "vendor" / "cordis", app).replace("\\", "/")
            rel_loader = os.path.relpath(iso / "vendor" / "loader", app).replace("\\", "/")
            rel_aw = os.path.relpath(iso / "packages" / "util" / "atomic-write", app).replace("\\", "/")
            rel_nc = os.path.relpath(iso / "packages" / "util" / "native-command", app).replace("\\", "/")
            rel_ab = os.path.relpath(iso / "packages" / "boot" / "app-boot", app).replace("\\", "/")
            (app / "pac.at").write_text(
                'name: "consumer038"\nversion: "0.1.0"\napi: "rust"\n\n'
                f'dep "cosmokit" {{\n    path: "{rel_cosmokit}"\n}}\n'
                f'dep "schemastery" {{\n    path: "{rel_schemastery}"\n}}\n'
                f'dep "cordis" {{\n    path: "{rel_cordis}"\n}}\n'
                f'dep "loader" {{\n    path: "{rel_loader}"\n}}\n'
                f'dep "atomic_write" {{\n    path: "{rel_aw}"\n}}\n'
                f'dep "native_command" {{\n    path: "{rel_nc}"\n}}\n'
                f'dep "app_boot" {{\n    path: "{rel_ab}"\n}}\n',
                encoding="utf-8",
            )
            (app / "src" / "main.at").write_text(
                "use cosmokit.index.JsKey\n"
                "use cosmokit.index.JsVal\n"
                "use cordis.index.Context\n"
                "use cordis.index.drain_microtasks\n"
                "use cordis.index.throw_plain_error\n"
                "use loader.index.Loader\n"
                "use app_boot.bundle_platform.assert_bundle_platform\n"
                "use app_boot.plugin_compatibility.get_dsh_runtime_version\n"
                "use app_boot.profile_compatibility.is_exact_plugin_version\n"
                "use app_boot.startup_diagnostics.capture_startup_composition\n\n"
                "fn main() void {\n"
                "    var p = JsVal.of_array()\n"
                "    p.arr_push(JsVal.of_str(\"linux\"))\n"
                "    assert_bundle_platform(p, \"linux\", JsVal.of_undefined())\n"
                "    if get_dsh_runtime_version() != \"0.2.2-rc.5\" { throw_plain_error(\"AssertionError\", \"rv\") }\n"
                "    if !is_exact_plugin_version(\"1.2.3+build.1\") { throw_plain_error(\"AssertionError\", \"semver\") }\n"
                "    var ctx = Context.new()\n"
                "    var _pl = ctx.plugin(Loader.ctor(), JsVal.of_object())\n"
                "    drain_microtasks()\n"
                "    var diag = capture_startup_composition(ctx.js_val.share())\n"
                "    if diag.prop_own_value(JsKey.str(\"omittedPlugins\")).as_int() != 0 { throw_plain_error(\"AssertionError\", \"diag\") }\n"
                "    print(\"CROSS_PKG_038_OK\")\n"
                "}\n",
                encoding="utf-8",
            )
            proof_path = td_path / "a2r-proof.json"
            aenv = dict(os.environ)
            aenv["AUTO_ACE_RUST"] = "ace"
            aenv["AUTO_ACE_RUST_PROOF"] = str(proof_path)
            arun = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertEqual(arun.returncode, 0, msg=f"{arun.stdout}\n{arun.stderr}")
            cproof = json.loads(proof_path.read_text(encoding="utf-8"))
            self.assertEqual(cproof.get("engine"), "a2r")
            self.assertEqual(cproof.get("legacy_dispatches"), 0)
            rc_bin = run_cmd(
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "consumer038.exe")],
                cwd=app,
            )
            self.assertEqual(rc_bin.returncode, 0, msg=f"{rc_bin.stdout}\n{rc_bin.stderr}")
            rp = run_cmd([str(app / "consumer038.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn("CROSS_PKG_038_OK", rp.stdout)

            # Negative control: importing non-existent symbol fails
            (app / "src" / "main.at").write_text(
                "use app_boot.bundle_platform.NonExistentAppBootSymbol\nfn main() void {}\n",
                encoding="utf-8",
            )
            neg_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertNotEqual(neg_auto.returncode, 0)


if __name__ == "__main__":
    unittest.main()
