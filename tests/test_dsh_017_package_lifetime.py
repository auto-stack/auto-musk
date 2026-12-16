import ctypes
from ctypes import wintypes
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
DSH_REPO = pathlib.Path(r"D:\github\deepseek-harness")
AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"


class PROCESS_MEMORY_COUNTERS_EX(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
        ("PrivateUsage", ctypes.c_size_t),
    ]


def sample_process_memory(pid: int) -> tuple[int, int]:
    """Sample Windows (WorkingSetSize, PrivateUsage) in bytes for a live/open PID."""
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    psapi = ctypes.WinDLL("psapi", use_last_error=True)
    PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
    PROCESS_VM_READ = 0x0010
    k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    k32.OpenProcess.restype = wintypes.HANDLE
    k32.CloseHandle.argtypes = [wintypes.HANDLE]
    k32.CloseHandle.restype = wintypes.BOOL
    psapi.GetProcessMemoryInfo.argtypes = [
        wintypes.HANDLE,
        ctypes.POINTER(PROCESS_MEMORY_COUNTERS_EX),
        wintypes.DWORD,
    ]
    psapi.GetProcessMemoryInfo.restype = wintypes.BOOL

    handle = k32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, False, pid)
    if not handle:
        handle = k32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
    if not handle:
        return (0, 0)
    try:
        pmc = PROCESS_MEMORY_COUNTERS_EX()
        pmc.cb = ctypes.sizeof(pmc)
        ok = psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb)
        if not ok:
            return (0, 0)
        return (int(pmc.WorkingSetSize), int(pmc.PrivateUsage))
    finally:
        k32.CloseHandle(handle)


def run_verify(args: list[str], cwd: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY_PY), *args],
        cwd=str(cwd or REPO_ROOT),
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


