import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time
import unittest


REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
TOOLS_DSH_DIR = REPO_ROOT / "tools" / "dsh"
if str(TOOLS_DSH_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DSH_DIR))

import verify  # noqa: E402


VERIFY_PY = TOOLS_DSH_DIR / "verify.py"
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


def compile_and_run_auto(pkg: pathlib.Path, root: pathlib.Path, main_src: str, extra_modules: tuple[str, ...] = ("misc", "volatile", "array")) -> tuple[str, dict]:
    src_dir = pkg / "src"
    src_dir.mkdir(parents=True, exist_ok=True)
    (pkg / "pac.at").write_text('name: "dsh-012-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
    for mod in extra_modules:
        (src_dir / f"{mod}.at").write_bytes((root / "vendor" / "cosmokit" / "src" / f"{mod}.at").read_bytes())
    (src_dir / "main.at").write_text(main_src, encoding="utf-8")

    proof_path = pkg / "proof.json"
    env = dict(os.environ)
    env["AUTO_ACE_RUST"] = "ace"
    env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
    cg = subprocess.run([str(AUTO_BIN), "rust", "src/main.at"], cwd=str(pkg), env=env, capture_output=True, text=True)
    if cg.returncode != 0:
        raise AssertionError(f"Auto codegen failed ({cg.returncode}):\n{cg.stdout}\n{cg.stderr}")
    proof = json.loads(proof_path.read_text(encoding="utf-8"))
    if proof.get("engine") != "a2r" or int(proof.get("a2r_dispatches", 0)) < 1 or proof.get("legacy_dispatches") != 0:
        raise AssertionError(f"invalid A2R proof: {proof}")

    exe = pkg / ("probe.exe" if os.name == "nt" else "probe")
    rc = subprocess.run(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe)], cwd=str(pkg), capture_output=True, text=True)
    if rc.returncode != 0:
        raise AssertionError(f"rustc failed ({rc.returncode}):\n{rc.stdout}\n{rc.stderr}")
    run_proc = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True)
    if run_proc.returncode != 0 or "trap:" in run_proc.stdout:
        raise AssertionError(f"probe binary failed ({run_proc.returncode}):\n{run_proc.stdout}\n{run_proc.stderr}")
    return run_proc.stdout, proof


