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


class Plan019SchemasteryPrimitivesTest(unittest.TestCase):
    def test_v01_check_source_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh019-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "019", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "6edc132c49e2d0a2d845ddd00a8dae7d2d525380")
            self.assertEqual(len(check["checked_symbols"]), 23)

        # Negative commit override control.
        with tempfile.TemporaryDirectory(prefix="dsh019-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "019", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

        # Negative missing mapped symbol control.
        with tempfile.TemporaryDirectory(prefix="dsh019-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("pub fn schema_natural() Schema", src)
            idx_path.write_text(src.replace("pub fn schema_natural() Schema", "pub fn schema_removed() Schema", 1), encoding="utf-8")
            proc = run_verify(["check-source", "019", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("schema_natural", proc.stderr)

        # Negative barrel bypass control.
        with tempfile.TemporaryDirectory(prefix="dsh019-neg-barrel-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("use cosmokit.index.deep_equal_loose", src)
            idx_path.write_text(src.replace("use cosmokit.index.deep_equal_loose", "use cosmokit.types.deep_equal_loose", 1), encoding="utf-8")
            proc = run_verify(["check-source", "019", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("bypassed barrel", proc.stderr)

    def test_v01_to_v03_compare_parity_and_resolved_packages(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh019-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "019", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["ts_driver"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 3)
            self.assertEqual(receipt["trace_steps_compared"], 11)
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(receipt["proof"]["a2r_dispatches"], 1)
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)
            self.assertEqual(len(receipt["binary_sha256"]), 64)

            ts_imports = receipt["ts_resolved_imports"]
            resolved_pkgs = {entry.get("package"): entry.get("resolved_rel") for entry in ts_imports if entry.get("package")}
            self.assertEqual(resolved_pkgs.get("@deepseek-ai/cosmokit"), "vendor/cosmokit/src/index.ts")
            self.assertEqual(resolved_pkgs.get("@deepseek-ai/schemastery"), "vendor/schemastery/src/index.ts")

            auto_files = {(e["package"], e["path"]) for e in receipt["auto_consumed_files"]}
            self.assertIn(("cosmokit", "vendor/cosmokit/src/index.at"), auto_files)
            self.assertIn(("schemastery", "vendor/schemastery/src/index.at"), auto_files)

            auto_lines = [
                json.loads(ln[len("TRACE|") :])
                for ln in (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8").splitlines()
                if ln.startswith("TRACE|")
            ]
            by_op = {row["op"]: row for row in auto_lines}
            self.assertTrue(by_op["from_nullish_identity_literals"]["existing_same"])
            self.assertEqual(by_op["from_constructors_and_unknown"]["fake_string_type"], "is")
            self.assertEqual(by_op["from_constructors_and_unknown"]["plain_err_name"], "TypeError")
            self.assertEqual(by_op["is_ctor_name_proto_and_spoof"]["name_null_proto_msg"], "Cannot convert object to primitive value")
            self.assertTrue(by_op["is_ctor_name_proto_and_spoof"]["ctor_sub_ok"])
            self.assertEqual(by_op["number_step_decimal_neg_and_zero"]["step_03"], 0.3)
            self.assertEqual(by_op["number_step_decimal_neg_and_zero"]["step_02_msg"], "expected number multiple of 0.2 but got 0.2")
            self.assertEqual(by_op["natural_and_percent"]["pct_57"], 0.57)
            self.assertEqual(by_op["string_utf16_pattern_priority_and_flags"]["both_fail_msg"], "expect string to match regexp /^[a-z]+$/i")
            self.assertEqual(by_op["bitset_filter_tuples_and_order"]["ax_len"], 2)
            self.assertEqual(by_op["bitset_filter_tuples_and_order"]["zero_len"], 1)
            self.assertTrue(by_op["const_object_identity"]["same_as_def"])
            self.assertFalse(by_op["const_object_identity"]["same_as_input"])

    def test_v04_compile_positive_and_negative_ts_and_auto(self) -> None:
        self.assertTrue(AUTO_BIN.is_file(), f"missing auto binary: {AUTO_BIN}")
        sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
        import verify

        # Part A: TypeScript tsc negative type checks against isolated RC source.
        with tempfile.TemporaryDirectory(prefix="dsh019-tsneg-") as td:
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
                ("min-str", "import Schema from '@deepseek-ai/schemastery'\nSchema.number().min('1')\n"),
                ("pattern-num", "import Schema from '@deepseek-ai/schemastery'\nSchema.string().pattern(123)\n"),
                ("is-num", "import Schema from '@deepseek-ai/schemastery'\nSchema.is(123)\n"),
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
            with tempfile.TemporaryDirectory(prefix="dsh019-autocons-") as td:
                tmp = pathlib.Path(td)
                shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", tmp / "pkgs" / "cosmokit")
                shutil.copytree(REPO_ROOT / "vendor" / "schemastery", tmp / "pkgs" / "schemastery")
                app = tmp / "app"
                (app / "src").mkdir(parents=True, exist_ok=True)
                (app / "pac.at").write_text(
                    'name: "v04-consumer-019"\nversion: "0.1.0"\napi: "rust"\n\ndep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\ndep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n',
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
                    self.assertIn("v04-019-pos:ok", run_out.stdout)
                return res

        pos_auto = """use cosmokit.index.JsVal
use schemastery.index.ModePlain
use schemastery.index.TypedSchema
use schemastery.index.schema_bitset
use schemastery.index.schema_number
use schemastery.index.schema_percent

fn main() int {
    var sn = schema_number().min_f64(0.1d).step_f64(0.2d)
    var ts = TypedSchema<f64, f64, ModePlain>.wrap(sn, 0)
    var out = ts.call_js(JsVal.of_float(0.3d))
    var sp = schema_percent()
    var bmap = JsVal.of_object()
    bmap.set_str("r", JsVal.of_int(1))
    var sb = schema_bitset(bmap)
    if out.as_f64() == 0.3d && sp.meta().get_role().as_str() == "slider" && sb.meta().get_default().as_int() == 0 {
        print("v04-019-pos:ok")
    }
    return 0
}
"""
        pos_proc = build_auto_consumer(pos_auto)
        self.assertEqual(pos_proc.returncode, 0, msg=f"{pos_proc.stdout}\n{pos_proc.stderr}")

        neg_auto_cases = [
            (
                "wrong-min-int-arg",
                """use schemastery.index.schema_number

fn main() int {
    var s = schema_number().min_int("bad")
    return s.uid()
}
""",
            ),
            (
                "wrong-role-arg",
                """use cosmokit.index.JsVal
use schemastery.index.schema_string

fn main() int {
    var s = schema_string().role(123, JsVal.of_undefined())
    return s.uid()
}
""",
            ),
            (
                "mismatched-primitive-typed-schema",
                """use schemastery.index.ModePlain
use schemastery.index.TypedSchema
use schemastery.index.schema_boolean

fn main() int {
    var s = schema_boolean()
    var ts TypedSchema<Str, Str, ModePlain> = TypedSchema<bool, bool, ModePlain>.wrap(s, 0)
    return ts.mode()
}
""",
            ),
        ]
        for label, src in neg_auto_cases:
            with self.subTest(auto_neg=label):
                proc = build_auto_consumer(src)
                self.assertNotEqual(proc.returncode, 0, msg=f"Auto neg `{label}` unexpectedly compiled")

    def test_v04_four_mandatory_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "step-from-zero",
                "            var min_v = m.get_min()\n            if is_nullable(min_v.share()) {\n                min_v = JsVal.of_int(0)\n            }",
                "            var min_v = JsVal.of_int(0)",
            ),
            (
                "boolean-0-as-false",
                '    if kind == RESOLVER_BOOLEAN {\n        if data.tag() == JsVal.of_bool(true).tag() {\n            return ResolveResult.single(data)\n        }\n        throw_validation_error("expected boolean but got " + js_val_to_error_str(data), options)\n        return ResolveResult.single(data)\n    }',
                '    if kind == RESOLVER_BOOLEAN {\n        if data.tag() == JsVal.of_bool(true).tag() {\n            return ResolveResult.single(data)\n        }\n        if data.is_finite_number() && data.as_f64() == 0.0d {\n            return ResolveResult.single(JsVal.of_bool(false))\n        }\n        throw_validation_error("expected boolean but got " + js_val_to_error_str(data), options)\n        return ResolveResult.single(data)\n    }',
            ),
            (
                "bitset-drop-adapted",
                "        return ResolveResult.pair(val_js, keys)",
                "        return ResolveResult.single(val_js)",
            ),
            (
                "string-drop-regexp-flags",
                '            var pflg = ""\n            if pflg_v.tag() == JsVal.of_str("").tag() { pflg = pflg_v.as_str() }',
                '            var pflg = ""',
            ),
        ]
        for label, needle, repl in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh019-mut-{label}-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
                    src = idx_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src, msg=f"missing needle for `{label}`")
                    idx_path.write_text(src.replace(needle, repl, 1), encoding="utf-8")
                    proc = run_verify(["compare", "019", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"Mutation `{label}` unexpectedly passed compare 019")
                    self.assertTrue(
                        "divergence" in proc.stderr or "spec cases incomplete" in proc.stderr,
                        msg=f"Unexpected failure output for mutation `{label}`: {proc.stderr}",
                    )


if __name__ == "__main__":
    unittest.main()
