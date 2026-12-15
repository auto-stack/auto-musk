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


class Plan021SchemasteryRoundtripTest(unittest.TestCase):
    def test_v01_check_source_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh021-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "021", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "6edc132c49e2d0a2d845ddd00a8dae7d2d525380")
            self.assertEqual(len(check["checked_symbols"]), 16)

        with tempfile.TemporaryDirectory(prefix="dsh021-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "021", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh021-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("pub fn schema_lazy(builder_name Str) Schema", src)
            idx_path.write_text(
                src.replace("pub fn schema_lazy(builder_name Str) Schema", "pub fn schema_lazy_removed(builder_name Str) Schema", 1),
                encoding="utf-8",
            )
            proc = run_verify(["check-source", "021", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("schema_lazy", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh021-neg-barrel-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("use cosmokit.index.deep_equal", src)
            idx_path.write_text(src.replace("use cosmokit.index.deep_equal", "use cosmokit.types.deep_equal", 1), encoding="utf-8")
            proc = run_verify(["check-source", "021", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("bypassed barrel", proc.stderr)

    def test_v01_to_v04_compare_parity_and_cross_endpoint_roundtrip(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh021-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "021", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["ts_driver"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 4)
            self.assertEqual(receipt["trace_steps_compared"], 9)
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
            self.assertEqual(by_op["shared_ref_tojson_and_two_pass_rehydrate"]["refs_count"], 6)
            self.assertTrue(by_op["shared_ref_tojson_and_two_pass_rehydrate"]["rehydrated_a_same_b"])
            self.assertTrue(by_op["shared_ref_tojson_and_two_pass_rehydrate"]["rehydrated_dict_inner_same_a"])
            self.assertTrue(by_op["shared_ref_tojson_and_two_pass_rehydrate"]["rehydrated_tuple_0_same_a"])
            self.assertTrue(by_op["callback_constructor_tojson_and_string_rebuild"]["invalid_cb_kept_str"])
            self.assertFalse(by_op["callback_constructor_tojson_and_string_rebuild"]["invalid_cb_call_ok"])
            self.assertEqual(by_op["callback_constructor_tojson_and_string_rebuild"]["valid_cb_out"], 15)
            self.assertEqual(by_op["i18n_locales_fallback_and_extract_keys"]["mode_desc"], {"": "StaticOrig", "en": "Mode EN", "zh": "Mode ZH"})
            self.assertTrue(by_op["badges_and_metadata_sharing"]["s1_same_badges_ref_s2"])
            self.assertTrue(by_op["badges_and_metadata_sharing"]["s2_same_badges_ref_s3"])
            self.assertEqual(by_op["lazy_deferred_builder_until_call_or_tojson"]["calls_before_run"], 0)
            self.assertEqual(by_op["lazy_deferred_builder_until_call_or_tojson"]["calls_after_first"], 1)
            self.assertEqual(by_op["lazy_deferred_builder_until_call_or_tojson"]["calls_after_second"], 1)
            self.assertEqual(by_op["lazy_recursive_tree_and_roundtrip"]["tree_builds"], 1)
            self.assertEqual(by_op["simplify_object_and_dict"]["dict_keep_null"], {"k1": None, "k2": "keep"})
            self.assertEqual(by_op["simplify_array_tuple_union_and_intersect"]["union_match_b"], {"kind": "b"})

        # True cross-endpoint raw JSON roundtrip: TS -> Auto -> TS AND Auto -> TS -> Auto.
        sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
        import verify

        with tempfile.TemporaryDirectory(prefix="dsh021-xwire-") as td:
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
            reg = verify._write_rc_ts_loader(work, rc, tsconfig, work / "imports.json")

            ts_emit = work / "ts-emit.ts"
            ts_emit.write_text(
                """import Schema from '@deepseek-ai/schemastery'
const shared = Schema.string().default('hi').description('SharedLeaf').deprecated()
const sKey = Schema.string().pattern(/^[a-z]+$/)
const graph = Schema.object({
  a: shared,
  b: shared,
  d: Schema.dict(shared, sKey),
  t: Schema.tuple([shared, Schema.number()]),
}).comment('rootComment').experimental()
console.log(JSON.stringify(graph.toJSON()))
""",
                encoding="utf-8",
            )
            p_emit = run_cmd(["node", f"--import={reg.as_uri()}", str(ts_emit)], cwd=work)
            self.assertEqual(p_emit.returncode, 0, msg=p_emit.stderr)
            ts_wire_json = p_emit.stdout.strip().splitlines()[-1]

            shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", work / "pkgs" / "cosmokit")
            shutil.copytree(REPO_ROOT / "vendor" / "schemastery", work / "pkgs" / "schemastery")
            app = work / "app"
            (app / "src").mkdir(parents=True, exist_ok=True)
            (app / "pac.at").write_text(
                'name: "xwire-021"\nversion: "0.1.0"\napi: "rust"\n\ndep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\ndep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n',
                encoding="utf-8",
            )
            ts_wire_lit = json.dumps(ts_wire_json)
            (app / "src" / "main.at").write_text(
                f"""use cosmokit.index.JsVal
use schemastery.index.js_json_stringify
use schemastery.index.schema_from_json_str
use schemastery.index.schema_to_json_str

fn main() int {{
    var s = schema_from_json_str({ts_wire_lit})
    var d = s.raw.get_str("dict")
    var re_a = d.get_str("a")
    var re_b = d.get_str("b")
    var re_d = d.get_str("d")
    var re_t = d.get_str("t")
    var eq1 = re_a.same_ref(re_b.share())
    var eq2 = re_d.get_str("inner").same_ref(re_a.share())
    var eq3 = re_t.get_str("list").arr_get(0).same_ref(re_a.share())
    if !eq1 || !eq2 || !eq3 {{
        print("ERR_IDENTITY")
        return 1
    }}
    var in_ok = JsVal.of_object()
    var ind = JsVal.of_object()
    ind.set_str("ok", JsVal.of_undefined())
    in_ok.set_str("d", ind)
    var intup = JsVal.of_array()
    intup.arr_push(JsVal.of_undefined())
    intup.arr_push(JsVal.of_int(7))
    in_ok.set_str("t", intup)
    var out = s.call(in_ok)
    print("AUTO_OUT|" + js_json_stringify(out))
    print("AUTO_WIRE|" + schema_to_json_str(s))
    return 0
}}
""",
                encoding="utf-8",
            )
            env = dict(os.environ)
            env["AUTO_ACE_RUST"] = "ace"
            env["AUTO_ACE_RUST_PROOF"] = str(work / "proof.json")
            p_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=env)
            self.assertEqual(p_auto.returncode, 0, msg=f"{p_auto.stdout}\n{p_auto.stderr}")
            proof = json.loads((work / "proof.json").read_text(encoding="utf-8"))
            self.assertEqual(proof["engine"], "a2r")
            self.assertEqual(proof["legacy_dispatches"], 0)
            p_rc = run_cmd(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "app.exe")], cwd=app)
            self.assertEqual(p_rc.returncode, 0, msg=p_rc.stderr)
            p_run = run_cmd([str(app / "app.exe")], cwd=app)
            self.assertEqual(p_run.returncode, 0, msg=p_run.stdout + p_run.stderr)
            out_lines = {ln.split("|", 1)[0]: ln.split("|", 1)[1] for ln in p_run.stdout.splitlines() if "|" in ln}
            self.assertEqual(json.loads(out_lines["AUTO_OUT"]), {"a": "hi", "b": "hi", "d": {"ok": "hi"}, "t": ["hi", 7]})
            auto_wire_literal = json.dumps(out_lines["AUTO_WIRE"])

            # Feed Auto's emitted JSON back into TS RC!
            ts_consume = work / "ts-consume.ts"
            ts_consume.write_text(
                f"""import assert from 'node:assert/strict'
import Schema from '@deepseek-ai/schemastery'
const s2 = new Schema(JSON.parse({auto_wire_literal}))
assert.equal(s2.dict!.a, s2.dict!.b)
assert.equal(s2.dict!.d!.inner, s2.dict!.a)
assert.equal(s2.dict!.t!.list![0], s2.dict!.a)
assert.equal(s2.meta.comment, 'rootComment')
const res = s2({{ a: 'v', b: 'w', d: {{ ok: 'yes' }}, t: ['p', 3] }})
assert.deepEqual(res, {{ a: 'v', b: 'w', d: {{ ok: 'yes' }}, t: ['p', 3] }})
assert.throws(() => s2({{ d: {{ BAD: 'x' }}, t: ['p', 7] }}))
console.log('TS_ROUNDTRIP_OK')
""",
                encoding="utf-8",
            )
            p_cons = run_cmd(["node", f"--import={reg.as_uri()}", str(ts_consume)], cwd=work)
            self.assertEqual(p_cons.returncode, 0, msg=p_cons.stderr)
            self.assertIn("TS_ROUNDTRIP_OK", p_cons.stdout)

    def test_v03_v04_compile_positive_and_negative_ts_auto_and_gap(self) -> None:
        self.assertTrue(AUTO_BIN.is_file(), f"missing auto binary: {AUTO_BIN}")
        sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
        import verify

        # Part A: TS tsc 3 negative type checks.
        with tempfile.TemporaryDirectory(prefix="dsh021-tsneg-") as td:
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
                ("disabled-str", "import Schema from '@deepseek-ai/schemastery'\nSchema.string().disabled('yes')\n"),
                ("simplify-no-arg", "import Schema from '@deepseek-ai/schemastery'\nSchema.string().simplify()\n"),
                ("lazy-non-fn", "import Schema from '@deepseek-ai/schemastery'\nSchema.lazy(123)\n"),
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

        # Part B: Auto cross-package consumer positive + negative compile tests + explicit runtime callback gap test.
        def build_auto_consumer(main_src: str, expect_marker: str | None = None) -> subprocess.CompletedProcess[str]:
            with tempfile.TemporaryDirectory(prefix="dsh021-autocons-") as td:
                tmp = pathlib.Path(td)
                shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", tmp / "pkgs" / "cosmokit")
                shutil.copytree(REPO_ROOT / "vendor" / "schemastery", tmp / "pkgs" / "schemastery")
                app = tmp / "app"
                (app / "src").mkdir(parents=True, exist_ok=True)
                (app / "pac.at").write_text(
                    'name: "v04-consumer-021"\nversion: "0.1.0"\napi: "rust"\n\ndep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\ndep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n',
                    encoding="utf-8",
                )
                (app / "src" / "main.at").write_text(main_src, encoding="utf-8")
                env = dict(os.environ)
                env["AUTO_ACE_RUST"] = "ace"
                env["AUTO_ACE_RUST_PROOF"] = str(tmp / "proof.json")
                res = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=env)
                if res.returncode == 0 and expect_marker is not None:
                    rc2 = run_cmd(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "app.exe")], cwd=app)
                    self.assertEqual(rc2.returncode, 0, msg=rc2.stderr)
                    run_out = run_cmd([str(app / "app.exe")], cwd=app)
                    self.assertEqual(run_out.returncode, 0, msg=run_out.stderr)
                    self.assertIn(expect_marker, run_out.stdout)
                return res

        pos_and_gap_auto = """use cosmokit.index.JsVal
use schemastery.index.schema_from_json_str
use schemastery.index.schema_object
use schemastery.index.schema_string
use schemastery.index.take_thrown_error

fn main() int {
    var d = JsVal.of_object()
    d.set_str("x", schema_string().default_val(JsVal.of_str("a")).raw)
    var s = schema_object(d).comment(JsVal.of_str("c")).link_url(JsVal.of_str("https://x")).deprecated()
    var wire = s.to_json_str()
    var s2 = schema_from_json_str(wire)
    var in_def = JsVal.of_object()
    in_def.set_str("x", JsVal.of_str("a"))
    var sim = s2.simplify(in_def)

    // Verify `[gaps] dynamic_js_function_eval`: calling string-callback transform without runtime tf_cb fails loudly.
    var tf_json = "{\\"uid\\":0,\\"refs\\":{\\"0\\":{\\"type\\":\\"transform\\",\\"inner\\":1,\\"callback\\":\\"(v) => v + 5\\",\\"preserve\\":false,\\"meta\\":{}},\\"1\\":{\\"type\\":\\"number\\",\\"meta\\":{}}}}"
    var s_cb = schema_from_json_str(tf_json)
    var cb_threw = false
    var cmsg = ""
    try {
        var _v = s_cb.call(JsVal.of_int(10))
    } catch m {
        cb_threw = true
        cmsg = m
    }
    var err_msg = ""
    if cb_threw {
        err_msg = take_thrown_error(cmsg).get_str("message").as_str()
    }
    if sim.tag() == JsVal.of_null().tag() && cb_threw && err_msg.contains("missing runtime handler") {
        print("v04-021-pos:ok")
    }
    return 0
}
"""
        pos_proc = build_auto_consumer(pos_and_gap_auto, expect_marker="v04-021-pos:ok")
        self.assertEqual(pos_proc.returncode, 0, msg=f"{pos_proc.stdout}\n{pos_proc.stderr}")

        neg_auto_cases = [
            (
                "wrong-disabled-arg",
                """use schemastery.index.schema_string

fn main() int {
    var s = schema_string().disabled("yes")
    return s.uid()
}
""",
            ),
            (
                "wrong-description-arg",
                """use schemastery.index.schema_string

fn main() int {
    var s = schema_string().description(123)
    return s.uid()
}
""",
            ),
            (
                "wrong-lazy-arg",
                """use schemastery.index.schema_lazy

fn main() int {
    var s = schema_lazy(123)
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
                "single-pass-ref-hydration",
                "    i = 0\n    while i < n {\n        var rk = rkeys.get(i).clone()\n        var node = refs_map.get_str(rk)",
                "    i = n\n    while i < n {\n        var rk = rkeys.get(i).clone()\n        var node = refs_map.get_str(rk)",
            ),
            (
                "duplicate-shared-nodes",
                "    if refs_map.has_own(JsKey.str(kstr.clone())) {\n        return refs_map.get_str(kstr)\n    }",
                "    if refs_map.has_own(JsKey.str(kstr.clone())) {\n        return Schema.from_options_single(refs_map.get_str(kstr)).raw\n    }",
            ),
            (
                "lazy-disable-cache",
                "                if !in_s.is_schema_instance() {",
                "                if true {",
            ),
            (
                "simplify-drop-dict-nulls",
                "                if is_dict || is_non_nullable(item.share()) {",
                "                if is_non_nullable(item.share()) {",
            ),
        ]
        for label, needle, repl in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh021-mut-{label}-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
                    src = idx_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src, msg=f"missing needle for `{label}`")
                    idx_path.write_text(src.replace(needle, repl, 1), encoding="utf-8")
                    proc = run_verify(["compare", "021", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"Mutation `{label}` unexpectedly passed compare 021")
                    self.assertTrue(
                        "divergence" in proc.stderr or "spec cases incomplete" in proc.stderr or "trace output was empty" in proc.stderr,
                        msg=f"Unexpected failure output for mutation `{label}`: {proc.stderr}",
                    )


if __name__ == "__main__":
    unittest.main()
