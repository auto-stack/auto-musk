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


def build_and_run_auto(
    pkg_dir: pathlib.Path,
    main_source: str,
    vendor_root: pathlib.Path | None = None,
    expect_run_nonzero: bool = False,
) -> tuple[subprocess.CompletedProcess[str], dict]:
    vroot = vendor_root or (REPO_ROOT / "vendor" / "cosmokit" / "src")
    src_dir = pkg_dir / "src"
    src_dir.mkdir(parents=True, exist_ok=True)
    (pkg_dir / "pac.at").write_text('name: "dsh016-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
    for mod in ("misc.at", "volatile.at", "array.at", "string.at", "time.at", "types.at"):
        (src_dir / mod).write_bytes((vroot / mod).read_bytes())
    (src_dir / "main.at").write_text(main_source, encoding="utf-8")

    proof_path = pkg_dir / "proof.json"
    env = dict(os.environ)
    env["AUTO_ACE_RUST"] = "ace"
    env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
    comp = subprocess.run(
        [str(AUTO_BIN), "rust", "src/main.at"],
        cwd=str(pkg_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=True,
    )
    _ = comp
    proof = json.loads(proof_path.read_text(encoding="utf-8"))
    exe_path = pkg_dir / ("probe.exe" if os.name == "nt" else "probe")
    subprocess.run(
        ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe_path)],
        cwd=str(pkg_dir),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=True,
    )
    run_proc = subprocess.run(
        [str(exe_path)],
        cwd=str(pkg_dir),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if expect_run_nonzero:
        if run_proc.returncode == 0 and "trap:" not in run_proc.stdout:
            raise AssertionError(f"Expected non-zero exit or Auto trap, got 0. stdout={run_proc.stdout}")
    else:
        if run_proc.returncode != 0 or "trap:" in run_proc.stdout:
            raise AssertionError(
                f"Auto probe failed with {run_proc.returncode}\nstdout:\n{run_proc.stdout}\nstderr:\n{run_proc.stderr}"
            )
    return run_proc, proof


SCALING_BENCH_AT = """use misc.JsVal
use misc.int_to_str
use types.clone
use types.clone_cache_comparisons
use types.clone_cache_lookups
use types.clone_cache_reset_stats
use types.clone_cache_set_hash_mask

fn build_wide_dag(n int) JsVal {
    var root = JsVal.of_object()
    var arr1 = JsVal.of_array()
    var arr2 = JsVal.of_array()
    var i = 0
    while i < n {
        var node = JsVal.of_object()
        node.set_str("idx", JsVal.of_int(i))
        node.set_str("self", node.share())
        arr1.arr_push(node.share())
        arr2.arr_push(node.share())
        i = i + 1
    }
    root.set_str("a", arr1.share())
    root.set_str("b", arr2.share())
    root.set_str("self", root.share())
    return root
}

fn build_chain_graph(n int) JsVal {
    var head = JsVal.of_object()
    head.set_str("idx", JsVal.of_int(0))
    var cur = head.share()
    var i = 1
    while i < n {
        var nxt = JsVal.of_object()
        nxt.set_str("idx", JsVal.of_int(i))
        nxt.set_str("back", cur.share())
        cur.set_str("next", nxt.share())
        cur = nxt.share()
        i = i + 1
    }
    cur.set_str("next", head.share())
    return head
}

fn run_size(kind Str, n int) void {
    var root = JsVal.of_undefined()
    if kind == "wide" {
        root = build_wide_dag(n)
    } else {
        root = build_chain_graph(n)
    }
    clone_cache_reset_stats()
    var cloned = clone(root.share())
    var lookups = clone_cache_lookups()
    var comps = clone_cache_comparisons()
    var ok = !(cloned.same_ref(root.share()))
    if kind == "wide" {
        var c_a0 = cloned.get_str("a").arr_get(0)
        var c_b0 = cloned.get_str("b").arr_get(0)
        var r_a0 = root.get_str("a").arr_get(0)
        ok = ok && cloned.get_str("self").same_ref(cloned.share()) && c_a0.same_ref(c_b0.share()) && !(c_a0.same_ref(r_a0.share())) && c_a0.get_str("self").same_ref(c_a0.share())
        c_a0.set_str("idx", JsVal.of_int(9999))
        ok = ok && c_b0.get_str("idx").as_int() == 9999 && r_a0.get_str("idx").as_int() == 0
    } else {
        var c_n1 = cloned.get_str("next")
        ok = ok && c_n1.get_str("back").same_ref(cloned.share())
    }
    var ok_str = "false"
    if ok {
        ok_str = "true"
    }
    print(kind + "|" + int_to_str(n) + "|" + int_to_str(lookups) + "|" + int_to_str(comps) + "|" + ok_str)
}

fn main() int {
    clone_cache_set_hash_mask(-1)
    run_size("wide", 256)
    run_size("wide", 512)
    run_size("wide", 1024)
    return 0
}
"""

WIDE_2048_BENCH_AT = SCALING_BENCH_AT.split("fn main() int {")[0] + """fn main() int {
    clone_cache_set_hash_mask(-1)
    run_size("wide", 2048)
    return 0
}
"""

CHAIN_BENCH_AT = SCALING_BENCH_AT.split("fn main() int {")[0] + """fn main() int {
    clone_cache_set_hash_mask(-1)
    run_size("chain", 64)
    run_size("chain", 128)
    return 0
}
"""

COLLAPSED_MASK_BENCH_AT = SCALING_BENCH_AT.split("fn main() int {")[0] + """fn main() int {
    clone_cache_set_hash_mask(0)
    run_size("wide", 256)
    return 0
}
"""

CHAIN_ONLY_512_AT = SCALING_BENCH_AT.split("fn main() int {")[0] + """fn main() int {
    clone_cache_set_hash_mask(-1)
    run_size("wide", 256)
    return 0
}
"""


class Plan016GraphFidelityTest(unittest.TestCase):
    def test_v01_clone_hash_cache_scaling_and_linear_negative_control(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh016-v01-") as td:
            tmp = pathlib.Path(td)
            proc, proof = build_and_run_auto(tmp / "bench", SCALING_BENCH_AT)
            self.assertEqual(proof.get("engine"), "a2r")
            self.assertGreaterEqual(int(proof.get("a2r_dispatches", 0)), 1)
            self.assertEqual(proof.get("legacy_dispatches"), 0)

            proc_2048, _ = build_and_run_auto(tmp / "bench_2048", WIDE_2048_BENCH_AT)
            proc_chain, _ = build_and_run_auto(tmp / "bench_chain", CHAIN_BENCH_AT)

            rows = [
                line.strip().split("|")
                for line in (proc.stdout + "\n" + proc_2048.stdout + "\n" + proc_chain.stdout).strip().splitlines()
                if "|" in line
            ]
            self.assertEqual(len(rows), 6)
            parsed = {}
            for kind, n_s, lk_s, cmp_s, ok_s in rows:
                n = int(n_s)
                lookups = int(lk_s)
                comps = int(cmp_s)
                self.assertEqual(ok_s, "true", msg=f"graph invariant failed for {kind} n={n}")
                parsed[(kind, n)] = (lookups, comps)
                avg = comps / max(lookups, 1)
                self.assertLess(avg, 2.5, msg=f"hash scaling violated for {kind} n={n}: avg={avg:.2f}")

            # Linear scaling check: 2048/256 (8x nodes) must scale near 8x (< 12x), nowhere near 64x.
            _, cmp_256 = parsed[("wide", 256)]
            _, cmp_2048 = parsed[("wide", 2048)]
            self.assertLess(cmp_2048 / max(cmp_256, 1), 12.0)
            _, c_64 = parsed[("chain", 64)]
            _, c_128 = parsed[("chain", 128)]
            self.assertLess(c_128 / max(c_64, 1), 3.0)

            # Negative control 1: hash mask 0 forces all entries into bucket 0 (linear scan).
            proc_bad, _ = build_and_run_auto(tmp / "bench_mask0", COLLAPSED_MASK_BENCH_AT)
            bad_rows = [line.strip().split("|") for line in proc_bad.stdout.strip().splitlines() if "|" in line]
            self.assertEqual(len(bad_rows), 1)
            avg_bad = int(bad_rows[0][3]) / max(int(bad_rows[0][2]), 1)
            self.assertGreater(
                avg_bad,
                50.0,
                msg=f"expected collapsed hash bucket 0 to trigger quadratic scan, got avg={avg_bad:.2f}",
            )

        # Negative control 2: restore linear scan via source mutation on isolated copy.
        with tempfile.TemporaryDirectory(prefix="dsh016-v01-mut-") as td:
            tmp = pathlib.Path(td)
            mut_src = tmp / "src_mut"
            shutil.copytree(REPO_ROOT / "vendor" / "cosmokit" / "src", mut_src)
            types_path = mut_src / "types.at"
            t_txt = types_path.read_text(encoding="utf-8")
            needle = "    if _clone_cache_hash_mask >= 0 {\n        return h % (_clone_cache_hash_mask + 1)\n    }\n    return h"
            self.assertIn(needle, t_txt)
            types_path.write_text(t_txt.replace(needle, "    return 0", 1), encoding="utf-8")
            proc_mut, _ = build_and_run_auto(tmp / "bench_mut", CHAIN_ONLY_512_AT, vendor_root=mut_src)
            row_256 = [l.split("|") for l in proc_mut.stdout.strip().splitlines() if l.startswith("wide|256|")][0]
            avg_mut = int(row_256[3]) / int(row_256[2])
            self.assertGreater(avg_mut, 50.0)

    def test_v02_real_callable_accessors_throw_and_static_id_negative_control(self) -> None:
        # 1. Throwing getter survives clone (calls == 0), then throws LangError when read on clone.
        throw_get_at = """use misc.JsKey
use misc.JsVal
use misc.accessor_call_count
use misc.define_accessor
use misc.int_to_str
use misc.register_getter_throw
use types.clone

fn main() int {
    var gid = register_getter_throw("Error: getter exploded")
    var obj = JsVal.of_object()
    var _d = define_accessor(obj.share(), JsKey.str("boom"), gid, -1, true, true)
    var c = clone(obj.share())
    print("AFTER_CLONE|" + int_to_str(accessor_call_count(gid)))
    var _v = c.get_str("boom")
    print("SHOULD_NOT_REACH")
    return 0
}
"""
        with tempfile.TemporaryDirectory(prefix="dsh016-v02-throw-") as td:
            proc, proof = build_and_run_auto(pathlib.Path(td), throw_get_at, expect_run_nonzero=True)
            self.assertEqual(proof.get("engine"), "a2r")
            self.assertIn("AFTER_CLONE|0", proc.stdout)
            self.assertNotIn("SHOULD_NOT_REACH", proc.stdout)
            self.assertIn("trap:LangError", proc.stdout)

        # 2. Getter-only accessor throws TypeError on write to cloned object.
        ro_set_at = """use misc.JsKey
use misc.JsVal
use misc.define_accessor
use misc.int_to_str
use misc.register_getter_const
use types.clone

fn main() int {
    var gid = register_getter_const(JsVal.of_int(7))
    var obj = JsVal.of_object()
    var _d = define_accessor(obj.share(), JsKey.str("ro"), gid, -1, true, true)
    var c = clone(obj.share())
    print("BEFORE_SET|" + int_to_str(c.get_str("ro").as_int()))
    c.set_str("ro", JsVal.of_int(99))
    print("SHOULD_NOT_REACH")
    return 0
}
"""
        with tempfile.TemporaryDirectory(prefix="dsh016-v02-ro-") as td:
            proc, _ = build_and_run_auto(pathlib.Path(td), ro_set_at, expect_run_nonzero=True)
            self.assertIn("BEFORE_SET|7", proc.stdout)
            self.assertNotIn("SHOULD_NOT_REACH", proc.stdout)
            self.assertIn("trap:LangError", proc.stdout)

        # 3. Negative control: disabling accessor invocation in misc.at must make compare 009 fail.
        with tempfile.TemporaryDirectory(prefix="dsh016-v02-neg-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            misc_path = root / "vendor" / "cosmokit" / "src" / "misc.at"
            src = misc_path.read_text(encoding="utf-8")
            needle = """            var is_acc bool = entry.is_accessor
            if is_acc {
                var gid int = entry.getter_id
                if gid < 0 {
                    return JsVal.of_undefined()
                }
                return invoke_accessor_getter(gid, receiver)
            }"""
            self.assertIn(needle, src)
            misc_path.write_text(src.replace(needle, "            var _skip_acc bool = entry.is_accessor", 1), encoding="utf-8")
            proc = run_verify(["compare", "009", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertTrue(
                any(tok in proc.stderr for tok in ("divergence", "failed", "incomplete")),
                msg=proc.stderr,
            )

    def test_v03_url_canonicalization_ipv6_idna_ports_paths_and_negative_control(self) -> None:
        urls = [
            "https://[0:0:0:0:0:0:0:1]/",
            "https://[::1]/",
            "https://[2001:0DB8:0000:0000:0000:0000:0000:0001]/",
            "https://[2001:db8:0:0:1:0:0:1]/",
            "https://[2001:db8:0:1:1:1:1:1]/",
            "https://[0:0:0:0:0:0:0:0]/",
            "https://[::ffff:192.0.2.128]/",
            "https://[::ffff:c000:0280]/",
            "https://bücher.example/a/../b",
            "https://xn--bcher-kva.example/b",
            "https://BÜCHER.example/",
            "https://测试.example/p",
            "https://EXAMPLE.COM:443/a/./b/../c?q=1#h",
            "http://example.com:80",
            "http://example.com:8080",
            "ws://example.com:80/s",
            "wss://example.com:443/s",
            "ftp://example.com:21/f",
            "https://example.com/a//b/",
        ]
        node_script = "for (const u of " + json.dumps(urls) + ") { console.log(new URL(u).href); }"
        with tempfile.TemporaryDirectory(prefix="dsh016-v03-url-") as td:
            tmp = pathlib.Path(td)
            ns_file = tmp / "urls.mjs"
            ns_file.write_text(node_script, encoding="utf-8")
            node_out = subprocess.run(
                ["node", str(ns_file)], capture_output=True, text=True, encoding="utf-8", check=True
            ).stdout.splitlines()
            auto_calls = "\n".join(f'    print(normalize_url_href("{u}"))' for u in urls)
            auto_src = f"""use misc.normalize_url_href

fn main() int {{
{auto_calls}
    return 0
}}
"""
            auto_proc, proof = build_and_run_auto(tmp / "url_pkg", auto_src)
            self.assertEqual(proof.get("engine"), "a2r")
            auto_lines = [ln for ln in auto_proc.stdout.splitlines() if not ln.startswith("value:")]
            self.assertEqual(auto_lines, node_out)

        # Negative control: bypassing IPv6 / IDNA canonicalization must break compare 009.
        with tempfile.TemporaryDirectory(prefix="dsh016-v03-neg-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            misc_path = root / "vendor" / "cosmokit" / "src" / "misc.at"
            src = misc_path.read_text(encoding="utf-8")
            needle = """        if host.len() >= 2 && host.char_at(0).to_codepoint() == 91 && host.char_at(host.len() - 1).to_codepoint() == 93 {
            host = normalize_ipv6_host(host.slice(1, host.len() - 1).to(Str))
        } else {
            host = normalize_domain_host(host)
        }"""
            self.assertIn(needle, src)
            misc_path.write_text(src.replace(needle, "        host = ascii_lower(host)", 1), encoding="utf-8")
            proc = run_verify(["compare", "009", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("divergence", proc.stderr)

    def test_v04_volatile_config_replays_and_graph_variants(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh016-v04-") as td:
            out_dir = pathlib.Path(td) / "out"
            cs = run_verify(["check-source", "009", "--repo", str(DSH_REPO), "--out-dir", str(out_dir / "cs")])
            self.assertEqual(cs.returncode, 0, msg=cs.stderr)
            cmp_p = run_verify(["compare", "009", "--repo", str(DSH_REPO), "--out-dir", str(out_dir / "cmp")])
            self.assertEqual(cmp_p.returncode, 0, msg=cmp_p.stderr)
            receipt = json.loads((out_dir / "cmp" / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 17)
            self.assertEqual(len(receipt["vitest_cases"]), 2)
            self.assertEqual(len(receipt["auto_cases"]), 4)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)


if __name__ == "__main__":
    unittest.main()
