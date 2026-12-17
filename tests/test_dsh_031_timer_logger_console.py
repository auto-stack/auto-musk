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


class Plan031TimerLoggerConsoleTest(unittest.TestCase):
    def test_check_source_031_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh031-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "031", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "031")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 3)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["031"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 34)

            # Neg 1: corrupt vendor/logger-console/src/browser.ts peer blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "e77ec3c3fb1417c2c59414af1b5c640c663657a6", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "031", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: remove 022 from leaf 031 depends_on
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    'depends_on = ["010", "022", "027"]', 'depends_on = ["010", "027"]'
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "031", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("missing from declared SCC/depends_on sources", neg2.stderr)

            # Neg 3: cordis barrel bypass in vendor/timer/src/index.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            idx_file = iso3 / "vendor" / "timer" / "src" / "index.at"
            idx_file.write_text("use cordis.runtime.Context\n" + idx_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "031", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg3.stderr)

    def test_compare_031_dual_side_parity_and_receipt(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh031-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "031", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 7)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 7)
            self.assertTrue(all(vc.get("status") == "passed" for vc in rep["vitest_cases"]))
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            proof = rep["proof"]
            self.assertEqual(proof["engine"], "a2r")
            self.assertGreaterEqual(proof["a2r_dispatches"], 1)
            self.assertEqual(proof["legacy_dispatches"], 0)
            ts_out = (out_dir / "ts-traces.jsonl").read_text(encoding="utf-8")
            auto_out = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8")
            self.assertIn("ALL_SPEC_PASS|4", auto_out)
            self.assertIn("ALL_SPEC_PASS|4", ts_out)

    def test_compare_031_rejects_semantic_mutations(self) -> None:
        mutations = [
            (
                "timer_throttle_ignore_no_trailing",
                "vendor/timer/src/index.at",
                '} else if st.get_str("no_trailing").is_falsy() {',
                "} else if true {",
            ),
            (
                "timer_iter_throw_wrong_value",
                "vendor/timer/src/index.at",
                'return promise_resolve(make_iter_result(true, JsVal.of_undefined()))',
                'return promise_reject(reason)',
            ),
            (
                "logger_shared_right_align_break",
                "vendor/logger-console/src/console_shared.at",
                'if align == "right" {',
                'if false {',
            ),
            (
                "logger_browser_warn_routed_to_log",
                "vendor/logger-console/src/browser.at",
                'else if msg_type == "warn" { method = "warn" }',
                'else if msg_type == "warn" { method = "log" }',
            ),
        ]
        for label, rel, old, new in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh031-{label}-") as td:
                    iso = make_isolated_root(pathlib.Path(td) / "iso")
                    target = iso / rel
                    txt = target.read_text(encoding="utf-8")
                    self.assertIn(old, txt, msg=f"pattern missing for {label}")
                    target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                    proc = subprocess.run(
                        [
                            sys.executable,
                            "-B",
                            str(iso / "tools" / "dsh" / "verify.py"),
                            "compare",
                            "031",
                            "--repo",
                            str(DSH_REPO),
                        ],
                        cwd=str(iso),
                        capture_output=True,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {label} unexpectedly passed!")

    def test_cross_package_031_positive_and_negative_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh031-xpkg-") as td:
            td_path = pathlib.Path(td)
            ext = td_path / "rc"
            subprocess.run(
                [
                    sys.executable,
                    "-B",
                    "-c",
                    (
                        "import pathlib, sys; sys.path.insert(0, r'" + str(REPO_ROOT / "tools" / "dsh") + "'); "
                        "import verify; verify.extract_git_archive(pathlib.Path(r'" + str(DSH_REPO) + "'), '" + PINNED_COMMIT + "', pathlib.Path(r'" + str(ext) + "'))"
                    ),
                ],
                check=True,
                capture_output=True,
                text=True,
            )
            pnpm_env = dict(os.environ)
            pnpm_env["pnpm_config_manage_package_manager_versions"] = "false"
            inst = run_cmd(
                [
                    "pnpm",
                    "install",
                    "--frozen-lockfile",
                    "--ignore-scripts",
                    "--filter",
                    "@deepseek-ai/cosmokit...",
                    "--filter",
                    "@deepseek-ai/schemastery...",
                    "--filter",
                    "@deepseek-ai/cordis...",
                    "--filter",
                    "@deepseek-ai/cordis-plugin-timer...",
                    "--filter",
                    "@deepseek-ai/cordis-plugin-logger-console...",
                ],
                cwd=ext,
                env=pnpm_env,
            )
            self.assertEqual(inst.returncode, 0, msg=f"{inst.stdout}\n{inst.stderr}")
            tsc_js = ext / "node_modules" / "typescript" / "bin" / "tsc"
            sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
            import verify as dsh_verify
            base_cfg = dsh_verify.loads_jsonc((ext / "tsconfig.base.json").read_text(encoding="utf-8"))
            mapped_paths: dict[str, list[str]] = {}
            for k, targets in base_cfg.get("compilerOptions", {}).get("paths", {}).items():
                rts = []
                for t in targets:
                    ct = str(t).replace("\\", "/").removeprefix("./")
                    cd = ext / ct
                    if "*" not in k and cd.is_dir() and (cd / "index.ts").is_file():
                        rts.append(f"./rc/{ct}/index.ts")
                    else:
                        rts.append(f"./rc/{ct}")
                mapped_paths[k] = rts
            tsc_opts = {
                "noEmit": True,
                "strict": True,
                "noImplicitAny": False,
                "noImplicitThis": False,
                "strictFunctionTypes": False,
                "composite": False,
                "incremental": False,
                "noUncheckedIndexedAccess": False,
                "exactOptionalPropertyTypes": False,
                "noImplicitOverride": False,
                "noUnusedLocals": False,
                "noUnusedParameters": False,
                "typeRoots": [str(ext / "node_modules" / "@types")],
                "types": ["node"],
                "paths": mapped_paths,
            }
            pos_probe = td_path / "timer-logger-console-types.ts"
            pos_probe.write_text(
                (REPO_ROOT / "tools" / "dsh" / "probes" / "timer-logger-console-types.ts").read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            tsc_pos_cfg = td_path / "tsconfig.pos.json"
            tsc_pos_cfg.write_text(
                json.dumps({"extends": "./rc/tsconfig.base.json", "compilerOptions": tsc_opts, "files": ["./timer-logger-console-types.ts"]}),
                encoding="utf-8",
            )
            tsc_pos = run_cmd(["node", str(tsc_js), "-p", str(tsc_pos_cfg)], td_path)
            self.assertEqual(tsc_pos.returncode, 0, msg=f"{tsc_pos.stdout}\n{tsc_pos.stderr}")

            neg_probe = td_path / "timer-logger-console-types-neg.ts"
            neg_probe.write_text(
                pos_probe.read_text(encoding="utf-8")
                + "\nconst _badCfg: SharedConsoleExporter.Config = { colors: true }\n",
                encoding="utf-8",
            )
            tsc_neg_cfg = td_path / "tsconfig.neg.json"
            tsc_neg_cfg.write_text(
                json.dumps({"extends": "./rc/tsconfig.base.json", "compilerOptions": tsc_opts, "files": ["./timer-logger-console-types-neg.ts"]}),
                encoding="utf-8",
            )
            tsc_neg = run_cmd(["node", str(tsc_js), "-p", str(tsc_neg_cfg)], td_path)
            self.assertNotEqual(tsc_neg.returncode, 0)

            def build_auto_consumer(main_src: str, expect_marker: str | None = None) -> tuple[subprocess.CompletedProcess[str], subprocess.CompletedProcess[str] | None]:
                with tempfile.TemporaryDirectory(prefix="dsh031-autoc-") as atd:
                    atd_path = pathlib.Path(atd)
                    pkgs = atd_path / "pkgs"
                    shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", pkgs / "cosmokit")
                    shutil.copytree(REPO_ROOT / "vendor" / "schemastery", pkgs / "schemastery")
                    shutil.copytree(REPO_ROOT / "vendor" / "cordis", pkgs / "cordis")
                    shutil.copytree(REPO_ROOT / "vendor" / "timer", pkgs / "timer")
                    shutil.copytree(REPO_ROOT / "vendor" / "logger-console", pkgs / "logger_console")
                    app_dir = atd_path / "app"
                    (app_dir / "src").mkdir(parents=True, exist_ok=True)
                    (app_dir / "pac.at").write_text(
                        'name: "consumer031"\nversion: "0.1.0"\napi: "rust"\n\n'
                        'dep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\n'
                        'dep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n\n'
                        'dep "cordis" {\n    path: "../pkgs/cordis"\n}\n\n'
                        'dep "timer" {\n    path: "../pkgs/timer"\n}\n\n'
                        'dep "logger_console" {\n    path: "../pkgs/logger_console"\n}\n',
                        encoding="utf-8",
                    )
                    (app_dir / "src" / "main.at").write_text(main_src, encoding="utf-8")
                    proof_path = atd_path / "a2r-proof.json"
                    env = dict(os.environ)
                    env["AUTO_ACE_RUST"] = "ace"
                    env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
                    rc = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app_dir, env=env)
                    if rc.returncode != 0:
                        return rc, None
                    proof = json.loads(proof_path.read_text(encoding="utf-8"))
                    self.assertEqual(proof.get("engine"), "a2r")
                    self.assertEqual(proof.get("legacy_dispatches"), 0)
                    rc2 = run_cmd(
                        ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app_dir / "consumer031.exe")],
                        cwd=app_dir,
                    )
                    self.assertEqual(rc2.returncode, 0, msg=f"{rc2.stdout}\n{rc2.stderr}")
                    rp = run_cmd([str(app_dir / "consumer031.exe")], cwd=app_dir)
                    if expect_marker and rp.returncode == 0:
                        self.assertIn(expect_marker, rp.stdout)
                    return rc, rp

            pos_auto = (
                'use cosmokit.index.JsVal\n'
                'use cordis.index.Context\n'
                'use cordis.index.drain_microtasks\n'
                'use timer.index.TimerService\n'
                'use timer.index.timer_advance_ms\n'
                'use timer.index.timer_reset\n'
                'use logger_console.index.ConsoleExporter as NodeConsole\n'
                'use logger_console.index.inspect_formatter\n'
                'use logger_console.browser.ConsoleExporter as BrowserConsole\n'
                'fn main() int {\n'
                '    timer_reset()\n'
                '    var ctx = Context.new()\n'
                '    var _pt = ctx.plugin(TimerService.ctor(), JsVal.of_undefined())\n'
                '    var _pn = ctx.plugin(NodeConsole.ctor(), JsVal.of_undefined())\n'
                '    var _pb = ctx.plugin(BrowserConsole.ctor(), JsVal.of_undefined())\n'
                '    drain_microtasks()\n'
                '    timer_advance_ms(5i64)\n'
                '    var o = JsVal.of_object(); o.set_str("a", JsVal.of_int(1))\n'
                '    var s = inspect_formatter(o, JsVal.of_object())\n'
                '    var _d = ctx.fiber().dispose()\n'
                '    drain_microtasks()\n'
                '    print("CONSUMER_031_OK|" + s)\n'
                '    return 0\n'
                '}\n'
            )
            rc_pos, rp_pos = build_auto_consumer(pos_auto, expect_marker="CONSUMER_031_OK|{ a: 1 }")
            self.assertEqual(rc_pos.returncode, 0, msg=f"{rc_pos.stdout}\n{rc_pos.stderr}")
            self.assertIsNotNone(rp_pos)
            self.assertEqual(rp_pos.returncode, 0, msg=f"{rp_pos.stdout}\n{rp_pos.stderr}")

            neg_auto = (
                'use timer.index.timer_advance_ms\n'
                'fn main() int {\n'
                '    timer_advance_ms("bad")\n'
                '    return 0\n'
                '}\n'
            )
            rc_neg, _ = build_auto_consumer(neg_auto)
            self.assertNotEqual(rc_neg.returncode, 0)
