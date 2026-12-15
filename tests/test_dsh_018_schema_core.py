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
    if os.name == "nt" and not os.path.sep in exe and not os.path.altsep or False:
        resolved = shutil.which(exe)
        if resolved:
            cmd = [resolved, *cmd[1:]]
    elif os.name == "nt" and not pathlib.Path(exe).exists():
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


class Plan018SchemasteryCoreTest(unittest.TestCase):
    def test_v01_check_source_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh018-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "018", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "6edc132c49e2d0a2d845ddd00a8dae7d2d525380")
            self.assertEqual(len(check["checked_symbols"]), 20)
            leaf = graph["leaves"]["018"]
            self.assertEqual(leaf["runtime_imports"], ["@deepseek-ai/cosmokit", "@deepseek-ai/cosmokit"])
            self.assertEqual(leaf["type_imports"], ["@standard-schema/spec"])
            self.assertEqual(leaf["resolved_runtime_edges"], ["vendor/cosmokit/src/index.ts"])

        # Negative commit override control.
        with tempfile.TemporaryDirectory(prefix="dsh018-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "018", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

        # Negative missing mapped symbol control.
        with tempfile.TemporaryDirectory(prefix="dsh018-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("pub fn schema_any() Schema", src)
            idx_path.write_text(src.replace("pub fn schema_any() Schema", "pub fn schema_removed() Schema", 1), encoding="utf-8")
            proc = run_verify(["check-source", "018", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("schema_any", proc.stderr)

    def test_v01_to_v03_compare_parity_and_resolved_packages(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh018-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "018", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["ts_driver"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 3)
            self.assertEqual(receipt["trace_steps_compared"], 13)
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(receipt["proof"]["a2r_dispatches"], 1)
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)
            self.assertEqual(len(receipt["binary_sha256"]), 64)

            # Verify TS actually resolved @deepseek-ai/cosmokit and @deepseek-ai/schemastery to RC source files.
            ts_imports = receipt["ts_resolved_imports"]
            resolved_pkgs = {entry.get("package"): entry.get("resolved_rel") for entry in ts_imports if entry.get("package")}
            self.assertEqual(resolved_pkgs.get("@deepseek-ai/cosmokit"), "vendor/cosmokit/src/index.ts")
            self.assertEqual(resolved_pkgs.get("@deepseek-ai/schemastery"), "vendor/schemastery/src/index.ts")

            # Verify Auto actually consumed real cosmokit and schemastery packages containing distinct index.at modules.
            auto_files = {(e["package"], e["path"]) for e in receipt["auto_consumed_files"]}
            self.assertIn(("cosmokit", "vendor/cosmokit/src/index.at"), auto_files)
            self.assertIn(("schemastery", "vendor/schemastery/src/index.at"), auto_files)

            # Verify V-01..V-03 key trace invariants on raw outputs.
            auto_lines = [
                json.loads(ln[len("TRACE|") :])
                for ln in (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8").splitlines()
                if ln.startswith("TRACE|")
            ]
            by_op = {row["op"]: row for row in auto_lines}
            self.assertEqual(by_op["callable_identity_and_uids"]["uids"], [0, 1, 3])
            self.assertFalse(by_op["callable_identity_and_uids"]["uid_enumerable_a"])
            self.assertFalse(by_op["callable_identity_and_uids"]["uid_enumerable_b"])
            self.assertEqual(by_op["custom_resolver_tuple_variants"]["t70"]["adapted"], 0)
            self.assertTrue(by_op["custom_resolver_tuple_variants"]["t70"]["adapted_defined"])
            self.assertTrue(by_op["custom_resolver_tuple_variants"]["t71"]["has_adapted"])
            self.assertFalse(by_op["custom_resolver_tuple_variants"]["t71"]["adapted_defined"])
            self.assertFalse(by_op["custom_resolver_tuple_variants"]["t72"]["has_adapted"])
            self.assertEqual(by_op["standard_validate_ok_and_missing"]["vendor"], "schemastery")
            self.assertEqual(by_op["standard_validate_ok_and_missing"]["version"], 1)
            self.assertEqual(by_op["standard_validate_ok_and_missing"]["bad_msg"], "missing required value")
            self.assertEqual(by_op["validation_error_path_formatting"]["msg1"], "$.items[0] invalid element")
            self.assertTrue(by_op["validation_error_path_formatting"]["same_path_ref"])
            self.assertIn("[Symbol(Symbol(tok))][Symbol(Symbol())][2]", by_op["validation_error_path_formatting"]["msg2"])
            self.assertFalse(by_op["validation_error_is_checks"]["spoof_error"])
            self.assertTrue(by_op["validation_error_is_checks"]["cross_module_marker"])
            self.assertFalse(by_op["standard_propagates_non_validation_error"]["caught_is_ve"])
            self.assertTrue(by_op["missing_resolver_not_swallowed_by_loose"]["missing_is_ve"])

    def test_v04_compile_positive_and_negative_ts_and_auto(self) -> None:
        self.assertTrue(AUTO_BIN.is_file(), f"missing auto binary: {AUTO_BIN}")
        sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
        import verify

        # Part A: TypeScript tsc negative type checks against isolated RC source.
        with tempfile.TemporaryDirectory(prefix="dsh018-tsneg-") as td:
            work = pathlib.Path(td)
            rc = work / "rc"
            verify.extract_git_archive(DSH_REPO, PINNED_COMMIT, rc)
            pnpm_env = dict(os.environ)
            pnpm_env["pnpm_config_manage_package_manager_versions"] = "false"
            inst = run_cmd(
                ["pnpm", "install", "--frozen-lockfile", "--ignore-scripts", "--filter", "@deepseek-ai/cosmokit...", "--filter", "@deepseek-ai/schemastery..."],
                cwd=rc,
                env=pnpm_env,
            )
            self.assertEqual(inst.returncode, 0, msg=inst.stderr)
            tsconfig = verify.loads_jsonc((rc / "tsconfig.base.json").read_text(encoding="utf-8"))
            raw_paths = (tsconfig.get("compilerOptions") or {}).get("paths") or {}
            mapped_paths: dict[str, list[str]] = {}
            for a, targets in raw_paths.items():
                if isinstance(targets, list):
                    rts = []
                    for t in targets:
                        ct = str(t).removeprefix("./")
                        cd = rc / ct
                        if "*" not in a and cd.is_dir() and (cd / "index.ts").is_file():
                            rts.append(f"./rc/{ct}/index.ts")
                        else:
                            rts.append(f"./rc/{ct}")
                    mapped_paths[a] = rts
            tsc_js = rc / "node_modules" / "typescript" / "bin" / "tsc"

            neg_ts_cases = [
                ("bad-options-path", "import Schema from '@deepseek-ai/schemastery'\nSchema.any<number>()(1, { path: [{}] })\n"),
                ("bad-resolver-tuple", "import '@deepseek-ai/schemastery'\nconst r: Schemastery.Resolve = () => [7, 0, 'extra']\nvoid r\n"),
                ("bad-typed-schema", "import Schema from '@deepseek-ai/schemastery'\nconst s: Schema<string> = Schema.any<number>()\nvoid s\n"),
            ]
            for label, code in neg_ts_cases:
                with self.subTest(ts_neg=label):
                    probe = work / f"neg-{label}.ts"
                    probe.write_text(code, encoding="utf-8")
                    cfg_p = work / f"tsconfig-{label}.json"
                    cfg_p.write_text(
                        json.dumps(
                            {
                                "extends": "./rc/tsconfig.base.json",
                                "compilerOptions": {
                                    "noEmit": True,
                                    "strict": True,
                                    "composite": False,
                                    "incremental": False,
                                    "noUncheckedIndexedAccess": False,
                                    "exactOptionalPropertyTypes": False,
                                    "noImplicitOverride": False,
                                    "noUnusedLocals": False,
                                    "noUnusedParameters": False,
                                    "types": [],
                                    "paths": mapped_paths,
                                },
                                "files": [f"./neg-{label}.ts"],
                            },
                            indent=2,
                        ),
                        encoding="utf-8",
                    )
                    tp = run_cmd(["node", str(tsc_js), "-p", str(cfg_p)], cwd=work)
                    self.assertNotEqual(tp.returncode, 0, msg=f"TS neg `{label}` unexpectedly compiled:\n{tp.stdout}")

        # Part B: Auto cross-package consumer positive + negative compile tests.
        def build_auto_consumer(main_src: str) -> subprocess.CompletedProcess[str]:
            with tempfile.TemporaryDirectory(prefix="dsh018-autocons-") as td:
                tmp = pathlib.Path(td)
                shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", tmp / "pkgs" / "cosmokit")
                shutil.copytree(REPO_ROOT / "vendor" / "schemastery", tmp / "pkgs" / "schemastery")
                app = tmp / "app"
                (app / "src").mkdir(parents=True, exist_ok=True)
                (app / "pac.at").write_text(
                    'name: "v04-consumer"\nversion: "0.1.0"\napi: "rust"\n\ndep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\ndep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n',
                    encoding="utf-8",
                )
                (app / "src" / "main.at").write_text(main_src, encoding="utf-8")
                env = dict(os.environ)
                env["AUTO_ACE_RUST"] = "ace"
                env["AUTO_ACE_RUST_PROOF"] = str(tmp / "proof.json")
                res = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=env)
                if res.returncode == 0:
                    rc2 = run_cmd(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "app.exe")], cwd=app)
                    self.assertEqual(rc2.returncode, 0, msg=rc2.stderr)
                    run_out = run_cmd([str(app / "app.exe")], cwd=app)
                    self.assertEqual(run_out.returncode, 0, msg=run_out.stderr)
                    self.assertIn("v04-pos:ok", run_out.stdout)
                return res

        pos_auto = """use cosmokit.index.JsVal
use schemastery.index.ModePlain
use schemastery.index.ResolveResult
use schemastery.index.Schema
use schemastery.index.SchemaOptions
use schemastery.index.TypedSchema
use schemastery.index.schema_any
use schemastery.index.schema_extend_custom
use schemastery.index.schema_from_options
use schemastery.index.schema_resolve_with_custom
use schemastery.index.schema_resolve_with_ignore

fn main() int {
    var s = schema_any()
    var ts = TypedSchema<Str, Str, ModePlain>.wrap(s, 0)
    var out = ts.call_js(JsVal.of_str("hi"))
    var r1 = schema_resolve_with_ignore(JsVal.of_undefined(), ts.schema(), SchemaOptions.empty(), (d JsVal, sc Schema) => true)
    schema_extend_custom("pair_v04")
    var opts = JsVal.of_object()
    opts.set_str("type", JsVal.of_str("pair_v04"))
    var sc2 = schema_from_options(opts)
    var r2 = schema_resolve_with_custom(JsVal.of_int(1), sc2, SchemaOptions.empty(), false, (tn Str, d JsVal, sc Schema, o SchemaOptions, st bool) => ResolveResult.pair(JsVal.of_int(7), JsVal.of_int(0)))
    if out.as_str() == "hi" && r1.value.tag() == JsVal.of_undefined().tag() && r2.adapted.as_int() == 0 {
        print("v04-pos:ok")
    }
    return 0
}
"""
        pos_proc = build_auto_consumer(pos_auto)
        self.assertEqual(pos_proc.returncode, 0, msg=f"{pos_proc.stdout}\n{pos_proc.stderr}")

        neg_auto_cases = [
            (
                "mismatched-typed-schema",
                """use schemastery.index.ModePlain
use schemastery.index.TypedSchema
use schemastery.index.schema_any

fn main() int {
    var s = schema_any()
    var bad TypedSchema<int, int, ModePlain> = TypedSchema<Str, Str, ModePlain>.wrap(s, 0)
    return bad.mode()
}
""",
            ),
            (
                "wrong-options-arg",
                """use cosmokit.index.JsVal
use schemastery.index.schema_any
use schemastery.index.schema_resolve

fn main() int {
    var s = schema_any()
    var r = schema_resolve(JsVal.of_int(1), s, 42)
    return r.tuple_len()
}
""",
            ),
            (
                "wrong-callback-signature",
                """use cosmokit.index.JsVal
use schemastery.index.SchemaOptions
use schemastery.index.schema_any
use schemastery.index.schema_resolve_with_custom

fn main() int {
    var s = schema_any()
    var r = schema_resolve_with_custom(JsVal.of_int(1), s, SchemaOptions.empty(), false, (d JsVal) => d)
    return r.tuple_len()
}
""",
            ),
        ]
        for label, src in neg_auto_cases:
            with self.subTest(auto_neg=label):
                proc = build_auto_consumer(src)
                self.assertNotEqual(proc.returncode, 0, msg=f"Auto neg `{label}` unexpectedly compiled")

    def test_v04_three_mandatory_mutation_negative_controls(self) -> None:
        # 1. Tampering second `index.at` import source (bypassing `cosmokit.index` barrel or wrong dep).
        with tempfile.TemporaryDirectory(prefix="dsh018-neg-barrel-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("use cosmokit.index.clone", src)
            idx_path.write_text(src.replace("use cosmokit.index.clone", "use cosmokit.types.clone", 1), encoding="utf-8")
            proc = run_verify(["check-source", "018", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("bypassed barrel", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh018-neg-pacdep-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            pac_path = root / "vendor" / "schemastery" / "pac.at"
            pac_txt = pac_path.read_text(encoding="utf-8")
            self.assertIn("../cosmokit", pac_txt)
            pac_path.write_text(pac_txt.replace("../cosmokit", "../wrong_cosmokit", 1), encoding="utf-8")
            proc = run_verify(["check-source", "018", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("must declare", proc.stderr)

        # 2. Mutating ValidationError.is to check `name` instead of `kValidationError` must fail compare.
        with tempfile.TemporaryDirectory(prefix="dsh018-neg-ve-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            needle = "    var marker = error.get_prop(JsKey.sym(k_validation_error()))\n    return !marker.is_falsy()"
            self.assertIn(needle, src)
            idx_path.write_text(
                src.replace(
                    needle,
                    '    var nm = error.get_str("name")\n    return nm.tag() == JsVal.of_str("").tag() && nm.as_str() == "ValidationError"',
                    1,
                ),
                encoding="utf-8",
            )
            proc = run_verify(["compare", "018", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("divergence", proc.stderr)

        # 3. Dropping/swallowing `adapted` in ResolveResult.pair must fail compare on [7, 0].
        with tempfile.TemporaryDirectory(prefix="dsh018-neg-adapted-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            needle = "    static fn pair(v JsVal, a JsVal) ResolveResult {\n        return ResolveResult {\n            value: v.share(),\n            has_adapted: true,\n            adapted: a.share()\n        }\n    }"
            self.assertIn(needle, src)
            idx_path.write_text(
                src.replace(
                    needle,
                    "    static fn pair(v JsVal, a JsVal) ResolveResult {\n        return ResolveResult.single(v)\n    }",
                    1,
                ),
                encoding="utf-8",
            )
            proc = run_verify(["compare", "018", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("divergence", proc.stderr)


if __name__ == "__main__":
    unittest.main()
