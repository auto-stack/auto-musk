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


class Plan026CordisLifecycleTest(unittest.TestCase):
    def test_v01_check_source_026_scc_and_negative_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh026-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "026", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "026")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 1)
            self.assertEqual(check["peer_checks"][0]["source"], "vendor/cordis/src/registry.ts")
            self.assertEqual(len(check["shared_targets"]), 1)
            self.assertEqual(check["covered_source_count"], 18)

            # Neg 1: corrupt registry.ts peer blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock_path = iso1 / "upstream" / "dsh.lock"
            lock_txt = lock_path.read_text(encoding="utf-8")
            lock_path.write_text(
                lock_txt.replace("478cf036cb2339fcd6c092ee0cb6f2babc500014", "0" * 40),
                encoding="utf-8",
            )
            neg1 = subprocess.run(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "026", "--repo", str(DSH_REPO)],
                cwd=str(iso1),
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: remove 025 from leaf 026 depends_on
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock_path2 = iso2 / "upstream" / "dsh.lock"
            lock_txt2 = lock_path2.read_text(encoding="utf-8")
            lock_path2.write_text(
                lock_txt2.replace('depends_on = ["010", "024", "025"]', 'depends_on = ["010", "024"]'),
                encoding="utf-8",
            )
            neg2 = subprocess.run(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "026", "--repo", str(DSH_REPO)],
                cwd=str(iso2),
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("missing from declared depends_on sources", neg2.stderr)

            # Neg 3: cosmokit barrel bypass in shared runtime.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            rt_file = iso3 / "vendor" / "cordis" / "src" / "runtime.at"
            rt_file.write_text("use cosmokit.misc.JsVal\n" + rt_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = subprocess.run(
                [sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "026", "--repo", str(DSH_REPO)],
                cwd=str(iso3),
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(neg3.returncode, 0)
            self.assertIn("bypassed barrel `cosmokit.index`", neg3.stderr)

    def test_v02_compare_026_vitest_and_dual_side_parity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh026-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "026", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 12)
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            receipt = rep["proof"]
            self.assertEqual(receipt["engine"], "a2r")
            self.assertGreaterEqual(receipt["a2r_dispatches"], 1)
            self.assertEqual(receipt["legacy_dispatches"], 0)
            ts_out = (out_dir / "ts-traces.jsonl").read_text(encoding="utf-8")
            auto_out = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8")
            self.assertIn("ALL_SPEC_PASS|4", auto_out)
            self.assertIn("ALL_SPEC_PASS|4", ts_out)

    def test_v03_ts_and_auto_cross_package_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh026-types-") as td:
            td_path = pathlib.Path(td)
            ext = td_path / "rc"
            subprocess.run(
                [sys.executable, "-B", "-c", (
                    "import pathlib, sys; sys.path.insert(0, r'" + str(REPO_ROOT / "tools" / "dsh") + "'); "
                    "import verify; verify.extract_git_archive(pathlib.Path(r'" + str(DSH_REPO) + "'), '" + PINNED_COMMIT + "', pathlib.Path(r'" + str(ext) + "'))"
                )],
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
                    "@deepseek-ai/cordis...",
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
                "types": [],
                "paths": mapped_paths,
            }
            pos_probe = td_path / "cordis-lifecycle-types.ts"
            pos_probe.write_text(
                (REPO_ROOT / "tools" / "dsh" / "probes" / "cordis-lifecycle-types.ts").read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            tsc_pos_cfg = td_path / "tsconfig.pos.json"
            tsc_pos_cfg.write_text(
                json.dumps({"extends": "./rc/tsconfig.base.json", "compilerOptions": tsc_opts, "files": ["./cordis-lifecycle-types.ts"]}),
                encoding="utf-8",
            )
            tsc_pos = run_cmd(["node", str(tsc_js), "-p", str(tsc_pos_cfg)], td_path)
            self.assertEqual(tsc_pos.returncode, 0, msg=f"{tsc_pos.stdout}\n{tsc_pos.stderr}")

            neg_probe = td_path / "cordis-lifecycle-types-neg.ts"
            neg_probe.write_text(
                pos_probe.read_text(encoding="utf-8")
                + "\nconst _badState: number = fib.state === 'broken'\n",
                encoding="utf-8",
            )
            tsc_neg_cfg = td_path / "tsconfig.neg.json"
            tsc_neg_cfg.write_text(
                json.dumps({"extends": "./rc/tsconfig.base.json", "compilerOptions": tsc_opts, "files": ["./cordis-lifecycle-types-neg.ts"]}),
                encoding="utf-8",
            )
            tsc_neg = run_cmd(["node", str(tsc_js), "-p", str(tsc_neg_cfg)], td_path)
            self.assertNotEqual(tsc_neg.returncode, 0)

            def build_auto_consumer(main_src: str, expect_marker: str | None = None) -> subprocess.CompletedProcess[str]:
                with tempfile.TemporaryDirectory(prefix="dsh026-autoc-") as atd:
                    atd_path = pathlib.Path(atd)
                    pkgs = atd_path / "pkgs"
                    shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", pkgs / "cosmokit")
                    shutil.copytree(REPO_ROOT / "vendor" / "cordis", pkgs / "cordis")
                    app_dir = atd_path / "app"
                    (app_dir / "src").mkdir(parents=True, exist_ok=True)
                    (app_dir / "pac.at").write_text(
                        'name: "consumer026"\nversion: "0.1.0"\napi: "rust"\n\n'
                        'dep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\n'
                        'dep "cordis" {\n    path: "../pkgs/cordis"\n}\n',
                        encoding="utf-8",
                    )
                    (app_dir / "src" / "main.at").write_text(main_src, encoding="utf-8")
                    proof_path = atd_path / "a2r-proof.json"
                    env = dict(os.environ)
                    env["AUTO_ACE_RUST"] = "ace"
                    env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
                    rc = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app_dir, env=env)
                    if rc.returncode != 0:
                        return rc
                    proof = json.loads(proof_path.read_text(encoding="utf-8"))
                    self.assertEqual(proof.get("engine"), "a2r")
                    self.assertEqual(proof.get("legacy_dispatches"), 0)
                    rc2 = run_cmd(
                        ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app_dir / "consumer026.exe")],
                        cwd=app_dir,
                    )
                    self.assertEqual(rc2.returncode, 0, msg=f"{rc2.stdout}\n{rc2.stderr}")
                    rp = run_cmd([str(app_dir / "consumer026.exe")], cwd=app_dir)
                    self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
                    if expect_marker:
                        self.assertIn(expect_marker, rp.stdout)
                    return rp

            pos_auto = (
                'use cordis.context.Context\n'
                'use cordis.reflect.ReflectService\n'
                'use cordis.events.EventsService\n'
                'use cordis.logger.LoggerLevel\n'
                'use cordis.fiber.FiberState\n'
                'use cordis.fiber.CordisError\n'
                'use cordis.fiber.Fiber\n'
                'use cordis.fiber.drain_microtasks\n'
                'use cordis.registry.Inject\n'
                'use cordis.registry.RegistryService\n'
                'use cosmokit.index.JsVal\n'
                'fn main() int {\n'
                '    var ctx = Context.new()\n'
                '    var _reg = RegistryService.from_ctx(ctx)\n'
                '    var _fib = Fiber.from_ctx(ctx)\n'
                '    if _fib.state() != FiberState.ACTIVE() { return 1 }\n'
                '    var ce = CordisError.make("INACTIVE_EFFECT", "")\n'
                '    if ce.code != "INACTIVE_EFFECT" { return 2 }\n'
                '    var arr = JsVal.of_array()\n'
                '    arr.arr_push(JsVal.of_str("db"))\n'
                '    var resolved = Inject.resolve(arr, JsVal.of_undefined())\n'
                '    if !resolved.has_own_str("db") { return 3 }\n'
                '    drain_microtasks()\n'
                '    print("CONSUMER_026_OK|" + _fib.name())\n'
                '    return 0\n'
                '}\n'
            )
            # Note: verify JsVal method exists cleanly or use own_enumerable_string_keys; check before run.
            pos_auto_clean = pos_auto.replace(
                'if !resolved.has_own_str("db") { return 3 }',
                'if resolved.own_enumerable_string_keys().len() != 1 { return 3 }',
            )
            cpos = build_auto_consumer(pos_auto_clean, expect_marker="CONSUMER_026_OK|root")
            self.assertEqual(cpos.returncode, 0)

            neg_auto = (
                'use cordis.fiber.resolve_config\n'
                'fn main() int {\n'
                '    var _bad = resolve_config(123, 456)\n'
                '    return 0\n'
                '}\n'
            )
            cneg = build_auto_consumer(neg_auto)
            self.assertNotEqual(cneg.returncode, 0)

    def test_v04_four_mandatory_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "fiber_skip_dependent_wait_on_unload",
                "vendor/cordis/src/runtime.at",
                "if fiber_has_waiting_dependents(fid) {",
                "if false && fiber_has_waiting_dependents(fid) {",
            ),
            (
                "fiber_publish_stale_update_config",
                "vendor/cordis/src/runtime.at",
                "if uid >= 0 && cur_cr == cfg_rev && cur_ep == epoch && JsVal { raw: cur_comm }.same_ref(JsVal { raw: comm_raw }) {",
                "if uid >= 0 {",
            ),
            (
                "reflect_committed_shadowed_by_isolate",
                "vendor/cordis/src/runtime.at",
                "var cimpl = proxy_get(comm.share(), JsKey.str(prop), comm.share())\n            if !is_nullable(cimpl) {\n                found_impl = cimpl\n            }",
                "// mutation: skip committed lookup",
            ),
            (
                "registry_keep_apply_as_plugin_name",
                "vendor/cordis/src/runtime.at",
                'if ns != "apply" {',
                'if true {',
            ),
        ]
        for label, rel, old, new in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh026-{label}-") as td:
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
                            "026",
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
