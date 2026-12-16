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

EXPECTED_VITEST_FULL_NAMES = [
    "volatile schemas parses references with defaults and absent values while preserving schema metadata",
    "volatile schemas copies and freezes data snapshots without freezing the input",
    "volatile schemas rejects array placements even when input omits the field",
    "volatile schemas rejects dict placements even when input omits the field",
    "volatile schemas rejects union placements even when input omits the field",
    "volatile schemas rejects tuple placements even when input omits the field",
    "volatile schemas rejects intersect placements even when input omits the field",
    "volatile schemas rejects transform placements even when input omits the field",
    "volatile schemas rejects nested placements even when input omits the field",
    "volatile schemas rejects repeat wrapping and supports an entire array or union as a value",
    "volatile schemas retains ordinary fields and secret traversal in serialized schemas",
    "volatile schemas accepts metadata-free serialized nodes and checks their nested volatile declarations",
    "volatile schemas resolves recursive lazy schemas only for the supplied data",
    "volatile comparison semantics ignores reference contents while retaining ordinary differences",
    "enumerates references through shared config containers without descending into snapshots or cycles",
    "compares sparse array slots as undefined in both directions",
    "reports unsupported volatile values as validation issues with their path",
]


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


class Plan022SchemasteryVolatileTest(unittest.TestCase):
    def test_v01_check_source_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh022-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "022", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "6edc132c49e2d0a2d845ddd00a8dae7d2d525380")
            self.assertEqual(len(check["checked_symbols"]), 6)

        with tempfile.TemporaryDirectory(prefix="dsh022-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "022", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh022-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("pub fn validate_volatile_schema(", src)
            idx_path.write_text(
                src.replace("pub fn validate_volatile_schema(", "pub fn validate_volatile_schema_removed(", 1),
                encoding="utf-8",
            )
            proc = run_verify(["check-source", "022", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("validate_volatile_schema", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh022-neg-barrel-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("use cosmokit.index.is_volatile", src)
            idx_path.write_text(src.replace("use cosmokit.index.is_volatile", "use cosmokit.volatile.is_volatile", 1), encoding="utf-8")
            proc = run_verify(["check-source", "022", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("bypassed barrel", proc.stderr)

    def test_v02_compare_parity_vitest_17_and_live_config_wire(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh022-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "022", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            cmp_data = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertIsNone(cmp_data["first_diff"])
            self.assertEqual(cmp_data["exits"]["compare"], 0)
            self.assertEqual(cmp_data["exits"]["type_probe"], 0)
            self.assertEqual(cmp_data["exits"]["vitest"], 0)
            self.assertEqual(cmp_data["vitest_pending_count"], 0)
            self.assertEqual(cmp_data["vitest_total_count"], 17)
            vitest_cases = cmp_data["vitest_cases"]
            self.assertEqual(len(vitest_cases), 17)
            self.assertTrue(all(c["status"] == "passed" for c in vitest_cases))
            self.assertEqual([c["fullName"] for c in vitest_cases], EXPECTED_VITEST_FULL_NAMES)
            # Line 67 shared handoff: verified role metadata in 022, redactSecrets completed in 023; all 16 others covered directly.
            self.assertIn("volatile schemas retains ordinary fields and secret traversal in serialized schemas", EXPECTED_VITEST_FULL_NAMES)
            self.assertEqual(cmp_data["auto_cases"], cmp_data["ts_cases"])
            self.assertEqual(len(cmp_data["auto_cases"]), 4)
            self.assertEqual(cmp_data["trace_steps_compared"], 7)
            prov = cmp_data["proof"]
            self.assertEqual(prov["engine"], "a2r")
            self.assertEqual(prov["legacy_dispatches"], 0)
            self.assertEqual(prov["a2r_dispatches"], 1)
            self.assertGreaterEqual(len(cmp_data["generated_files"]), 1)

        # Live TS RC Config.toJSON() -> Auto schema_from_json_str execution
        with tempfile.TemporaryDirectory(prefix="dsh022-wire-") as td:
            work = pathlib.Path(td)
            rc = work / "rc"
            rc.mkdir()
            sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
            import verify

            verify.extract_git_archive(DSH_REPO, PINNED_COMMIT, rc)
            pnpm_env = dict(os.environ, PNPM_HOME=str(work / "pnpm-home"))
            inst = run_cmd(
                ["pnpm", "install", "--frozen-lockfile", "--ignore-scripts", "--filter", "@deepseek-ai/cosmokit...", "--filter", "@deepseek-ai/schemastery..."],
                cwd=rc,
                env=pnpm_env,
            )
            self.assertEqual(inst.returncode, 0, msg=inst.stderr)
            tsconfig = verify.loads_jsonc((rc / "tsconfig.base.json").read_text(encoding="utf-8"))
            reg = verify._write_rc_ts_loader(work, rc, tsconfig, work / "imports.json")
            ts_emit = work / "emit-config.ts"
            ts_emit.write_text(
                """import Schema from '@deepseek-ai/schemastery'
const Config = Schema.object({
  fixed: Schema.string().default('fixed'),
  title: Schema.string().default('hello').volatile(),
  optional: Schema.string().volatile(),
  nested: Schema.object({ count: Schema.number().min(0).volatile().default(1) }).default({}),
  group: Schema.object({ list: Schema.array(Schema.string()) }).default({ list: [] }).volatile(),
})
console.log(JSON.stringify(Config.toJSON()))
""",
                encoding="utf-8",
            )
            p_emit = run_cmd(["node", f"--import={reg.as_uri()}", str(ts_emit)], cwd=work)
            self.assertEqual(p_emit.returncode, 0, msg=p_emit.stderr)
            wire_json = p_emit.stdout.strip().splitlines()[-1]

            shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", work / "pkgs" / "cosmokit")
            shutil.copytree(REPO_ROOT / "vendor" / "schemastery", work / "pkgs" / "schemastery")
            app = work / "app"
            (app / "src").mkdir(parents=True, exist_ok=True)
            (app / "pac.at").write_text(
                'name: "xwire-022"\nversion: "0.1.0"\napi: "rust"\n\ndep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\ndep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n',
                encoding="utf-8",
            )
            wire_lit = json.dumps(wire_json)
            (app / "src" / "main.at").write_text(
                f"""use cosmokit.index.JsVal
use cosmokit.index.volatile_get
use schemastery.index.js_json_stringify
use schemastery.index.schema_from_json_str

fn main() int {{
    var cfg = schema_from_json_str({wire_lit})
    var dflt = cfg.call(JsVal.of_object())
    var sim0 = cfg.simplify(dflt.share())
    var ch = JsVal.of_object()
    ch.set_str("title", JsVal.of_str("changed"))
    var ch_out = cfg.call(ch)
    var sim1 = cfg.simplify(ch_out.share())
    var t0 = volatile_get(dflt.get_str("title")).as_str()
    var o0 = volatile_get(dflt.get_str("optional"))
    var c0 = volatile_get(dflt.get_str("nested").get_str("count")).as_int()
    if t0 == "hello" && o0.tag() == JsVal.of_undefined().tag() && c0 == 1 && sim0.tag() == JsVal.of_null().tag() {{
        print("WIRE022|" + js_json_stringify(sim1))
    }}
    return 0
}}
""",
                encoding="utf-8",
            )
            build_env = dict(os.environ, AUTO_ACE_RUST="ace")
            bp = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=build_env)
            self.assertEqual(bp.returncode, 0, msg=f"{bp.stdout}\n{bp.stderr}")
            rc2 = run_cmd(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "xwire-022.exe")], cwd=app)
            self.assertEqual(rc2.returncode, 0, msg=rc2.stderr)
            rp = run_cmd([str(app / "xwire-022.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn('WIRE022|{"title":"changed"}', rp.stdout)

    def test_v03_compile_positive_and_negative_ts_and_auto(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh022-types-") as td:
            work = pathlib.Path(td)
            rc = work / "rc"
            rc.mkdir()
            sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
            import verify

            verify.extract_git_archive(DSH_REPO, PINNED_COMMIT, rc)
            pnpm_env = dict(os.environ, pnpm_config_manage_package_manager_versions="false")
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

            def run_tsc(name: str, body: str) -> subprocess.CompletedProcess[str]:
                p = work / name
                p.write_text(
                    'declare global { interface Buffer extends Uint8Array { toString(enc?: string): string } var Buffer: { from(x: any, e?: string): Buffer } }\n'
                    + body,
                    encoding="utf-8",
                )
                cfg_p = work / f"tsconfig-{name}.json"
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
                            "files": [f"./{name}"],
                        },
                        indent=2,
                    ),
                    encoding="utf-8",
                )
                return run_cmd(["node", str(tsc_js), "-p", str(cfg_p)], cwd=work)

            pos_ts = run_tsc(
                "pos.ts",
                """import Schema from '@deepseek-ai/schemastery'
import { type Volatile } from '@deepseek-ai/cosmokit'
const Config = Schema.object({
  title: Schema.string().default('hello').volatile(),
  optional: Schema.string().volatile(),
})
const p = Config({})
const t: Volatile<string> = p.title
const o: Volatile<string | undefined> = p.optional
const req: string = Schema.string().required().volatile()('ok').get()
void [t, o, req]
""",
            )
            self.assertEqual(pos_ts.returncode, 0, msg=f"{pos_ts.stdout}\n{pos_ts.stderr}")

            neg_ts_cases = [
                (
                    "neg-volatile-number.ts",
                    "import Schema from '@deepseek-ai/schemastery'\nimport { type Volatile } from '@deepseek-ai/cosmokit'\nconst p = Schema.object({ title: Schema.string().default('a').volatile() })({})\nconst bad: Volatile<number> = p.title\nvoid bad\n",
                ),
                (
                    "neg-optional-defined.ts",
                    "import Schema from '@deepseek-ai/schemastery'\nimport { type Volatile } from '@deepseek-ai/cosmokit'\nconst p = Schema.object({ opt: Schema.string().volatile() })({})\nconst bad: Volatile<string> = p.opt\nvoid bad\n",
                ),
                (
                    "neg-unrequired-get.ts",
                    "import Schema from '@deepseek-ai/schemastery'\nconst bad: string = Schema.string().required().volatile().required(false)('x').get()\nvoid bad\n",
                ),
            ]
            for name, src in neg_ts_cases:
                with self.subTest(ts_neg=name):
                    proc = run_tsc(name, src)
                    self.assertNotEqual(proc.returncode, 0, msg=f"TS neg `{name}` unexpectedly passed")

        # Auto cross-package consumer compile positive & 3 negatives
        def build_auto_consumer(main_src: str, expect_marker: str | None = None) -> subprocess.CompletedProcess[str]:
            with tempfile.TemporaryDirectory(prefix="dsh022-autoc-") as td:
                work = pathlib.Path(td)
                shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", work / "pkgs" / "cosmokit")
                shutil.copytree(REPO_ROOT / "vendor" / "schemastery", work / "pkgs" / "schemastery")
                app = work / "app"
                (app / "src").mkdir(parents=True, exist_ok=True)
                (app / "pac.at").write_text(
                    'name: "cons022"\nversion: "0.1.0"\napi: "rust"\n\ndep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\ndep "schemastery" {\n    path: "../pkgs/schemastery"\n}\n',
                    encoding="utf-8",
                )
                (app / "src" / "main.at").write_text(main_src, encoding="utf-8")
                build_env = dict(os.environ, AUTO_ACE_RUST="ace")
                bp = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=build_env)
                if bp.returncode != 0 or expect_marker is None:
                    return bp
                rc2 = run_cmd(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "cons022.exe")], cwd=app)
                self.assertEqual(rc2.returncode, 0, msg=rc2.stderr)
                rp = run_cmd([str(app / "cons022.exe")], cwd=app)
                self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
                self.assertIn(expect_marker, rp.stdout)
                return rp

        pos_auto = """use cosmokit.index.JsVal
use cosmokit.index.Volatile
use schemastery.index.MODE_DEFINED
use schemastery.index.MODE_VOLATILE_DEFINED
use schemastery.index.ModeVolatile
use schemastery.index.ModeVolatileDefined
use schemastery.index.TypedSchema
use schemastery.index.schema_string
use schemastery.index.set_volatile_mode

fn main() int {
    var s1 = schema_string().volatile().description(JsVal.of_str("Live text")).default_val(JsVal.of_str("text"))
    var m1 = set_volatile_mode(MODE_DEFINED)
    var ts1 = TypedSchema<Str, Str, ModeVolatileDefined>.wrap(s1, m1)
    var v1 Volatile<Str> = ts1.call_volatile(JsVal.of_undefined())
    var s2 = schema_string().required_default().volatile()
    var ts2 = TypedSchema<Str, Str, ModeVolatileDefined>.wrap(s2, MODE_VOLATILE_DEFINED)
    var v2 Volatile<Str> = ts2.call_volatile(JsVal.of_str("ok"))
    if v1.get().as_str() == "text" && v2.get().as_str() == "ok" {
        print("v03-022-pos:ok")
    }
    return 0
}
"""
        pos_proc = build_auto_consumer(pos_auto, expect_marker="v03-022-pos:ok")
        self.assertEqual(pos_proc.returncode, 0, msg=f"{pos_proc.stdout}\n{pos_proc.stderr}")

        neg_auto_cases = [
            (
                "wrong-plain-as-volatile",
                """use schemastery.index.MODE_PLAIN
use schemastery.index.ModePlain
use schemastery.index.ModeVolatile
use schemastery.index.TypedSchema
use schemastery.index.schema_string

fn main() int {
    var bad TypedSchema<Str, Str, ModeVolatile> = TypedSchema<Str, Str, ModePlain>.wrap(schema_string(), MODE_PLAIN)
    return bad.mode()
}
""",
            ),
            (
                "wrong-volatile-as-defined",
                """use schemastery.index.MODE_VOLATILE
use schemastery.index.ModeVolatile
use schemastery.index.ModeVolatileDefined
use schemastery.index.TypedSchema
use schemastery.index.schema_string

fn main() int {
    var bad TypedSchema<Str, Str, ModeVolatileDefined> = TypedSchema<Str, Str, ModeVolatile>.wrap(schema_string().volatile(), MODE_VOLATILE)
    return bad.mode()
}
""",
            ),
            (
                "wrong-volatile-return-inner-type",
                """use cosmokit.index.JsVal
use cosmokit.index.Volatile
use schemastery.index.MODE_VOLATILE_DEFINED
use schemastery.index.ModeVolatileDefined
use schemastery.index.TypedSchema
use schemastery.index.schema_string

fn main() int {
    var ts = TypedSchema<Str, Str, ModeVolatileDefined>.wrap(schema_string().required_default().volatile(), MODE_VOLATILE_DEFINED)
    var bad Volatile<int> = ts.call_volatile(JsVal.of_str("x"))
    return bad.get().tag()
}
""",
            ),
        ]
        for label, src in neg_auto_cases:
            with self.subTest(auto_neg=label):
                proc = build_auto_consumer(src)
                self.assertNotEqual(proc.returncode, 0, msg=f"Auto neg `{label}` unexpectedly compiled")

    def test_v04_three_mandatory_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "drop-blocked-dimension-in-seen",
                """        if !cur_blocked {
            if seen_contains_raw(seen_false.share(), cur_s.raw.share()) {
                continue
            }
            seen_false.arr_push(cur_s.raw.share())
        } else {
            if seen_contains_raw(seen_true.share(), cur_s.raw.share()) {
                continue
            }
            seen_true.arr_push(cur_s.raw.share())
        }""",
                """        if seen_contains_raw(seen_false.share(), cur_s.raw.share()) {
            continue
        }
        seen_false.arr_push(cur_s.raw.share())""",
            ),
            (
                "ignore-before-volatile-check",
                """                if !fr.options.checked_volatile {
                    var vp = JsVal.of_array()
                    if fr.options.has_path && fr.options.path_ref.tag() == JsVal.of_array().tag() {
                        vp = fr.options.path_ref.share()
                    }
                    var v_ok = true
                    var v_msg = ""
                    var vs_chk = clone_schema_handle(fr.schema)
                    try {
                        validate_volatile_schema(vs_chk, vp, false)
                    } catch m {
                        v_ok = false
                        v_msg = m
                    }
                    if !v_ok {
                        has_ret = true
                        ret_ok = false
                        ret_err = take_thrown_error(v_msg)
                        continue
                    }
                    fr.options = fr.options.with_checked_volatile(true)
                }
                if fr.schema.meta().volatile() {
                    var inner_vol = clone_schema_handle(fr.schema).extra("volatile", JsVal.of_bool(false))
                    var vd = fr.data.share()
                    var vopts = SchemaOptions { autofix: fr.options.autofix, has_path: fr.options.has_path, path_ref: fr.options.path_ref.share(), checked_volatile: true }
                    var vstrict = fr.strict
                    fr.phase = 4
                    frames.push(fr.move)
                    frames.push(ResolveFrame.make_resolve(vd, true, inner_vol, vopts, vstrict))
                    continue
                }
                if has_ignore {""",
                """                if has_ignore {
                    var ig_schema = clone_schema_handle(fr.schema)
                    var ig_data = fr.data.share()
                    fr.phase = 1
                    frames.push(fr.move)
                    var ig_ok = true
                    var ig_v = false
                    var ig_msg = ""
                    try {
                        ig_v = ignore_fn(ig_data, ig_schema)
                    } catch m {
                        ig_ok = false
                        ig_msg = m
                    }
                    has_ret = true
                    if ig_ok {
                        ret_ok = true
                        ret_ignore = ig_v
                    } else {
                        ret_ok = false
                        ret_err = take_thrown_error(ig_msg)
                    }
                    continue
                }
                if false {""",
            ),
            (
                "absent-volatile-becomes-null",
                """                    if is_nullable(fallback) {
                        has_ret = true
                        ret_ok = true
                        ret_res = ResolveResult.single(cur_data)
                        continue
                    }""",
                """                    if is_nullable(fallback) {
                        has_ret = true
                        ret_ok = true
                        ret_res = ResolveResult.single(JsVal.of_null())
                        continue
                    }""",
            ),
        ]
        for label, needle, repl in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh022-mut-{label}-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    idx_path = root / "vendor" / "schemastery" / "src" / "index.at"
                    src = idx_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src, msg=f"missing needle for `{label}`")
                    idx_path.write_text(src.replace(needle, repl, 1), encoding="utf-8")
                    proc = run_verify(["compare", "022", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"Mutation `{label}` unexpectedly passed compare 022")
                    self.assertTrue(
                        "divergence" in proc.stderr or "spec cases incomplete" in proc.stderr or "trace output was empty" in proc.stderr,
                        msg=f"Unexpected failure output for mutation `{label}`: {proc.stderr}",
                    )


if __name__ == "__main__":
    unittest.main()
