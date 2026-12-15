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


class Plan020SchemasteryComposeTest(unittest.TestCase):
    def test_v01_check_source_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh020-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "020", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "6edc132c49e2d0a2d845ddd00a8dae7d2d525380")
            self.assertEqual(len(check["checked_symbols"]), 14)

        # Negative commit override control.
        with tempfile.TemporaryDirectory(prefix="dsh020-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "020", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

        # Negative missing mapped symbol control.
        with tempfile.TemporaryDirectory(prefix="dsh020-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("pub fn schema_intersect(items List<JsVal>) Schema", src)
            idx_path.write_text(
                src.replace("pub fn schema_intersect(items List<JsVal>) Schema", "pub fn schema_intersect_removed(items List<JsVal>) Schema", 1),
                encoding="utf-8",
            )
            proc = run_verify(["check-source", "020", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("schema_intersect", proc.stderr)

        # Negative barrel bypass control.
        with tempfile.TemporaryDirectory(prefix="dsh020-neg-barrel-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("use cosmokit.index.is_plain_object", src)
            idx_path.write_text(src.replace("use cosmokit.index.is_plain_object", "use cosmokit.misc.is_plain_object", 1), encoding="utf-8")
            proc = run_verify(["check-source", "020", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("bypassed barrel", proc.stderr)

    def test_v01_to_v04_compare_parity_and_resolved_packages(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh020-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "020", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["ts_driver"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 4)
            self.assertEqual(receipt["trace_steps_compared"], 14)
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
            self.assertEqual(by_op["array_min_skip_and_sparse_holes"]["sp_len"], 3)
            self.assertFalse(by_op["array_min_skip_and_sparse_holes"]["sp_has_0"])
            self.assertTrue(by_op["array_min_skip_and_sparse_holes"]["sp_has_1"])
            self.assertEqual(by_op["dict_strict_rename_and_conflict"]["rename_res"], {"A": 10, "B": 2})
            self.assertFalse(by_op["dict_strict_rename_and_conflict"]["rename_has_old_a"])
            self.assertEqual(by_op["tuple_strict_tail_and_writeback"]["short_in_len"], 1)
            self.assertTrue(by_op["in_place_set_push_and_formatters"]["obj_same_ref"])
            self.assertTrue(by_op["in_place_set_push_and_formatters"]["union_same_ref"])
            self.assertEqual(by_op["transform_default_two_calls_and_writeback"]["calls"], 2)
            self.assertEqual(by_op["transform_default_two_calls_and_writeback"]["input_n_after"], 5)
            self.assertEqual(by_op["transform_preserve_one_call_no_writeback"]["calls"], 1)
            self.assertEqual(by_op["transform_falsy_writeback_and_inner_adapted"]["zero_in_x"], 0)
            self.assertEqual(by_op["transform_falsy_writeback_and_inner_adapted"]["undef_in_x"], 5)
            self.assertEqual(by_op["object_keys_missing_nullable_and_strict"]["empty_keys"], ["b"])
            self.assertEqual(by_op["autofix_delete_and_nested_paths"]["nested_err_msg"], "$.nested.num expected number but got bad")
            self.assertFalse(by_op["autofix_delete_and_nested_paths"]["fix_has_num_after"])
            self.assertEqual(by_op["union_mutation_visibility_and_all_fail"]["branch_observed"], [11])
            self.assertEqual(by_op["intersect_strict_merge_conflict_and_fallback"]["from_undef"], {"a": 1, "b": "hi"})
            self.assertEqual(by_op["schema_date_factory"]["parsed_ms"], 1704164645000)
            self.assertEqual(by_op["schema_regexp_factory"]["parsed_flags"], "i")
            self.assertEqual(by_op["schema_arraybuffer_view_hex_and_base64"]["view_bytes"], [20, 30, 40])

    def test_v04_compile_positive_and_negative_ts_and_auto(self) -> None:
        self.assertTrue(AUTO_BIN.is_file(), f"missing auto binary: {AUTO_BIN}")
        sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
        import verify

        # Part A: TypeScript tsc negative type checks against isolated RC source.
        with tempfile.TemporaryDirectory(prefix="dsh020-tsneg-") as td:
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
                ("array-num", "import Schema from '@deepseek-ai/schemastery'\nSchema.array(123)\n"),
                ("set-num", "import Schema from '@deepseek-ai/schemastery'\nSchema.object({ a: Schema.string() }).set('b', 123)\n"),
                ("push-num", "import Schema from '@deepseek-ai/schemastery'\nSchema.union([Schema.string()]).push(123)\n"),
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
            with tempfile.TemporaryDirectory(prefix="dsh020-autocons-") as td:
                tmp = pathlib.Path(td)
                shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", tmp / "pkgs" / "cosmokit")
                shutil.copytree(REPO_ROOT / "vendor" / "schemastery", tmp / "pkgs" / "schemastery")
                app = tmp / "app"
                (app / "src").mkdir(parents=True, exist_ok=True)
                (app / "pac.at").write_text(
                    'name: "v04-consumer-020"\nversion: "0.1.0"\napi: "rust"\n\ndep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\ndep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n',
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
                    self.assertIn("v04-020-pos:ok", run_out.stdout)
                return res

        pos_auto = """use cosmokit.index.JsVal
use schemastery.index.SchemaOptions
use schemastery.index.schema_array_buffer
use schemastery.index.schema_call_with_transform
use schemastery.index.schema_date
use schemastery.index.schema_number
use schemastery.index.schema_object
use schemastery.index.schema_transform

fn add1(cb Str, v JsVal, o SchemaOptions) JsVal {
    return JsVal.of_int(v.as_int() + 1)
}

fn main() int {
    var d = JsVal.of_object()
    d.set_str("n", schema_transform(schema_number().raw, "inc", false).raw)
    var s = schema_object(d).set("m", schema_number().default_val(JsVal.of_int(2)))
    var inp = JsVal.of_object()
    inp.set_str("n", JsVal.of_int(4))
    var out = schema_call_with_transform(s, inp.share(), SchemaOptions.empty(), (cb Str, v JsVal, o SchemaOptions) => add1(cb, v, o))
    var dt = schema_date().call(JsVal.of_str("2024-01-02T03:04:05.000Z"))
    var ab = schema_array_buffer("hex").call(JsVal.of_str("0a14"))
    if out.get_str("n").as_int() == 5 && out.get_str("m").as_int() == 2 && inp.get_str("n").as_int() == 5 && dt.date_ms64() == 1704164645000i64 && ab.buffer_byte_length() == 2 {
        print("v04-020-pos:ok")
    }
    return 0
}
"""
        pos_proc = build_auto_consumer(pos_auto)
        self.assertEqual(pos_proc.returncode, 0, msg=f"{pos_proc.stdout}\n{pos_proc.stderr}")

        neg_auto_cases = [
            (
                "wrong-array-arg",
                """use schemastery.index.schema_array

fn main() int {
    var s = schema_array(123)
    return s.uid()
}
""",
            ),
            (
                "wrong-set-arg",
                """use cosmokit.index.JsVal
use schemastery.index.schema_object

fn main() int {
    var s = schema_object(JsVal.of_object()).set("k", "bad")
    return s.uid()
}
""",
            ),
            (
                "wrong-transform-arg",
                """use schemastery.index.schema_number
use schemastery.index.schema_transform

fn main() int {
    var s = schema_transform(schema_number().raw, "cb", 123)
    return s.uid()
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
                "transform-drop-second-callback",
                "                fr.tf_v0 = ret_cb_val.share()\n                var pres_v = fr.schema.raw.get_str(\"preserve\")\n                var pres_falsy = pres_v.is_falsy()\n                var preserve = !pres_falsy",
                "                fr.tf_v0 = ret_cb_val.share()\n                var preserve = true",
            ),
            (
                "intersect-non-strict-branches",
                "                frames.push(ResolveFrame.make_resolve(i_data, true, child_s, i_opts, true))",
                "                frames.push(ResolveFrame.make_resolve(i_data, true, child_s, i_opts, false))",
            ),
            (
                "merge-objects-overwrite",
                "        if !has_k {\n            result.set_str(k, data.get_str(k))\n        }",
                "        result.set_str(k, data.get_str(k))",
            ),
            (
                "arraybuffer-view-full-backing",
                "    if ck == TF_AB_SOURCE {\n        if Binary.is_source(arg.share()) {\n            return Binary.from_source(arg.share())\n        }",
                "    if ck == TF_AB_SOURCE {\n        if Binary.is_source(arg.share()) {\n            if arg.is_array_buffer_view() {\n                return arg.view_backing()\n            }\n            return Binary.from_source(arg.share())\n        }",
            ),
        ]
        for label, needle, repl in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh020-mut-{label}-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
                    src = idx_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src, msg=f"missing needle for `{label}`")
                    idx_path.write_text(src.replace(needle, repl, 1), encoding="utf-8")
                    proc = run_verify(["compare", "020", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"Mutation `{label}` unexpectedly passed compare 020")
                    self.assertTrue(
                        "divergence" in proc.stderr or "spec cases incomplete" in proc.stderr,
                        msg=f"Unexpected failure output for mutation `{label}`: {proc.stderr}",
                    )


if __name__ == "__main__":
    unittest.main()
