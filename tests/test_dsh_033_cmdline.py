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


class Plan033CmdlineTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh033-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "033", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "033")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["checked_symbols"]), 12)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["033"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 38)

            # Neg 1: corrupt packages/boot/cmdline/src/index.ts source blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "5e877f89e95b40ed32cbdeef76f351a23335d683", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "033", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: corrupt expected_type_imports in dsh.lock
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    'expected_type_imports = ["commander", "@deepseek-ai/cordis"]',
                    'expected_type_imports = ["commander"]',
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "033", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("type imports mismatch", neg2.stderr)

            # Neg 3: cordis barrel bypass in packages/boot/cmdline/src/index.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            idx_file = iso3 / "packages" / "boot" / "cmdline" / "src" / "index.at"
            idx_file.write_text("use cordis.runtime.Context\n" + idx_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "033", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg3.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh033-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "033", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 20)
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
            self.assertIn("packages/boot/cmdline/src/index.ts", ts_paths)

    def test_03_negative_mutations_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh033-neg-") as td:
            td_path = pathlib.Path(td)

            # Mut 1: skip snapshot.freeze() in provide_cmdline
            iso1 = make_isolated_root(td_path / "m1")
            c1 = iso1 / "packages" / "boot" / "cmdline" / "src" / "index.at"
            t1 = c1.read_text(encoding="utf-8")
            self.assertIn("var _frozen = snapshot.freeze()", t1)
            c1.write_text(t1.replace("var _frozen = snapshot.freeze()", "var _frozen = snapshot.share()", 1), encoding="utf-8")
            m1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "compare", "033", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(m1.returncode, 0)

            # Mut 2: disable subcommand recursion in has_action
            iso2 = make_isolated_root(td_path / "m2")
            c2 = iso2 / "packages" / "boot" / "cmdline" / "src" / "index.at"
            t2 = c2.read_text(encoding="utf-8")
            self.assertIn("if has_action(cmds.arr_get(i)) {", t2)
            c2.write_text(t2.replace("if has_action(cmds.arr_get(i)) {", "if false {", 1), encoding="utf-8")
            m2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "compare", "033", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(m2.returncode, 0)

            # Mut 3: accept errors without 'commander.' prefix in is_commander_error
            iso3 = make_isolated_root(td_path / "m3")
            c3 = iso3 / "packages" / "boot" / "cmdline" / "src" / "index.at"
            t3 = c3.read_text(encoding="utf-8")
            self.assertIn('if !str_starts_with(code_val.as_str(), "commander.") {', t3)
            c3.write_text(t3.replace('if !str_starts_with(code_val.as_str(), "commander.") {', "if false {", 1), encoding="utf-8")
            m3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "compare", "033", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(m3.returncode, 0)

            # Mut 4: skip microtask scheduling when stdin.readableEnded is true
            iso4 = make_isolated_root(td_path / "m4")
            c4 = iso4 / "packages" / "boot" / "cmdline" / "src" / "index.at"
            t4 = c4.read_text(encoding="utf-8")
            self.assertIn("if is_ended {", t4)
            c4.write_text(t4.replace("if is_ended {", "if false {", 1), encoding="utf-8")
            m4 = run_cmd([sys.executable, "-B", str(iso4 / "tools" / "dsh" / "verify.py"), "compare", "033", "--repo", str(DSH_REPO)], cwd=iso4)
            self.assertNotEqual(m4.returncode, 0)

    def test_04_typeprobe_and_cross_pkg_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh033-posneg-") as td:
            td_path = pathlib.Path(td)

            # 1. Negative TypeScript type-probe control (invalid host missing exit)
            bad_probe = td_path / "bad-type-probe.ts"
            bad_probe.write_text(
                "import { Context } from '@deepseek-ai/cordis'\n"
                "import { provideCmdline } from '@deepseek-ai/dsh-cmdline'\n"
                "const ctx = new Context()\n"
                "provideCmdline(ctx, { args: ['--ok'] })\n",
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
                                "@deepseek-ai/dsh-cmdline": ["./packages/boot/cmdline/src"],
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
                "packages/boot/cmdline",
            ]:
                shutil.copytree(REPO_ROOT / rel, consumer_dir / rel)
            app = consumer_dir / "app"
            (app / "src").mkdir(parents=True)
            (app / "pac.at").write_text(
                'name: "cmdline-consumer"\nversion: "0.1.0"\napi: "rust"\n\n'
                'dep "cosmokit" {\n    path: "../vendor/cosmokit"\n}\n'
                'dep "schemastery" {\n    path: "../vendor/schemastery"\n}\n'
                'dep "cordis" {\n    path: "../vendor/cordis"\n}\n'
                'dep "cmdline" {\n    path: "../packages/boot/cmdline"\n}\n',
                encoding="utf-8",
            )
            (app / "src" / "main.at").write_text(
                "use cosmokit.index.JsKey\n"
                "use cosmokit.index.JsVal\n"
                "use cordis.index.Context\n"
                "use cordis.index.JsCallable\n"
                "use cordis.index.drain_microtasks\n"
                "use cordis.index.proxy_apply\n"
                "use cordis.index.proxy_get\n"
                "use cordis.index.register_js_function\n"
                "use cordis.index.throw_plain_error\n"
                "use cmdline.index.provide_cmdline\n\n"
                "type NoopFn as JsCallable {\n"
                "    pub pad int\n"
                "    fn clone_cb() JsCallable { var c JsCallable = NoopFn { pad: 0 }; return c }\n"
                "    fn invoke(_t JsVal, _a List<JsVal>) JsVal { return JsVal.of_undefined() }\n"
                "}\n\n"
                "fn main() void {\n"
                "    var ctx = Context.new()\n"
                "    var args = JsVal.of_array()\n"
                "    args.arr_push(JsVal.of_str(\"--hello\"))\n"
                "    var host = JsVal.of_object()\n"
                "    host.set_str(\"args\", args.share())\n"
                "    var nf JsCallable = NoopFn { pad: 0 }\n"
                "    host.set_str(\"exit\", register_js_function(\"exit\", 1, false, JsVal.of_undefined(), nf))\n"
                "    provide_cmdline(Context { js_val: ctx.js_val.share(), root_id: ctx.root_id }, host)\n"
                "    args.arr_push(JsVal.of_str(\"--mutated\"))\n"
                "    var ca = ctx.get_prop(\"cmdlineArgs\")\n"
                "    var gf = proxy_get(ca.share(), JsKey.str(\"get\"), ca.share())\n"
                "    var snap = proxy_apply(gf, ca, List<JsVal>.new())\n"
                "    if !snap.is_frozen() || snap.arr_len() != 1 || snap.arr_get(0).as_str() != \"--hello\" {\n"
                "        throw_plain_error(\"AssertionError\", \"bad snapshot\")\n"
                "    }\n"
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
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "consumer033.exe")],
                cwd=app,
            )
            self.assertEqual(rc_bin.returncode, 0, msg=f"{rc_bin.stdout}\n{rc_bin.stderr}")
            rp = run_cmd([str(app / "consumer033.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn("CROSS_PKG_OK", rp.stdout)

            # Negative control: importing non-existent symbol from `cmdline.index` fails compilation
            (app / "src" / "main.at").write_text(
                "use cmdline.index.NonExistentCmdlineSymbol\nfn main() void {}\n",
                encoding="utf-8",
            )
            neg_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertNotEqual(neg_auto.returncode, 0)


if __name__ == "__main__":
    unittest.main()