def build_in_repo_layout(
    pkg_dir: pathlib.Path,
    entry_source: str,
    cosmokit_dir: pathlib.Path | None = None,
    expect_compile_fail: bool = False,
) -> tuple[pathlib.Path, dict | None, subprocess.CompletedProcess[str]]:
    """Build using `vendor/cosmokit/pac.at` repo package layout (not flattened)."""
    src_cosmokit = cosmokit_dir or (REPO_ROOT / "vendor" / "cosmokit")
    shutil.copytree(src_cosmokit, pkg_dir, dirs_exist_ok=True)
    entry_rel = "src/consumer_entry.at"
    (pkg_dir / entry_rel).write_text(entry_source, encoding="utf-8")

    proof_path = pkg_dir / "proof.json"
    env = dict(os.environ)
    env["AUTO_ACE_RUST"] = "ace"
    env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
    comp = subprocess.run(
        [str(AUTO_BIN), "rust", entry_rel],
        cwd=str(pkg_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if expect_compile_fail:
        return pkg_dir, None, comp
    if comp.returncode != 0:
        raise AssertionError(f"auto.exe rust failed ({comp.returncode}):\n{comp.stdout}\n{comp.stderr}")

    proof = json.loads(proof_path.read_text(encoding="utf-8"))
    exe_path = pkg_dir / ("consumer.exe" if os.name == "nt" else "consumer")
    rc = subprocess.run(
        ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/consumer_entry.rs", "-o", str(exe_path)],
        cwd=str(pkg_dir),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if rc.returncode != 0:
        # Fallback if A2R named generated root main.rs
        rs_main = pkg_dir / "rust" / "src" / "main.rs"
        target_rs = rs_main if rs_main.is_file() else (pkg_dir / "rust" / "src" / "consumer_entry.rs")
        subprocess.run(
            ["rustc", "--edition", "2021", "-A", "warnings", str(target_rs), "-o", str(exe_path)],
            cwd=str(pkg_dir),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=True,
        )
    return exe_path, proof, comp


CONSUMER_40_AT = """use index.Awaitable
use index.Binary
use index.DateNumber
use index.Dict
use index.ExtractResult
use index.IntersectBoth
use index.IntersectPair
use index.JsDate
use index.JsKey
use index.JsVal
use index.MaybeArray
use index.Never
use index.Promisify
use index.PropertyKey
use index.Time
use index.Volatile
use index.VolatileSnapshot
use index.array_buffer_to_base64
use index.array_buffer_to_hex
use index.array_union
use index.base64_to_array_buffer
use index.camel_case
use index.camelize
use index.capitalize
use index.clone
use index.contain
use index.create_volatile
use index.deduplicate
use index.deep_equal
use index.define_property
use index.difference
use index.filter_keys
use index.format_property
use index.hex_to_array_buffer
use index.hyphenate
use index.intersection
use index.is_non_nullable
use index.is_nullable
use index.is_plain_object
use index.is_pred
use index.is_type
use index.is_volatile
use index.make_array
use index.map_values
use index.noop
use index.omit
use index.param_case
use index.pick
use index.prop_str
use index.remove
use index.sanitize
use index.snake_case
use index.trim_slash
use index.uncapitalize
use index.update_volatile
use index.value_map
use index.volatile_entries
use index.volatile_get

fn consume_intersect(x IntersectBoth) Str {
    return x.both_tag()
}

fn check_extract(e ExtractResult<int>) int {
    is e {
        Matched(v) -> { return v }
        NoMatch(_n) -> { return -1 }
    }
}

fn main() int {
    var a1 = JsVal.of_array()
    a1.arr_push(JsVal.of_int(1))
    a1.arr_push(JsVal.of_int(2))
    var a2 = JsVal.of_array()
    a2.arr_push(JsVal.of_int(2))
    a2.arr_push(JsVal.of_int(3))
    var u = array_union(a1.share(), a2.share())
    var inter = intersection(a1.share(), a2.share())
    var diff = difference(a1.share(), a2.share())
    var ded = deduplicate(u.share())
    var has12 = contain(ded.share(), a1.share())
    var ma = make_array(JsVal.of_int(9))
    var _rm = remove(ma.share(), JsVal.of_int(9))

    var buf = base64_to_array_buffer("AQI=")
    var b64 = array_buffer_to_base64(Binary.from_source(buf.share()))
    var hx = array_buffer_to_hex(hex_to_array_buffer("0102"))
    var p_date = is_pred("Date")
    var is_d = is_type("Date", JsVal.of_date(0)) && p_date(JsVal.of_date(1))

    var obj = JsVal.of_object()
    obj.set_str("x", JsVal.of_int(5))
    var cl = clone(obj.share())
    var eq = deep_equal(obj.share(), cl.share(), true)
    var _np = noop()
    var nl_ok = is_nullable(JsVal.of_undefined()) && is_non_nullable(obj.share()) && is_plain_object(obj.share()).as_bool()
    var fk = filter_keys(obj.share(), (k Str, _v JsVal) => k == "x")
    var mv = map_values(fk.share(), (v JsVal, _k Str) => JsVal.of_int(v.as_int() + 1))
    var vm = value_map(mv.share(), (v JsVal, _k Str) => v.share())
    var pk = pick(obj.share(), false, List<JsKey>.new(), false)
    var om = omit(obj.share(), false, List<JsKey>.new())
    var _dp = define_property(om.share(), JsKey.str("_h"), JsVal.of_int(9))

    var s_ok = capitalize("a") == "A" && uncapitalize("A") == "a" && camel_case("a-b") == "aB" && camelize("a-b") == "aB" && param_case("aB") == "a-b" && snake_case("aB") == "a_b" && hyphenate("fooBar") == "foo-bar" && format_property(prop_str("a")) == ".a" && trim_slash("/x/") == "/x" && sanitize("x") == "/x"
    var ms_ok = Time.parse_time("1s") == 1000.0d
    var vr = create_volatile(JsVal.of_int(1))
    var box = JsVal.of_object()
    box.set_str("r", vr.share())
    var ves = volatile_entries(box.share())
    update_volatile(vr.share(), create_volatile(JsVal.of_int(2)))
    var v_ok = is_volatile(vr.share()) && ves.len() == 1 && volatile_get(vr.share()).as_int() == 2

    var p = Promisify<int>.resolve(7)
    var maybe = MaybeArray<int>.One(3)
    var aw = Awaitable<int>.Ready(4)
    var d = Dict<int>.new()
    var pair = IntersectPair { l: "ok", r: 1 }
    var ex = ExtractResult<int>.Matched(9)
    var typ_ok = p.await_val() == 7 && maybe.to_list().len() == 1 && aw.resolve() == 4 && consume_intersect(pair) == "ok" && check_extract(ex) == 9 && d.len() == 0

    if has12 && u.arr_len() == 3 && inter.arr_len() == 1 && diff.arr_len() == 1 && b64 == "AQI=" && hx == "0102" && is_d && eq && nl_ok && vm.get_str("x").as_int() == 6 && pk.get_str("x").as_int() == 5 && s_ok && ms_ok && v_ok && typ_ok {
        print("CONSUMER_40_OK")
        return 0
    }
    return 1
}
"""


class Plan017PackageLifetimeTest(unittest.TestCase):
    def test_v01_barrel_40_bindings_types_repo_layout_and_negative_controls(self) -> None:
        self.assertTrue((REPO_ROOT / "vendor" / "cosmokit" / "pac.at").is_file())
        with tempfile.TemporaryDirectory(prefix="dsh017-v01-") as td:
            tmp = pathlib.Path(td)
            exe, proof, _ = build_in_repo_layout(tmp / "cosmokit_pkg", CONSUMER_40_AT)
            assert proof is not None
            self.assertEqual(proof.get("engine"), "a2r")
            self.assertGreaterEqual(int(proof.get("a2r_dispatches", 0)), 1)
            self.assertEqual(proof.get("legacy_dispatches"), 0)

            run = subprocess.run([str(exe)], cwd=str(tmp / "cosmokit_pkg"), capture_output=True, text=True, check=True)
            self.assertIn("CONSUMER_40_OK", run.stdout)
            self.assertNotIn("trap:", run.stdout)

            # Negative Auto type check: Promisify<int> must reject Str argument.
            bad_type_src = """use index.Promisify
fn main() int {
    var p = Promisify<int>.resolve("wrong")
    return p.await_val()
}
"""
            _, _, bad_comp = build_in_repo_layout(tmp / "bad_type_pkg", bad_type_src, expect_compile_fail=True)
            self.assertNotEqual(bad_comp.returncode, 0)

            # Negative controls: delete alias, delete type re-export, misbind module.
            mutations = [
                ("delete-alias", "pub use string.param_case as hyphenate\n", "", True),
                ("delete-type-reexport", "pub use misc.Promisify\n", "", False),
                ("misbind-module", "pub use string.param_case as hyphenate\n", "pub use misc.param_case as hyphenate\n", True),
            ]
            for label, needle, repl, must_fail_cs in mutations:
                with self.subTest(mutation=label):
                    root = make_isolated_root(tmp / f"iso_{label}")
                    idx_file = root / "vendor" / "cosmokit" / "src" / "index.at"
                    src = idx_file.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    idx_file.write_text(src.replace(needle, repl, 1), encoding="utf-8")
                    if must_fail_cs:
                        cs_proc = run_verify(
                            ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / f"cs_{label}")]
                        )
                        self.assertNotEqual(cs_proc.returncode, 0, msg=cs_proc.stdout)
                    _, _, mut_comp = build_in_repo_layout(
                        tmp / f"cons_{label}",
                        CONSUMER_40_AT,
                        cosmokit_dir=root / "vendor" / "cosmokit",
                        expect_compile_fail=True,
                    )
                    self.assertNotEqual(mut_comp.returncode, 0)

    def test_v02_three_long_roots_accounting_and_positive_control_recovery(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh017-v02-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "010", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)
            self.assertEqual(len(receipt["auto_cases"]), 4)

            auto_lines = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8").splitlines()
            m_line = next((ln for ln in auto_lines if ln.startswith("LIFECYCLE_METRICS|")), None)
            self.assertIsNotNone(m_line, msg=f"missing LIFECYCLE_METRICS in {auto_lines}")
            assert m_line is not None
            metrics = json.loads(m_line.split("|", 1)[1])

            base_live = metrics["baseline_live"]
            self.assertEqual(metrics["live_rounds"], [base_live, base_live, base_live])
            self.assertEqual(metrics["post_cleanup_live"], base_live)
            self.assertTrue(metrics["accounting_ok"])
            self.assertTrue(metrics["flat_live"])
            self.assertTrue(metrics["slots_reused"])
            self.assertGreaterEqual(metrics["gc_runs"], 8)
            slots = metrics["slots"]
            self.assertEqual(slots[1], slots[2])
            self.assertEqual(slots[2], slots[3])
            self.assertLess(slots[-1], metrics["total_allocs"])
            self.assertEqual(metrics["total_allocs"] - metrics["total_reclaimed"], 0)
            leak = metrics["leak_live"]
            self.assertTrue(base_live < leak[0] < leak[1] < leak[2])

            trace3 = next(
                json.loads(ln.split("|", 1)[1])
                for ln in auto_lines
                if ln.startswith('TRACE|{"case":"case_3_v03_long_process_heap_lifecycle"')
            )
            self.assertNotIn("flat_live", trace3)
            self.assertNotIn("slots_reused", trace3)
            self.assertTrue(trace3["retained_ok_after_rounds"])
            self.assertTrue(trace3["retained_ok_after_leak_cleanup"])
            self.assertTrue(trace3["cross_consumer_shared_ok"])
            self.assertTrue(trace3["positive_leak_detected"])

    def test_v03_interleaved_consumers_slot_reuse_stale_handle_reachability_and_negative_controls(self) -> None:
        # 1. Interleaved Consumer A / B, slot reuse, generation check, and full reachability edges (NO js_heap_collect).
        interleaved_at = """use index.JsKey
use index.JsVal
use index.create_volatile
use index.define_accessor
use index.js_handle_is_live
use index.js_heap_live_count
use index.js_heap_safepoint
use index.js_root_scope_enter
use index.js_root_scope_exit
use index.js_root_scope_pin
use index.register_getter_const
use index.volatile_get

fn alloc_noise(n int) void {
    var i = 0
    while i < n {
        var o = JsVal.of_object()
        o.set_str("n", JsVal.of_int(i))
        var arr = JsVal.of_array()
        arr.arr_push(o.share())
        i = i + 1
    }
}

fn main() int {
    // Part A: interleaved consumer scopes + slot reuse + stale handle guard
    var scope_a = js_root_scope_enter()
    var scope_b = js_root_scope_enter()
    var shared_ab = JsVal.of_object()
    shared_ab.set_str("shared_key", JsVal.of_int(88))

    var obj_a = JsVal.of_object()
    obj_a.set_str("k", JsVal.of_str("from-a"))
    var cid_a = obj_a.container_id()
    js_root_scope_pin(scope_a, obj_a.share())
    js_root_scope_pin(scope_a, shared_ab.share())

    var obj_b = JsVal.of_object()
    obj_b.set_str("shared", shared_ab.share())
    js_root_scope_pin(scope_b, obj_b.share())

    // Close Consumer A: `obj_a` reclaimed, `shared_ab` stays alive via Consumer B.
    var _rec_a = js_root_scope_exit(scope_a)
    var a_dead_after_exit = !(js_handle_is_live(obj_a.share()))
    var shared_alive_for_b = obj_b.get_str("shared").get_str("shared_key").as_int() == 88

    // Allocate `obj_b2` which reuses reclaimed slot `cid_a` cleanly under a higher generation.
    var obj_b2 = JsVal.of_object()
    obj_b2.set_str("k", JsVal.of_str("from-b2"))
    var cid_b2 = obj_b2.container_id()
    js_root_scope_pin(scope_b, obj_b2.share())
    var slot_reused_same_cid = cid_b2 == cid_a
    var stale_not_same_ref = !(obj_a.same_ref(obj_b2.share()))
    var stale_still_dead = !(js_handle_is_live(obj_a.share()))

    // Part B: full reachability edges (proto, constant accessor target, array item, ArrayBufferView -> backing, volatile snapshot)
    var proto_obj = JsVal.of_object()
    proto_obj.set_str("pv", JsVal.of_int(301))
    var acc_target = JsVal.of_object()
    acc_target.set_str("av", JsVal.of_int(302))
    var gid_const = register_getter_const(acc_target.share())
    var arr_item = JsVal.of_object()
    arr_item.set_str("iv", JsVal.of_int(303))
    var bytes = List<int>.new()
    bytes.push(11)
    bytes.push(22)
    var backing_ab = JsVal.of_array_buffer(bytes)
    var view_ab = JsVal.of_view("Uint8Array", backing_ab.share(), 0, 2)
    var snap_obj = JsVal.of_object()
    snap_obj.set_str("sv", JsVal.of_int(304))
    var vol_ref = create_volatile(snap_obj.share())

    var root_holder = JsVal.of_object_with_proto(proto_obj.share())
    var _da = define_accessor(root_holder.share(), JsKey.str("acc"), gid_const, -1, true, true)
    var root_arr = JsVal.of_array()
    root_arr.arr_push(arr_item.share())
    root_holder.set_str("items", root_arr.share())
    root_holder.set_str("view", view_ab.share())
    root_holder.set_str("vol", vol_ref.share())
    js_root_scope_pin(scope_b, root_holder.share())

    alloc_noise(200)
    var _sp = js_heap_safepoint()

    var edges_ok = root_holder.get_str("pv").as_int() == 301 && root_holder.get_str("acc").get_str("av").as_int() == 302 && root_holder.get_str("items").arr_get(0).get_str("iv").as_int() == 303 && root_holder.get_str("view").buffer_bytes().get(1) == 22 && volatile_get(root_holder.get_str("vol")).get_str("sv").as_int() == 304
    var _rec_b = js_root_scope_exit(scope_b)

    if a_dead_after_exit && shared_alive_for_b && slot_reused_same_cid && stale_not_same_ref && stale_still_dead && edges_ok && js_heap_live_count() == 0 {
        print("V03_OK")
    } else {
        print("V03_FAIL")
    }

    // Stale handle read MUST trap rather than reading recycled `obj_b2`.
    print("BEFORE_STALE_READ")
    var _bad = obj_a.get_str("k")
    print("SHOULD_NOT_REACH")
    return 0
}
"""
        with tempfile.TemporaryDirectory(prefix="dsh017-v03-") as td:
            tmp = pathlib.Path(td)
            exe, proof, _ = build_in_repo_layout(tmp / "interleaved", interleaved_at)
            assert proof is not None
            self.assertEqual(proof.get("engine"), "a2r")
            run = subprocess.run([str(exe)], cwd=str(tmp / "interleaved"), capture_output=True, text=True)
            self.assertIn("V03_OK", run.stdout)
            self.assertIn("BEFORE_STALE_READ", run.stdout)
            self.assertNotIn("SHOULD_NOT_REACH", run.stdout)
            self.assertIn("trap:LangError", run.stdout)

            # Negative control 1: forgetting to pin a live root causes reclamation on safepoint and trap on read.
            missing_pin_at = """use index.JsVal
use index.js_handle_is_live
use index.js_heap_safepoint
use index.js_root_scope_enter
use index.js_root_scope_exit

fn main() int {
    var s = js_root_scope_enter()
    var unpinned = JsVal.of_object()
    unpinned.set_str("x", JsVal.of_int(1))
    var _r = js_heap_safepoint()
    if js_handle_is_live(unpinned.share()) {
        print("UNPINNED_STILL_LIVE")
        return 1
    }
    print("UNPINNED_RECLAIMED")
    var _v = unpinned.get_str("x")
    print("SHOULD_NOT_REACH")
    var _x = js_root_scope_exit(s)
    return 0
}
"""
            exe_mp, _, _ = build_in_repo_layout(tmp / "missing_pin", missing_pin_at)
            run_mp = subprocess.run([str(exe_mp)], cwd=str(tmp / "missing_pin"), capture_output=True, text=True)
            self.assertIn("UNPINNED_RECLAIMED", run_mp.stdout)
            self.assertNotIn("UNPINNED_STILL_LIVE", run_mp.stdout)
            self.assertNotIn("SHOULD_NOT_REACH", run_mp.stdout)
            self.assertIn("trap:LangError", run_mp.stdout)

            # negative control 2: disabling auto GC causes monotonic live & slot growth across rounds.
            no_gc_at = """use index.JsVal
use index.js_heap_live_count
use index.js_heap_safepoint
use index.js_heap_set_auto_gc
use index.js_heap_total_slots

fn build_batch() void {
    var i = 0
    while i < 100 {
        var o = JsVal.of_object()
        o.set_str("i", JsVal.of_int(i))
        i = i + 1
    }
}

fn main() int {
    js_heap_set_auto_gc(false)
    build_batch()
    var _g0 = js_heap_safepoint()
    var l0 = js_heap_live_count()
    build_batch()
    var _g1 = js_heap_safepoint()
    var l1 = js_heap_live_count()
    build_batch()
    var _g2 = js_heap_safepoint()
    var l2 = js_heap_live_count()
    var s2 = js_heap_total_slots()
    print("NOGC|" + l0.to(Str) + "|" + l1.to(Str) + "|" + l2.to(Str) + "|" + s2.to(Str))
    return 0
}
"""
            exe_ng, _, _ = build_in_repo_layout(tmp / "no_gc", no_gc_at)
            run_ng = subprocess.run([str(exe_ng)], cwd=str(tmp / "no_gc"), capture_output=True, text=True, check=True)
            ng_line = next(ln for ln in run_ng.stdout.splitlines() if ln.startswith("NOGC|"))
            _, l0_s, l1_s, l2_s, s2_s = ng_line.split("|")
            l0, l1, l2, s2 = int(l0_s), int(l1_s), int(l2_s), int(s2_s)
            self.assertTrue(0 < l0 < l1 < l2 and l2 == s2)

    def test_v04_windows_working_set_sampling_seven_counterexamples_and_vitest_ledger(self) -> None:
        long_proc_at = """use index.JsVal
use index.clone
use index.create_volatile
use index.js_heap_live_count
use index.js_heap_reusable_slots
use index.js_heap_safepoint
use index.js_heap_total_allocs
use index.js_heap_total_reclaimed
use index.js_heap_total_slots
use index.js_root_scope_enter
use index.js_root_scope_exit
use index.js_root_scope_pin

fn mk_graph(seed int) JsVal {
    var g = JsVal.of_object()
    var inner = JsVal.of_object()
    inner.set_str("k", JsVal.of_int(seed))
    g.set_str("c", clone(inner.share()))
    g.set_str("v", create_volatile(JsVal.of_int(seed)))
    g.set_str("self", g.share())
    return g
}

fn emit_phase(name Str) void {
    print("PHASE|" + name + "|" + js_heap_total_allocs().to(Str) + "|" + js_heap_total_reclaimed().to(Str) + "|" + js_heap_live_count().to(Str) + "|" + js_heap_total_slots().to(Str) + "|" + js_heap_reusable_slots().to(Str))
}

fn main() int {
    var long_scope = js_root_scope_enter()
    js_root_scope_pin(long_scope, mk_graph(1))
    js_root_scope_pin(long_scope, mk_graph(2))
    js_root_scope_pin(long_scope, mk_graph(3))

    var wi = 0
    while wi < 150 {
        var _w = mk_graph(wi)
        wi = wi + 1
    }
    var _gw = js_heap_safepoint()
    emit_phase("warmup")

    var r = 1
    while r <= 3 {
        var i = 0
        while i < 600 {
            var _t = mk_graph(r * 1000 + i)
            i = i + 1
        }
        var _gr = js_heap_safepoint()
        emit_phase("round" + r.to(Str))
        r = r + 1
    }

    var leak_scope = js_root_scope_enter()
    var li = 0
    while li < 200 {
        js_root_scope_pin(leak_scope, mk_graph(9000 + li))
        li = li + 1
    }
    var _gl = js_heap_safepoint()
    emit_phase("leak_retained")

    var _ex_l = js_root_scope_exit(leak_scope)
    emit_phase("post_release")
    var _ex_long = js_root_scope_exit(long_scope)
    return 0
}
"""
        with tempfile.TemporaryDirectory(prefix="dsh017-v04-") as td:
            tmp = pathlib.Path(td)
            exe, proof, _ = build_in_repo_layout(tmp / "long_proc", long_proc_at)
            assert proof is not None
            self.assertEqual(proof.get("engine"), "a2r")

            phases = {}
            with subprocess.Popen(
                [str(exe)],
                cwd=str(tmp / "long_proc"),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
            ) as proc:
                assert proc.stdout is not None
                for raw_line in proc.stdout:
                    ln = raw_line.strip()
                    if ln.startswith("PHASE|"):
                        _, name, allocs_s, rec_s, live_s, slots_s, free_s = ln.split("|")
                        ws, priv = sample_process_memory(proc.pid)
                        phases[name] = {
                            "allocs": int(allocs_s),
                            "reclaimed": int(rec_s),
                            "live": int(live_s),
                            "slots": int(slots_s),
                            "free": int(free_s),
                            "ws_bytes": ws,
                            "priv_bytes": priv,
                        }
                rc = proc.wait(timeout=30)
                if proc.stderr is not None:
                    _ = proc.stderr.read()
                self.assertEqual(rc, 0)

            expected_phases = ("warmup", "round1", "round2", "round3", "leak_retained", "post_release")
            for pname in expected_phases:
                self.assertIn(pname, phases)
                ph = phases[pname]
                self.assertEqual(ph["allocs"] - ph["reclaimed"], ph["live"])
                self.assertGreater(ph["ws_bytes"], 0)
                self.assertGreater(ph["priv_bytes"], 0)

            base_live = phases["warmup"]["live"]
            self.assertEqual(phases["round1"]["live"], base_live)
            self.assertEqual(phases["round2"]["live"], base_live)
            self.assertEqual(phases["round3"]["live"], base_live)
            self.assertGreater(phases["leak_retained"]["live"], base_live)
            self.assertEqual(phases["post_release"]["live"], base_live)
            self.assertLessEqual(
                phases["round3"]["ws_bytes"],
                int(phases["round1"]["ws_bytes"] * 1.5) + 4 * 1024 * 1024,
            )

        # Verify 17-test Vitest ledger & non-double-counted 7 unique Cosmokit files.
        lock = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
        types_map = tomllib.loads(
            (REPO_ROOT / "upstream" / "maps" / "vendor" / "cosmokit" / "src" / "types.toml").read_text(encoding="utf-8")
        )
        va = types_map["vitest_attribution"]
        self.assertEqual(va["total_tests"], 17)
        covered = sum(len(v) for k, v in va.items() if k.startswith("plan_") and k.endswith("_tests"))
        self.assertEqual(covered + va["remaining_upstream_tests"], 17)
        unique_cosmo = {
            leaf["source"]
            for leaf in lock["leaves"].values()
            if leaf["source"].startswith("vendor/cosmokit/src/")
        }
        self.assertEqual(len(unique_cosmo), 7)


if __name__ == "__main__":
    unittest.main()
