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


class Plan034BootUtilCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh034-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "034", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "034")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 7)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["034"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 46)

            # Neg 1: corrupt peer blob for packages/util/launch-environment/src/index.ts in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "ddd6ecd46be42e1a43a2fc0a44fd646ab8dd4146", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "034", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: corrupt depends_on for leaf 034 in dsh.lock
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    'test_blob = "716355ffe66c05cf6cf8134ac6c2261a228d0f95"',
                    'test_blob = "' + ("0" * 40) + '"',
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "034", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("test blob mismatch", neg2.stderr)

            # Neg 3: cordis barrel bypass in packages/util/launch-environment/src/index.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            le_file = iso3 / "packages" / "util" / "launch-environment" / "src" / "index.at"
            le_file.write_text("use cordis.runtime.Context\n" + le_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "034", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg3.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh034-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "034", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 18)
            self.assertTrue(all(vc.get("status") == "passed" for vc in rep["vitest_cases"]))
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            proof = rep["proof"]
            self.assertEqual(proof["engine"], "a2r")
            self.assertEqual(proof["legacy_dispatches"], 0)
            self.assertGreater(proof["a2r_dispatches"], 0)
            ts_out = (out_dir / "ts-traces.jsonl").read_text(encoding="utf-8")
            auto_out = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8")
            self.assertIn("ALL_SPEC_PASS|4", auto_out)
            self.assertIn("ALL_SPEC_PASS|4", ts_out)
            ts_paths = {item["resolved_rel"] for item in rep["ts_resolved_imports"]}
            self.assertIn("packages/util/official-bundles/src/index.ts", ts_paths)
            self.assertIn("packages/util/official-bundles/src/bundles.ts", ts_paths)
            self.assertIn("packages/util/official-bundles/src/plugin-manager.ts", ts_paths)
            self.assertIn("packages/util/official-bundles/src/catalog.generated.ts", ts_paths)
            self.assertIn("packages/util/brand/src/index.ts", ts_paths)
            self.assertIn("packages/util/launch-environment/src/index.ts", ts_paths)

    def test_03_negative_mutations_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh034-neg-") as td:
            td_path = pathlib.Path(td)

            # Mut 1: break PROFILE_TEMPLATES['sdk-minimal'] in bundles.at
            iso1 = make_isolated_root(td_path / "m1")
            b1 = iso1 / "packages" / "util" / "official-bundles" / "src" / "bundles.at"
            t1 = b1.read_text(encoding="utf-8")
            self.assertIn('out.set_str("sdk-minimal", make_tpl_entry(str_array_1("@deepseek-ai/dsh-sdk-minimal")))', t1)
            b1.write_text(
                t1.replace(
                    'out.set_str("sdk-minimal", make_tpl_entry(str_array_1("@deepseek-ai/dsh-sdk-minimal")))',
                    'out.set_str("sdk-minimal", make_tpl_entry(str_array_1("@deepseek-ai/dsh-base")))',
                    1,
                ),
                encoding="utf-8",
            )
            m1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "compare", "034", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(m1.returncode, 0)

            # Mut 2: omit '@deepseek-ai/cordis-plugin-loader' in plugin_manager.at
            iso2 = make_isolated_root(td_path / "m2")
            p2 = iso2 / "packages" / "util" / "official-bundles" / "src" / "plugin_manager.at"
            t2 = p2.read_text(encoding="utf-8")
            self.assertIn('arr.arr_push(JsVal.of_str("@deepseek-ai/cordis-plugin-loader"))', t2)
            p2.write_text(t2.replace('    arr.arr_push(JsVal.of_str("@deepseek-ai/cordis-plugin-loader"))\n', "", 1), encoding="utf-8")
            m2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "compare", "034", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(m2.returncode, 0)

            # Mut 3: alter brand_number return value in brand/src/index.at
            iso3 = make_isolated_root(td_path / "m3")
            br3 = iso3 / "packages" / "util" / "brand" / "src" / "index.at"
            t3 = br3.read_text(encoding="utf-8")
            self.assertIn("pub fn brand_number(value f64) f64 {\n    return value\n}", t3)
            br3.write_text(t3.replace("pub fn brand_number(value f64) f64 {\n    return value\n}", "pub fn brand_number(value f64) f64 {\n    return value + 1.0d\n}", 1), encoding="utf-8")
            m3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "compare", "034", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(m3.returncode, 0)

            # Mut 4: drop source_order check in launch-environment lookup_in_snapshot
            iso4 = make_isolated_root(td_path / "m4")
            le4 = iso4 / "packages" / "util" / "launch-environment" / "src" / "index.at"
            t4 = le4.read_text(encoding="utf-8")
            self.assertIn("if js_str_array_includes(sources.share(), source.clone()) {", t4)
            le4.write_text(t4.replace("if js_str_array_includes(sources.share(), source.clone()) {", "if true {", 1), encoding="utf-8")
            m4 = run_cmd([sys.executable, "-B", str(iso4 / "tools" / "dsh" / "verify.py"), "compare", "034", "--repo", str(DSH_REPO)], cwd=iso4)
            self.assertNotEqual(m4.returncode, 0)

    def test_04_typeprobe_and_cross_pkg_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh034-posneg-") as td:
            td_path = pathlib.Path(td)

            # 1. Negative TypeScript type-probe control (invalid LaunchEnvironmentSource value)
            bad_probe = td_path / "bad-type-probe.ts"
            bad_probe.write_text(
                "import { createLaunchEnvironmentSnapshot } from '@deepseek-ai/dsh-launch-environment'\n"
                "createLaunchEnvironmentSnapshot([{ source: 'bad-layer', values: {} }])\n",
                encoding="utf-8",
            )
            tsconfig = td_path / "tsconfig.json"
            tsconfig.write_text(
                json.dumps(
                    {
                        "compilerOptions": {
                            "target": "ES2024",
                            "module": "NodeNext",
                            "moduleResolution": "NodeNext",
                            "strict": True,
                            "noEmit": True,
                            "skipLibCheck": True,
                            "baseUrl": str(DSH_REPO),
                            "paths": {
                                "@deepseek-ai/dsh-launch-environment": ["./packages/util/launch-environment/src"],
                                "@deepseek-ai/cordis": ["./vendor/cordis/src"],
                                "@deepseek-ai/cosmokit": ["./vendor/cosmokit/src"],
                                "@deepseek-ai/schemastery": ["./vendor/schemastery/src"],
                            },
                        },
                        "include": [str(bad_probe)],
                    }
                ),
                encoding="utf-8",
            )
            tsc_cmd = str(DSH_REPO / "node_modules" / ".bin" / ("tsc.cmd" if os.name == "nt" else "tsc"))
            neg_tsc = run_cmd([tsc_cmd, "-p", str(tsconfig)], cwd=DSH_REPO)
            self.assertNotEqual(neg_tsc.returncode, 0, msg="negative type probe unexpectedly type-checked")

            # 2. Cross-package Auto consumer control: positive + negative assertion
            consumer_dir = td_path / "consumer"
            for rel in [
                "vendor/cosmokit",
                "vendor/schemastery",
                "vendor/cordis",
                "packages/util/package-manifest",
                "packages/util/official-bundles",
                "packages/util/brand",
                "packages/util/launch-environment",
            ]:
                shutil.copytree(REPO_ROOT / rel, consumer_dir / rel)
            app = consumer_dir / "app"
            (app / "src").mkdir(parents=True)
            (app / "pac.at").write_text(
                'name: "boot-util-consumer"\nversion: "0.1.0"\napi: "rust"\n\n'
                'dep "cosmokit" {\n    path: "../vendor/cosmokit"\n}\n'
                'dep "schemastery" {\n    path: "../vendor/schemastery"\n}\n'
                'dep "cordis" {\n    path: "../vendor/cordis"\n}\n'
                'dep "package_manifest" {\n    path: "../packages/util/package-manifest"\n}\n'
                'dep "official_bundles" {\n    path: "../packages/util/official-bundles"\n}\n'
                'dep "brand" {\n    path: "../packages/util/brand"\n}\n'
                'dep "launch_environment" {\n    path: "../packages/util/launch-environment"\n}\n',
                encoding="utf-8",
            )
            (app / "src" / "main.at").write_text(
                "use cosmokit.index.JsKey\n"
                "use cosmokit.index.JsVal\n"
                "use cordis.index.Context\n"
                "use cordis.index.throw_plain_error\n"
                "use package_manifest.index.DshPackageManifest\n"
                "use official_bundles.index.official_on_demand_catalog\n"
                "use brand.index.brand_string\n"
                "use launch_environment.index.create_launch_environment_snapshot\n"
                "use launch_environment.index.launched_through_ssh\n\n"
                "fn main() void {\n"
                "    var pm = DshPackageManifest.make(brand_string(\"demo\"), \"0.1.0\")\n"
                "    if pm.name() != \"demo\" { throw_plain_error(\"AssertionError\", \"name\") }\n"
                "    var cat = official_on_demand_catalog()\n"
                "    if cat.arr_len() != 2 { throw_plain_error(\"AssertionError\", \"catalog len\") }\n"
                "    var vals = JsVal.of_object()\n"
                "    vals.set_str(\"SSH_TTY\", JsVal.of_str(\"/dev/pts/1\"))\n"
                "    var lyr = JsVal.of_object()\n"
                "    lyr.set_str(\"source\", JsVal.of_str(\"process\"))\n"
                "    lyr.set_str(\"values\", vals)\n"
                "    var layers = JsVal.of_array()\n"
                "    layers.arr_push(lyr)\n"
                "    var snap = create_launch_environment_snapshot(layers)\n"
                "    if !launched_through_ssh(snap) { throw_plain_error(\"AssertionError\", \"ssh\") }\n"
                "    var _ctx = Context.new()\n"
                "    print(\"CROSS_PKG_OK\")\n"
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
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "consumer034.exe")],
                cwd=app,
            )
            self.assertEqual(rc_bin.returncode, 0, msg=f"{rc_bin.stdout}\n{rc_bin.stderr}")
            rp = run_cmd([str(app / "consumer034.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn("CROSS_PKG_OK", rp.stdout)

            # Negative control: importing non-existent symbol from `official_bundles.index` fails compilation
            (app / "src" / "main.at").write_text(
                "use official_bundles.index.NonExistentBundleSymbol\nfn main() void {}\n",
                encoding="utf-8",
            )
            neg_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertNotEqual(neg_auto.returncode, 0)


if __name__ == "__main__":
    unittest.main()
