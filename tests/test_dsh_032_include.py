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


class Plan032IncludeTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh032-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "032", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "032")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 2)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["032"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 37)

            # Neg 1: corrupt vendor/include/src/patch.ts peer blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "45a4700bfe1c69349140ab862172622496dde5f6", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "032", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: remove 030 from leaf 032 depends_on
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    'depends_on = ["010", "022", "027", "030"]', 'depends_on = ["010", "022", "027"]'
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "032", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("missing from declared depends_on sources", neg2.stderr)

            # Neg 3: loader barrel bypass in vendor/include/src/index.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            idx_file = iso3 / "vendor" / "include" / "src" / "index.at"
            idx_file.write_text("use loader.config_runtime.EntryTree\n" + idx_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "032", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)
            self.assertIn("bypassed barrel `loader.index`", neg3.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh032-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "032", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 12)
            expected_pending = 1 if sys.platform == "win32" else 0
            expected_passed = 12 - expected_pending
            self.assertEqual(rep["vitest_pending_count"], expected_pending)
            self.assertEqual(len(rep["vitest_cases"]), expected_passed)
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
            self.assertIn("vendor/include/src/index.ts", ts_paths)
            self.assertIn("vendor/include/src/journal.ts", ts_paths)
            self.assertIn("vendor/include/src/patch.ts", ts_paths)

    def test_03_negative_mutations_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh032-neg-") as td:
            td_path = pathlib.Path(td)

            # Mut 1: break merge_records created+removed cancellation in journal.at
            iso1 = make_isolated_root(td_path / "m1")
            j1 = iso1 / "vendor" / "include" / "src" / "journal.at"
            t1 = j1.read_text(encoding="utf-8")
            self.assertIn("return JsVal.of_undefined()", t1)
            j1.write_text(t1.replace("return JsVal.of_undefined()", "return newer", 1), encoding="utf-8")
            m1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "compare", "032", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(m1.returncode, 0)

            # Mut 2: invert reconcile conflict precedence (let runtime win key conflict) in journal.at
            iso2 = make_isolated_root(td_path / "m2")
            j2 = iso2 / "vendor" / "include" / "src" / "journal.at"
            t2 = j2.read_text(encoding="utf-8")
            self.assertIn("var _dk = chg.delete_own(JsKey.str(key))", t2)
            j2.write_text(t2.replace("var _dk = chg.delete_own(JsKey.str(key))", "var _dk = true", 1), encoding="utf-8")
            m2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "compare", "032", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(m2.returncode, 0)

            # Mut 3: disable patch name mismatch skip in patch.at
            iso3 = make_isolated_root(td_path / "m3")
            p3 = iso3 / "vendor" / "include" / "src" / "patch.at"
            t3 = p3.read_text(encoding="utf-8")
            self.assertIn("if mismatch {", t3)
            p3.write_text(t3.replace("if mismatch {", "if false {", 1), encoding="utf-8")
            m3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "compare", "032", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(m3.returncode, 0)

            # Mut 4: drop `!!js` representation in yaml_dump_entry_list in index.at
            iso4 = make_isolated_root(td_path / "m4")
            i4 = iso4 / "vendor" / "include" / "src" / "index.at"
            t4 = i4.read_text(encoding="utf-8")
            self.assertIn('return "!!js " + dump_yaml_scalar_str(expr_v.as_str())', t4)
            i4.write_text(t4.replace('return "!!js " + dump_yaml_scalar_str(expr_v.as_str())', 'return dump_yaml_scalar_str(expr_v.as_str())', 1), encoding="utf-8")
            m4 = run_cmd([sys.executable, "-B", str(iso4 / "tools" / "dsh" / "verify.py"), "compare", "032", "--repo", str(DSH_REPO)], cwd=iso4)
            self.assertNotEqual(m4.returncode, 0)

    def test_04_typeprobe_and_cross_pkg_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh032-posneg-") as td:
            td_path = pathlib.Path(td)

            # 1. Negative TypeScript type-probe control (invalid stage in ConfigFileError)
            bad_probe = td_path / "bad-type-probe.ts"
            bad_probe.write_text(
                "import { ConfigFileError } from '@deepseek-ai/cordis-plugin-include'\n"
                "const e = new ConfigFileError('badstage', './a.json', null)\n"
                "void e\n",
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
                                "@deepseek-ai/cordis-plugin-include": ["./vendor/include/src"],
                                "@deepseek-ai/cordis-plugin-loader": ["./vendor/loader/src"],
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
            pkgs = consumer_dir / "pkgs"
            for name, rel in [
                ("cosmokit", "vendor/cosmokit"),
                ("schemastery", "vendor/schemastery"),
                ("cordis", "vendor/cordis"),
                ("loader", "vendor/loader"),
                ("include", "vendor/include"),
            ]:
                shutil.copytree(REPO_ROOT / rel, pkgs / name)
            app = consumer_dir / "app"
            (app / "src").mkdir(parents=True)
            (app / "pac.at").write_text(
                'name: "inc-consumer"\nversion: "0.1.0"\napi: "rust"\n\n'
                'dep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n'
                'dep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n'
                'dep "cordis" {\n    path: "../pkgs/cordis"\n}\n'
                'dep "loader" {\n    path: "../pkgs/loader"\n}\n'
                'dep "include" {\n    path: "../pkgs/include"\n}\n',
                encoding="utf-8",
            )
            (app / "src" / "main.at").write_text(
                "use cosmokit.index.JsVal\n"
                "use schemastery.index.js_json_parse\n"
                "use cordis.index.Context\n"
                "use cordis.index.drain_microtasks\n"
                "use cordis.index.throw_plain_error\n"
                "use include.index.Include\n"
                "use include.index.ConfigFileError\n"
                "use include.index.apply_entry_patches\n"
                "use include.index.entry_list_schema\n\n"
                "fn main() void {\n"
                "    var _ic = Include.ctor()\n"
                "    var _sch = entry_list_schema()\n"
                "    var _err = ConfigFileError.new(\"read\", \"./x.json\", JsVal.of_undefined())\n"
                "    var is_cfe = ConfigFileError.is_instance(_err.js_val)\n"
                "    if !is_cfe { throw_plain_error(\"AssertionError\", \"is_instance\") }\n"
                "    var d = js_json_parse(\"[{\\\"id\\\":\\\"x\\\",\\\"name\\\":\\\"ex\\\"}]\")\n"
                "    var p = js_json_parse(\"[{\\\"id\\\":\\\"x\\\",\\\"disabled\\\":true}]\")\n"
                "    var out = apply_entry_patches(d, p, JsVal.of_undefined())\n"
                "    if out.arr_get(0).get_str(\"disabled\").is_falsy() { throw_plain_error(\"AssertionError\", \"disabled\") }\n"
                "    var ctx = Context.new()\n"
                "    var _d = ctx.fiber().dispose()\n"
                "    drain_microtasks()\n"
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
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "consumer032.exe")],
                cwd=app,
            )
            self.assertEqual(rc_bin.returncode, 0, msg=f"{rc_bin.stdout}\n{rc_bin.stderr}")
            rp = run_cmd([str(app / "consumer032.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn("CROSS_PKG_OK", rp.stdout)

            # Negative control: importing non-existent symbol from `include.index` fails compilation
            (app / "src" / "main.at").write_text(
                "use include.index.NonExistentIncludeSymbol\nfn main() void {}\n",
                encoding="utf-8",
            )
            neg_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertNotEqual(neg_auto.returncode, 0)


if __name__ == "__main__":
    unittest.main()