class Plan012SetSparseVerificationTest(unittest.TestCase):
    def test_v01_set_complexity_scaling_and_comparison_counts(self) -> None:
        main_src = """use misc.JsVal
use misc.JsSymbol
use misc.int_to_str
use array.deduplicate
use array.array_union
use array.svz_set_reset_stats
use array.svz_set_lookups
use array.svz_set_comparisons

fn build_distinct(n int) JsVal {
    var arr = JsVal.of_array()
    var i = 0
    while i < n {
        var kind = i % 4
        if kind == 0 {
            arr.arr_push(JsVal.of_int(i))
        } else if kind == 1 {
            arr.arr_push(JsVal.of_str("k_" + int_to_str(i)))
        } else if kind == 2 {
            var o = JsVal.of_object()
            o.set_str("i", JsVal.of_int(i))
            arr.arr_push(o)
        } else {
            arr.arr_push(JsVal.of_symbol(JsSymbol.unique("s_" + int_to_str(i))))
        }
        i = i + 1
    }
    return arr
}

fn measure_dedup(n int) void {
    var arr = build_distinct(n)
    svz_set_reset_stats()
    var out = deduplicate(arr)
    print("METRICS|dedup|" + int_to_str(n) + "|" + int_to_str(out.arr_len()) + "|" + int_to_str(svz_set_lookups()) + "|" + int_to_str(svz_set_comparisons()))
}

fn main() int {
    measure_dedup(256)
    measure_dedup(512)
    measure_dedup(1024)
    measure_dedup(2048)

    // Also measure high-duplicate sequence of 2048 items (8 distinct keys).
    var dup_arr = JsVal.of_array()
    var k = 0
    while k < 2048 {
        dup_arr.arr_push(JsVal.of_str("dup_" + int_to_str(k % 8)))
        k = k + 1
    }
    svz_set_reset_stats()
    var dup_out = deduplicate(dup_arr)
    print("METRICS|highdup|2048|" + int_to_str(dup_out.arr_len()) + "|" + int_to_str(svz_set_lookups()) + "|" + int_to_str(svz_set_comparisons()))

    // Union of 1024 + 1024 distinct items (512 overlap).
    var u1 = JsVal.of_array()
    var u2 = JsVal.of_array()
    var u = 0
    while u < 1024 {
        u1.arr_push(JsVal.of_str("u_" + int_to_str(u)))
        u2.arr_push(JsVal.of_str("u_" + int_to_str(u + 512)))
        u = u + 1
    }
    svz_set_reset_stats()
    var u_out = array_union(u1, u2)
    print("METRICS|union|2048|" + int_to_str(u_out.arr_len()) + "|" + int_to_str(svz_set_lookups()) + "|" + int_to_str(svz_set_comparisons()))
    return 0
}
"""
        with tempfile.TemporaryDirectory(prefix="dsh012-v01-") as td:
            t0 = time.monotonic()
            stdout, _proof = compile_and_run_auto(pathlib.Path(td) / "pkg", REPO_ROOT, main_src)
            wall_s = time.monotonic() - t0
            self.assertLess(wall_s, 120.0)

        rows = {}
        for ln in stdout.splitlines():
            if ln.startswith("METRICS|"):
                _, kind, n_s, out_s, look_s, cmp_s = ln.split("|")
                rows[(kind, int(n_s))] = {
                    "out_len": int(out_s),
                    "lookups": int(look_s),
                    "comparisons": int(cmp_s),
                }

        for n in (256, 512, 1024, 2048):
            r = rows[("dedup", n)]
            self.assertEqual(r["out_len"], n)
            self.assertEqual(r["lookups"], n)
            self.assertLess(r["comparisons"], 2 * n, msg=f"dedup({n}) comparisons too high: {r}")

        # Doubling size (1024 -> 2048) must NOT scale ~4x (quadratic would be 523,776 -> 2,096,128).
        c512 = max(1, rows[("dedup", 512)]["comparisons"])
        c1024 = max(1, rows[("dedup", 1024)]["comparisons"])
        c2048 = rows[("dedup", 2048)]["comparisons"]
        self.assertLess(c2048 / c1024, 2.6, msg=f"expected ~linear scaling, got c1024={c1024}, c2048={c2048}")
        self.assertLess(c1024 / c512, 2.6, msg=f"expected ~linear scaling, got c512={c512}, c1024={c1024}")

        hd = rows[("highdup", 2048)]
        self.assertEqual(hd["out_len"], 8)
        self.assertEqual(hd["lookups"], 2048)
        self.assertLess(hd["comparisons"], 4096)

        un = rows[("union", 2048)]
        self.assertEqual(un["out_len"], 1536)
        self.assertEqual(un["lookups"], 2048)
        self.assertLess(un["comparisons"], 4096)

    def test_v02_svz_keys_forced_collision_and_order_parity(self) -> None:
        ts_src = """import { contain, intersection, difference, union, deduplicate } from './array.ts'

const obj1 = { k: 1 }
const obj2 = { k: 1 }
const sGlob1 = Symbol.for('shared')
const sGlob2 = Symbol.for('shared')
const sUniq1 = Symbol('u')
const sUniq2 = Symbol('u')

const vec = [Number.NaN, Number.NaN, -0, 0, false, 1, '1', obj1, obj1, obj2, sGlob1, sGlob2, sUniq1, sUniq2]
const label = (v: unknown) => {
  if (v === obj1) return 'obj1'
  if (v === obj2) return 'obj2'
  if (v === sGlob1) return 'sym:shared'
  if (v === sUniq1) return 'sym:u1'
  if (v === sUniq2) return 'sym:u2'
  if (Number.isNaN(v)) return 'NaN'
  if (Object.is(v, -0)) return '-0'
  return `${typeof v}:${String(v)}`
}
const d1 = deduplicate(vec).map(label)
const uNeg = union([-0], [0]).map(label)
const uPos = union([0], [-0]).map(label)
const cCheck = contain([1, Number.NaN, -0], [0, Number.NaN]) && !contain([0], [false])
const iCheck = intersection([obj1, obj2, -0, 1], [obj2, 0, '1']).map(label)
const diffCheck = difference([1, '1', obj1, false], ['1', obj2]).map(label)

console.log('TRACE|' + JSON.stringify({
  case: 'svz_order_forced_collision',
  step: 1,
  op: 'svz_parity',
  d1,
  uNeg,
  uPos,
  cCheck,
  iCheck,
  diffCheck,
}))
console.log('CASE_PASS|svz_order_forced_collision')
console.log('ALL_SPEC_PASS|1')
"""
        auto_src = """use misc.JS_BOOL
use misc.JS_INT
use misc.JS_NAN
use misc.JS_NEG_ZERO
use misc.JS_STR
use misc.JS_SYMBOL
use misc.JsVal
use misc.JsSymbol
use misc.int_to_str
use array.contain
use array.intersection
use array.difference
use array.array_union
use array.deduplicate
use array.svz_set_set_hash_mask
use array.svz_set_reset_stats
use array.svz_set_comparisons

fn lbl(v JsVal, o1 JsVal, o2 JsVal, sg JsSymbol, su1 JsSymbol, su2 JsSymbol) Str {
    if v.same_ref(o1) { return "obj1" }
    if v.same_ref(o2) { return "obj2" }
    var t = v.tag()
    if t == JS_NAN { return "NaN" }
    if t == JS_NEG_ZERO { return "-0" }
    if t == JS_SYMBOL {
        var sym = v.as_sym()
        if sym.equals(sg) { return "sym:shared" }
        if sym.equals(su1) { return "sym:u1" }
        if sym.equals(su2) { return "sym:u2" }
        return sym.label()
    }
    if t == JS_BOOL {
        if v.as_bool() { return "boolean:true" }
        return "boolean:false"
    }
    if t == JS_INT { return "number:" + int_to_str(v.as_int()) }
    if t == JS_STR { return "string:" + v.as_str() }
    return v.type_label()
}

fn encode_arr(arr JsVal, o1 JsVal, o2 JsVal, sg1 JsSymbol, su1 JsSymbol, su2 JsSymbol) Str {
    var s = "["
    var k = 0
    while k < arr.arr_len() {
        if k > 0 { s = s + "," }
        s = s + "\\"" + lbl(arr.arr_get(k), o1, o2, sg1, su1, su2) + "\\""
        k = k + 1
    }
    return s + "]"
}

fn run_once() Str {
    var o1 = JsVal.of_object()
    o1.set_str("k", JsVal.of_int(1))
    var o2 = JsVal.of_object()
    o2.set_str("k", JsVal.of_int(1))
    var sg1 = JsSymbol.for_key("shared")
    var sg2 = JsSymbol.for_key("shared")
    var su1 = JsSymbol.unique("u")
    var su2 = JsSymbol.unique("u")

    var vec = JsVal.of_array()
    vec.arr_push(JsVal.of_nan())
    vec.arr_push(JsVal.of_nan())
    vec.arr_push(JsVal.of_neg_zero())
    vec.arr_push(JsVal.of_int(0))
    vec.arr_push(JsVal.of_bool(false))
    vec.arr_push(JsVal.of_int(1))
    vec.arr_push(JsVal.of_str("1"))
    vec.arr_push(o1.share())
    vec.arr_push(o1.share())
    vec.arr_push(o2.share())
    vec.arr_push(JsVal.of_symbol(sg1))
    vec.arr_push(JsVal.of_symbol(sg2))
    vec.arr_push(JsVal.of_symbol(su1))
    vec.arr_push(JsVal.of_symbol(su2))

    var d = deduplicate(vec)
    var d1_json = "["
    var i = 0
    while i < d.arr_len() {
        if i > 0 { d1_json = d1_json + "," }
        d1_json = d1_json + "\\"" + lbl(d.arr_get(i), o1, o2, sg1, su1, su2) + "\\""
        i = i + 1
    }
    d1_json = d1_json + "]"

    var nz = JsVal.of_array(); nz.arr_push(JsVal.of_neg_zero())
    var pz = JsVal.of_array(); pz.arr_push(JsVal.of_int(0))
    var u_neg = array_union(nz, pz)
    var u_pos = array_union(pz, nz)

    var il = JsVal.of_array()
    il.arr_push(o1.share()); il.arr_push(o2.share()); il.arr_push(JsVal.of_neg_zero()); il.arr_push(JsVal.of_int(1))
    var ir = JsVal.of_array()
    ir.arr_push(o2.share()); ir.arr_push(JsVal.of_int(0)); ir.arr_push(JsVal.of_str("1"))
    var inter = intersection(il, ir)

    var dl = JsVal.of_array()
    dl.arr_push(JsVal.of_int(1)); dl.arr_push(JsVal.of_str("1")); dl.arr_push(o1.share()); dl.arr_push(JsVal.of_bool(false))
    var dr = JsVal.of_array()
    dr.arr_push(JsVal.of_str("1")); dr.arr_push(o2.share())
    var diff = difference(dl, dr)

    var cl = JsVal.of_array(); cl.arr_push(JsVal.of_int(1)); cl.arr_push(JsVal.of_nan()); cl.arr_push(JsVal.of_neg_zero())
    var cr = JsVal.of_array(); cr.arr_push(JsVal.of_int(0)); cr.arr_push(JsVal.of_nan())
    var f_only = JsVal.of_array(); f_only.arr_push(JsVal.of_bool(false))
    var c_ok = contain(cl, cr) && !(contain(pz, f_only))

    var cb = "false"
    if c_ok { cb = "true" }
    return "{\\"case\\":\\"svz_order_forced_collision\\",\\"step\\":1,\\"op\\":\\"svz_parity\\",\\"d1\\":" + d1_json + ",\\"uNeg\\":" + encode_arr(u_neg, o1, o2, sg1, su1, su2) + ",\\"uPos\\":" + encode_arr(u_pos, o1, o2, sg1, su1, su2) + ",\\"cCheck\\":" + cb + ",\\"iCheck\\":" + encode_arr(inter, o1, o2, sg1, su1, su2) + ",\\"diffCheck\\":" + encode_arr(diff, o1, o2, sg1, su1, su2) + "}"
}

fn main() int {
    svz_set_set_hash_mask(-1)
    var normal = run_once()
    svz_set_set_hash_mask(0)
    svz_set_reset_stats()
    var collided = run_once()
    var cmp_cnt = svz_set_comparisons()
    svz_set_set_hash_mask(-1)
    if normal != collided || cmp_cnt == 0 {
        fail("forced collision diverged or skipped comparisons")
    }
    print("TRACE|" + collided)
    print("CASE_PASS|svz_order_forced_collision")
    print("ALL_SPEC_PASS|1")
    return 0
}
"""
        auto_src_fixed = auto_src
        with tempfile.TemporaryDirectory(prefix="dsh012-v02-") as td:
            pkg = pathlib.Path(td) / "pkg"
            src_dir = pkg / "src"
            src_dir.mkdir(parents=True, exist_ok=True)
            for mod in ("misc", "array"):
                ts_bytes = subprocess.run(
                    ["git", "-C", str(DSH_REPO), "show", f"{PINNED_COMMIT}:vendor/cosmokit/src/{mod}.ts"],
                    capture_output=True, check=True,
                ).stdout
                (src_dir / f"{mod}.ts").write_bytes(ts_bytes)
            (src_dir / "driver.ts").write_text(ts_src, encoding="utf-8")
            ts_proc = subprocess.run(
                ["node", "--experimental-transform-types", "src/driver.ts"],
                cwd=str(pkg), capture_output=True, text=True, check=True,
            )
            auto_stdout, _ = compile_and_run_auto(pkg, REPO_ROOT, auto_src_fixed)

        ts_traces, ts_cases = verify.parse_trace_output(ts_proc.stdout, 1)
        auto_traces, auto_cases = verify.parse_trace_output(auto_stdout, 1)
        self.assertEqual(ts_cases, auto_cases)
        self.assertIsNone(verify.first_trace_diff(ts_traces, auto_traces))

    def test_v03_volatile_sparse_snapshots_and_frozen_invariants(self) -> None:
        ts_src = """import { createVolatile } from './volatile.ts'

const s1 = createVolatile([, 1]).get() as unknown[]
const s2 = createVolatile([undefined, 1]).get() as unknown[]
const s3 = createVolatile([, 1, , ]).get() as unknown[]
const s4 = createVolatile(Array(3)).get() as unknown[]
const nestedOrig: any = { arr: [, { x: 1 }], obj: { k: 'a' } }
const s5 = createVolatile(nestedOrig).get() as any
nestedOrig.arr[1].x = 99
nestedOrig.obj.k = 'z'

let frozeWrite = false
try { s1[0] = 5 } catch { frozeWrite = true }
let cycleErr = false
try { const cyc: any = {}; cyc.self = cyc; createVolatile(cyc) } catch { cycleErr = true }

console.log('TRACE|' + JSON.stringify({
  case: 'volatile_sparse_all',
  step: 1,
  op: 'sparse_snapshot_matrix',
  s1_len: s1.length,
  s1_has0: 0 in s1,
  s1_has1: 1 in s1,
  s1_keys: Object.keys(s1),
  s2_len: s2.length,
  s2_has0: 0 in s2,
  s2_keys: Object.keys(s2),
  s3_len: s3.length,
  s3_keys: Object.keys(s3),
  s4_len: s4.length,
  s4_keys: Object.keys(s4),
  s5_nested_x: s5.arr[1].x,
  s5_nested_has0: 0 in s5.arr,
  s5_obj_k: s5.obj.k,
  orig_x: nestedOrig.arr[1].x,
  froze_write: frozeWrite,
  cycle_err: cycleErr,
}))
console.log('CASE_PASS|volatile_sparse_all')
console.log('ALL_SPEC_PASS|1')
"""
        auto_src = """use misc.JsVal
use misc.int_to_str
use volatile.create_volatile
use volatile.volatile_get

fn jstrs(xs List<Str>) Str {
    var out = "["
    var i = 0
    while i < xs.len() {
        if i > 0 { out = out + "," }
        out = out + "\\"" + xs.get(i).clone() + "\\""
        i = i + 1
    }
    return out + "]"
}

fn bstr(b bool) Str {
    if b { return "true" }
    return "false"
}

fn main() int {
    var a1 = JsVal.of_sparse_array(2); a1.arr_set(1, JsVal.of_int(1))
    var s1 = volatile_get(create_volatile(a1))

    var a2 = JsVal.of_array(); a2.arr_push(JsVal.of_undefined()); a2.arr_push(JsVal.of_int(1))
    var s2 = volatile_get(create_volatile(a2))

    var a3 = JsVal.of_sparse_array(3); a3.arr_set(1, JsVal.of_int(1))
    var s3 = volatile_get(create_volatile(a3))

    var a4 = JsVal.of_sparse_array(3)
    var s4 = volatile_get(create_volatile(a4))

    var inner = JsVal.of_object(); inner.set_str("x", JsVal.of_int(1))
    var sp_in = JsVal.of_sparse_array(2); sp_in.arr_set(1, inner.share())
    var obj_in = JsVal.of_object(); obj_in.set_str("k", JsVal.of_str("a"))
    var nested_orig = JsVal.of_object()
    nested_orig.set_str("arr", sp_in.share())
    nested_orig.set_str("obj", obj_in.share())
    var s5 = volatile_get(create_volatile(nested_orig))
    inner.set_str("x", JsVal.of_int(99))
    obj_in.set_str("k", JsVal.of_str("z"))

    var froze_write = false
    try { s1.arr_set(0, JsVal.of_int(5)) } catch _ { froze_write = true }
    var cycle_err = false
    var cyc = JsVal.of_object(); cyc.set_str("self", cyc.share())
    try { var _c = create_volatile(cyc) } catch _ { cycle_err = true }

    print("TRACE|{\\"case\\":\\"volatile_sparse_all\\",\\"step\\":1,\\"op\\":\\"sparse_snapshot_matrix\\",\\"s1_len\\":" + int_to_str(s1.arr_len()) + ",\\"s1_has0\\":" + bstr(s1.arr_has_slot(0)) + ",\\"s1_has1\\":" + bstr(s1.arr_has_slot(1)) + ",\\"s1_keys\\":" + jstrs(s1.own_enumerable_string_keys()) + ",\\"s2_len\\":" + int_to_str(s2.arr_len()) + ",\\"s2_has0\\":" + bstr(s2.arr_has_slot(0)) + ",\\"s2_keys\\":" + jstrs(s2.own_enumerable_string_keys()) + ",\\"s3_len\\":" + int_to_str(s3.arr_len()) + ",\\"s3_keys\\":" + jstrs(s3.own_enumerable_string_keys()) + ",\\"s4_len\\":" + int_to_str(s4.arr_len()) + ",\\"s4_keys\\":" + jstrs(s4.own_enumerable_string_keys()) + ",\\"s5_nested_x\\":" + int_to_str(s5.get_str("arr").arr_get(1).get_str("x").as_int()) + ",\\"s5_nested_has0\\":" + bstr(s5.get_str("arr").arr_has_slot(0)) + ",\\"s5_obj_k\\":\\"" + s5.get_str("obj").get_str("k").as_str() + "\\",\\"orig_x\\":" + int_to_str(inner.get_str("x").as_int()) + ",\\"froze_write\\":" + bstr(froze_write) + ",\\"cycle_err\\":" + bstr(cycle_err) + "}")
    print("CASE_PASS|volatile_sparse_all")
    print("ALL_SPEC_PASS|1")
    return 0
}
"""
        with tempfile.TemporaryDirectory(prefix="dsh012-v03-") as td:
            pkg = pathlib.Path(td) / "pkg"
            src_dir = pkg / "src"
            src_dir.mkdir(parents=True, exist_ok=True)
            for mod in ("misc", "volatile"):
                ts_bytes = subprocess.run(
                    ["git", "-C", str(DSH_REPO), "show", f"{PINNED_COMMIT}:vendor/cosmokit/src/{mod}.ts"],
                    capture_output=True, check=True,
                ).stdout
                (src_dir / f"{mod}.ts").write_bytes(ts_bytes)
            (src_dir / "driver.ts").write_text(ts_src, encoding="utf-8")
            ts_proc = subprocess.run(
                ["node", "--experimental-transform-types", "src/driver.ts"],
                cwd=str(pkg), capture_output=True, text=True, check=True,
            )
            auto_stdout, _ = compile_and_run_auto(pkg, REPO_ROOT, auto_src)

        ts_traces, ts_cases = verify.parse_trace_output(ts_proc.stdout, 1)
        auto_traces, auto_cases = verify.parse_trace_output(auto_stdout, 1)
        self.assertEqual(ts_cases, auto_cases)
        self.assertIsNone(verify.first_trace_diff(ts_traces, auto_traces))

    def test_v04_negative_controls_linear_scan_push_and_structural_obj(self) -> None:
        # 1. Restoring linear scan in SvzSet causes quadratic comparisons -> complexity guard catches it.
        with tempfile.TemporaryDirectory(prefix="dsh012-neg-quad-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            arr_path = root / "vendor" / "cosmokit" / "src" / "array.at"
            src = arr_path.read_text(encoding="utf-8")
            mutated = src.replace(
                "    fn bucket_for(raw_h int) int {\n        var bh = raw_h",
                "    fn bucket_for(raw_h int) int {\n        if true { return 0 }\n        var bh = raw_h",
            )
            self.assertNotEqual(src, mutated)
            arr_path.write_text(mutated, encoding="utf-8")
            probe_src = """use misc.JsVal
use misc.int_to_str
use array.deduplicate
use array.svz_set_reset_stats
use array.svz_set_comparisons

fn main() int {
    var arr = JsVal.of_array()
    var i = 0
    while i < 256 {
        arr.arr_push(JsVal.of_int(i))
        i = i + 1
    }
    svz_set_reset_stats()
    var _out = deduplicate(arr)
    print("CMPS=" + int_to_str(svz_set_comparisons()))
    return 0
}
"""
            out, _ = compile_and_run_auto(tmp / "pkg", root, probe_src)
            cmps = int(next(ln.split("=")[1] for ln in out.splitlines() if ln.startswith("CMPS=")))
            # Quadratic 256 * 255 / 2 = 32640, violating linear O(N) bound (< 2 * N).
            self.assertEqual(cmps, 256 * 255 // 2)
            self.assertGreaterEqual(cmps, 2 * 256)

        # 2. Restoring arr_push in volatile.at fails compare 004 sparse snapshot check.
        with tempfile.TemporaryDirectory(prefix="dsh012-neg-push-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            vol_path = root / "vendor" / "cosmokit" / "src" / "volatile.at"
            src = vol_path.read_text(encoding="utf-8")
            old_block = """    if t == JS_ARRAY {
        var n = value.arr_len()
        var out_arr = JsVal.of_sparse_array(n)
        var i = 0
        while i < n {
            if value.arr_has_slot(i) {
                out_arr.arr_set(i, snapshot_inner(value.arr_get(i), child_anc))
            }
            i = i + 1
        }
        return out_arr.freeze()
    }"""
            new_block = """    if t == JS_ARRAY {
        var out_arr = JsVal.of_array()
        var n = value.arr_len()
        var i = 0
        while i < n {
            out_arr.arr_push(snapshot_inner(value.arr_get(i), child_anc))
            i = i + 1
        }
        return out_arr.freeze()
    }"""
            self.assertIn(old_block, src)
            vol_path.write_text(src.replace(old_block, new_block), encoding="utf-8")
            proc = run_verify(["compare", "004", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("sparse_has0", proc.stderr)

        # 3. Treating distinct plain objects as equal in SvzSet fails compare 005.
        with tempfile.TemporaryDirectory(prefix="dsh012-neg-obj-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            arr_path = root / "vendor" / "cosmokit" / "src" / "array.at"
            src = arr_path.read_text(encoding="utf-8")
            mutated = src.replace(
                "if t == JS_OBJECT || t == JS_ARRAY {\n        return hash_step(28673, v.container_id())\n    }",
                "if t == JS_OBJECT || t == JS_ARRAY {\n        return 28673\n    }",
            ).replace(
                "if .entry_hashes.get(idx) == raw_h && js_same_value_zero(out.arr_get(idx), canon) {",
                "if .entry_hashes.get(idx) == raw_h && (out.arr_get(idx).tag() == JS_OBJECT || js_same_value_zero(out.arr_get(idx), canon)) {",
            )
            self.assertNotEqual(src, mutated)
            arr_path.write_text(mutated, encoding="utf-8")
            proc = run_verify(["compare", "005", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)


if __name__ == "__main__":
    unittest.main()
