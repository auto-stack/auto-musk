import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import tomllib
import unittest


REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
VERIFY_PY = REPO_ROOT / "tools" / "dsh" / "verify.py"
DSH_REPO = pathlib.Path(os.environ.get("DSH_REPO", r"D:\github\deepseek-harness"))
AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"

sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
import verify  # noqa: E402


def run_verify(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY_PY), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def make_isolated_root(dst: pathlib.Path) -> pathlib.Path:
    shutil.copytree(REPO_ROOT / "upstream", dst / "upstream", dirs_exist_ok=True)
    shutil.copytree(REPO_ROOT / "vendor", dst / "vendor", dirs_exist_ok=True)
    shutil.copytree(REPO_ROOT / "tools", dst / "tools", dirs_exist_ok=True)
    return dst


def run_cmd(cmd: list[str], cwd: pathlib.Path, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    exe = cmd[0]
    if os.name == "nt" and not pathlib.Path(exe).exists():
        resolved = shutil.which(exe)
        if resolved:
            cmd = [resolved, *cmd[1:]]
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        env=merged_env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan027CordisServiceIndexTest(unittest.TestCase):
    def test_v01_check_source_027_barrel_and_negative_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh027-cs-") as td:
            out_dir = pathlib.Path(td) / "out"
            rep = verify.check_source("027", DSH_REPO, REPO_ROOT, out_dir)
            self.assertEqual(rep["plan_id"], "027")
            self.assertEqual(rep["commit"], tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text("utf-8"))["upstream"]["commit"])
            self.assertEqual(len(rep["peer_checks"]), 1)
            self.assertGreaterEqual(len(rep["checked_symbols"]), 28)

            # Negative control 1: tampered barrel re-export target
            iso1 = make_isolated_root(pathlib.Path(td) / "iso1")
            idx_at = iso1 / "vendor" / "cordis" / "src" / "index.at"
            idx_txt = idx_at.read_text(encoding="utf-8")
            self.assertIn("pub use service.Service", idx_txt)
            idx_at.write_text(idx_txt.replace("pub use service.Service", "pub use context.Context as Service", 1), encoding="utf-8")
            with self.assertRaises(verify.VerifyError):
                verify.check_source("027", DSH_REPO, iso1, pathlib.Path(td) / "o1")

            # Negative control 2: missing barrel re-export
            iso2 = make_isolated_root(pathlib.Path(td) / "iso2")
            idx_at2 = iso2 / "vendor" / "cordis" / "src" / "index.at"
            idx_at2.write_text(
                idx_at2.read_text(encoding="utf-8").replace("pub use service.Service\n", "", 1),
                encoding="utf-8",
            )
            with self.assertRaises(verify.VerifyError):
                verify.check_source("027", DSH_REPO, iso2, pathlib.Path(td) / "o2")

            # Negative control 3: bypassed cosmokit barrel in service.at
            iso3 = make_isolated_root(pathlib.Path(td) / "iso3")
            svc_at = iso3 / "vendor" / "cordis" / "src" / "service.at"
            svc_at.write_text(
                svc_at.read_text(encoding="utf-8").replace("use cosmokit.index.JsVal", "use cosmokit.misc.JsVal", 1),
                encoding="utf-8",
            )
            with self.assertRaises(verify.VerifyError):
                verify.check_source("027", DSH_REPO, iso3, pathlib.Path(td) / "o3")

    def test_v02_compare_027_dual_side_parity_and_receipt(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh027-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "027", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "027")
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            receipt = rep["proof"]
            self.assertEqual(receipt["engine"], "a2r")
            self.assertEqual(receipt["legacy_dispatches"], 0)
            ts_out = (out_dir / "ts-traces.jsonl").read_text(encoding="utf-8")
            auto_out = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8")
            self.assertIn("ALL_SPEC_PASS|4", auto_out)
            self.assertIn("ALL_SPEC_PASS|4", ts_out)

    def test_v03_ts_and_auto_cross_package_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh027-xpkg-") as td:
            td_path = pathlib.Path(td)
            ext = td_path / "rc"
            verify.extract_git_archive(DSH_REPO, PINNED_COMMIT, ext)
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
            base_cfg = verify.loads_jsonc((ext / "tsconfig.base.json").read_text(encoding="utf-8"))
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

            pos_probe = td_path / "cordis-service-index-types.ts"
            pos_probe.write_text(
                (REPO_ROOT / "tools" / "dsh" / "probes" / "cordis-service-index-types.ts").read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            tsc_pos_cfg = td_path / "tsconfig.pos.json"
            tsc_pos_cfg.write_text(
                json.dumps({"extends": "./rc/tsconfig.base.json", "compilerOptions": tsc_opts, "files": ["./cordis-service-index-types.ts"]}),
                encoding="utf-8",
            )
            tsc_pos = run_cmd(["node", str(tsc_js), "-p", str(tsc_pos_cfg)], td_path)
            self.assertEqual(tsc_pos.returncode, 0, msg=f"{tsc_pos.stdout}\n{tsc_pos.stderr}")

            neg_probe = td_path / "cordis-service-index-types-neg.ts"
            neg_probe.write_text(
                pos_probe.read_text(encoding="utf-8")
                + "\nimport { ReflectService } from './rc/vendor/cordis/src/index.ts'\nexport type _Bad = ReflectService\n",
                encoding="utf-8",
            )
            tsc_neg_cfg = td_path / "tsconfig.neg.json"
            tsc_neg_cfg.write_text(
                json.dumps({"extends": "./rc/tsconfig.base.json", "compilerOptions": tsc_opts, "files": ["./cordis-service-index-types-neg.ts"]}),
                encoding="utf-8",
            )
            tsc_neg = run_cmd(["node", str(tsc_js), "-p", str(tsc_neg_cfg)], td_path)
            self.assertNotEqual(tsc_neg.returncode, 0)

            def build_auto_consumer(main_src: str, expect_marker: str | None = None) -> subprocess.CompletedProcess[str]:
                with tempfile.TemporaryDirectory(prefix="dsh027-autoc-") as atd:
                    atd_path = pathlib.Path(atd)
                    pkgs = atd_path / "pkgs"
                    shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", pkgs / "cosmokit")
                    shutil.copytree(REPO_ROOT / "vendor" / "cordis", pkgs / "cordis")
                    app_dir = atd_path / "app"
                    (app_dir / "src").mkdir(parents=True, exist_ok=True)
                    (app_dir / "pac.at").write_text(
                        'name: "consumer027"\nversion: "0.1.0"\napi: "rust"\n\n'
                        'dep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\n'
                        'dep "cordis" {\n    path: "../pkgs/cordis"\n}\n',
                        encoding="utf-8",
                    )
                    (app_dir / "src" / "main.at").write_text(main_src, encoding="utf-8")
                    proof_path = atd_path / "a2r-proof.json"
                    env = dict(os.environ)
                    env["AUTO_ACE_RUST"] = "ace"
                    env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
                    ac = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app_dir, env=env)
                    if ac.returncode != 0:
                        return ac
                    proof = json.loads(proof_path.read_text(encoding="utf-8"))
                    self.assertEqual(proof.get("engine"), "a2r")
                    self.assertEqual(proof.get("legacy_dispatches"), 0)
                    rc2 = run_cmd(
                        ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app_dir / "consumer027.exe")],
                        cwd=app_dir,
                    )
                    self.assertEqual(rc2.returncode, 0, msg=f"{rc2.stdout}\n{rc2.stderr}")
                    rp = run_cmd([str(app_dir / "consumer027.exe")], cwd=app_dir)
                    self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
                    if expect_marker:
                        self.assertIn(expect_marker, rp.stdout)
                    return rp

            pos_auto = (
                "use cordis.index.Context\n"
                "use cordis.index.Service\n"
                "use cordis.index.FiberState\n"
                "use cordis.index.LoggerLevel\n"
                "use cordis.index.RegistryService\n"
                "use cordis.index.drain_microtasks\n"
                "fn main() int {\n"
                "    var ctx = Context.new()\n"
                "    var svc = Service.new(ctx, \"demo\")\n"
                "    if !Service.has_instance(Service.ctor_js(), svc.js_val.share()) { return 1 }\n"
                "    if FiberState.ACTIVE() != 2 { return 2 }\n"
                "    if LoggerLevel.INFO() != 2 { return 3 }\n"
                "    var _reg = RegistryService.from_ctx(ctx)\n"
                "    drain_microtasks()\n"
                '    print("CONSUMER_027_OK|" + svc.name)\n'
                "    return 0\n"
                "}\n"
            )
            cpos = build_auto_consumer(pos_auto, expect_marker="CONSUMER_027_OK|demo")
            self.assertEqual(cpos.returncode, 0)

            neg_auto = (
                "use cordis.index.Service\n"
                "fn main() int {\n"
                "    var _bad = Service.new(123, 456)\n"
                "    return 0\n"
                "}\n"
            )
            cneg = build_auto_consumer(neg_auto)
            self.assertNotEqual(cneg.returncode, 0)

    def test_v04_four_mandatory_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "service_skip_static_provide_fallback",
                "vendor/cordis/src/service.at",
                'resolved_name = proxy_get(ctor.share(), JsKey.str("provide"), ctor.share())',
                'resolved_name = JsVal.of_str("__broken__")',
            ),
            (
                "service_skip_callable_branch",
                "vendor/cordis/src/service.at",
                "if !inv.is_falsy() {",
                "if false && !inv.is_falsy() {",
            ),
            (
                "service_reverse_resolve_config_precedence",
                "vendor/cordis/src/service.at",
                "var next_cfgs = List<JsVal>.new()\n                next_cfgs.push(entry.share())",
                "configs.push(entry.share())\n                var next_cfgs = configs",
            ),
            (
                "service_break_has_instance_proxy_unwrap",
                "vendor/cordis/src/service.at",
                'ctor = proxy_get(proto.share(), JsKey.str("constructor"), proto.share())',
                "ctor = JsVal.of_undefined()",
            ),
        ]
        for label, rel, old, new in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh027-{label}-") as td:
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
                            "027",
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


if __name__ == "__main__":
    unittest.main()
