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
    shutil.copytree(REPO_ROOT / "packages", root / "packages")
    shutil.copytree(REPO_ROOT / "vendor", root / "vendor")
    shutil.copytree(REPO_ROOT / "tools", root / "tools")
    return root


class Plan011VerifyContractTest(unittest.TestCase):
    def test_v01_parse_trace_output_rejects_malformed_and_missing_steps(self) -> None:
        # 1. Original bypass: empty TRACE object, duplicated CASE_PASS|a, ALL_SPEC_PASS|2.
        fake_stdout = "\n".join([
            "TRACE|{}",
            "CASE_PASS|a",
            "CASE_PASS|a",
            "ALL_SPEC_PASS|2",
        ])
        with self.assertRaises(verify.VerifyError):
            verify.parse_trace_output(fake_stdout, 2)

        # 2. Both sides missing the same frozen step -> rejected via expected_case_steps.
        frozen_steps = [("case_1", (1, 2)), ("case_2", (1,))]
        both_missing_step2 = "\n".join([
            'TRACE|{"case":"case_1","step":1,"op":"ok"}',
            "CASE_PASS|case_1",
            'TRACE|{"case":"case_2","step":1,"op":"ok"}',
            "CASE_PASS|case_2",
            "ALL_SPEC_PASS|2",
        ])
        with self.assertRaises(verify.VerifyError):
            verify.parse_trace_output(
                both_missing_step2,
                2,
                expected_case_names=["case_1", "case_2"],
                expected_case_steps=frozen_steps,
            )

        # 3. Wrong case name, duplicate step, out-of-order step, extra ALL_SPEC_PASS, empty trace,
        #    unmatched trace case, missing payload fields, duplicate JSON keys, NaN.
        bad_payloads = [
            ("wrong_case", "\n".join([
                'TRACE|{"case":"wrong","step":1,"op":"ok"}',
                "CASE_PASS|wrong",
                'TRACE|{"case":"case_2","step":1,"op":"ok"}',
                "CASE_PASS|case_2",
                "ALL_SPEC_PASS|2",
            ]), dict(expected_cases=2, expected_case_names=["case_1", "case_2"], expected_case_steps=[("case_1", (1,)), ("case_2", (1,))])),
            ("duplicate_step", "\n".join([
                'TRACE|{"case":"case_1","step":1,"op":"ok"}',
                'TRACE|{"case":"case_1","step":1,"op":"ok"}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
            ("out_of_order_step", "\n".join([
                'TRACE|{"case":"case_1","step":2,"op":"ok"}',
                'TRACE|{"case":"case_1","step":1,"op":"ok"}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
            ("extra_all_spec_pass", "\n".join([
                'TRACE|{"case":"case_1","step":1,"op":"ok"}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
            ("empty_trace", "CASE_PASS|case_1\nALL_SPEC_PASS|1\n", dict(expected_cases=1)),
            ("unmatched_trace_case", "\n".join([
                'TRACE|{"case":"aux","step":1,"op":"ok"}',
                'TRACE|{"case":"case_1","step":1,"op":"ok"}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
            ("no_payload_beyond_case_step", "\n".join([
                'TRACE|{"case":"case_1","step":1}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
            ("duplicate_json_key", "\n".join([
                'TRACE|{"case":"case_1","step":1,"op":"a","op":"b"}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
            ("duplicate_special_key", "\n".join([
                'TRACE|{"case":"case_1","step":1,"op":"a","__proto__":1,"__proto__":2}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
            ("nonstandard_nan", "\n".join([
                'TRACE|{"case":"case_1","step":1,"op":"a","v":NaN}',
                "CASE_PASS|case_1",
                "ALL_SPEC_PASS|1",
            ]), dict(expected_cases=1)),
        ]
        for label, stdout, kwargs in bad_payloads:
            with self.subTest(bad=label):
                with self.assertRaises(verify.VerifyError, msg=f"{label} should have failed"):
                    verify.parse_trace_output(stdout, **kwargs)

        # 4. Valid multi-step output with value:0 and LIFECYCLE_METRICS passes.
        good_stdout = "\n".join([
            'TRACE|{"case":"case_1","step":1,"op":"init","n":1}',
            'TRACE|{"case":"case_1","step":2,"op":"step2","ok":true}',
            'LIFECYCLE_METRICS|{"baseline_live":7,"slots":[10,20,20,20]}',
            "CASE_PASS|case_1",
            "ALL_SPEC_PASS|1",
            "value:0",
        ])
        traces, cases = verify.parse_trace_output(
            good_stdout,
            1,
            expected_case_names=["case_1"],
            expected_case_steps=[("case_1", (1, 2))],
            required_payload_keys=["op"],
        )
        self.assertEqual(len(traces), 2)
        self.assertEqual(cases, ["case_1"])

    def test_v02_first_trace_diff_strict_json_types_and_paths(self) -> None:
        base_ts = {"case": "c1", "step": 1, "op": "cmp", "nested": {"v": True}}
        base_at = {"case": "c1", "step": 1, "op": "cmp", "nested": {"v": 1}}
        diff = verify.first_trace_diff([base_ts], [base_at])
        self.assertIsNotNone(diff)
        assert diff is not None
        self.assertEqual(diff["path"], "$.nested.v")
        self.assertEqual(diff["ts_type"], "boolean")
        self.assertEqual(diff["auto_type"], "number")
        self.assertIs(diff["ts_value"], True)
        self.assertEqual(diff["auto_value"], 1)

        diff_false = verify.first_trace_diff(
            [{"case": "c1", "step": 1, "op": "cmp", "nested": {"v": False}}],
            [{"case": "c1", "step": 1, "op": "cmp", "nested": {"v": 0}}],
        )
        assert diff_false is not None
        self.assertEqual(diff_false["path"], "$.nested.v")
        self.assertEqual(diff_false["ts_type"], "boolean")
        self.assertEqual(diff_false["auto_type"], "number")

        diff_null_missing = verify.first_trace_diff(
            [{"case": "c1", "step": 1, "op": "cmp", "nested": {"k": None}}],
            [{"case": "c1", "step": 1, "op": "cmp", "nested": {}}],
        )
        assert diff_null_missing is not None
        self.assertEqual(diff_null_missing["path"], "$.nested.k")
        self.assertEqual(diff_null_missing["reason"], "missing key in auto")
        self.assertEqual(diff_null_missing["ts_type"], "null")
        self.assertEqual(diff_null_missing["auto_type"], "missing")

        diff_obj_str = verify.first_trace_diff(
            [{"case": "c1", "step": 1, "op": "cmp", "items": [{"a": 1}]}],
            [{"case": "c1", "step": 1, "op": "cmp", "items": ["obj"]}],
        )
        assert diff_obj_str is not None
        self.assertEqual(diff_obj_str["path"], "$.items[0]")
        self.assertEqual(diff_obj_str["ts_type"], "object")
        self.assertEqual(diff_obj_str["auto_type"], "string")

        # Valid JSON numbers 1 and 1.0 are identical JS Numbers.
        self.assertIsNone(
            verify.first_trace_diff(
                [{"case": "c1", "step": 1, "op": "num", "x": 1, "arr": [2.0]}],
                [{"case": "c1", "step": 1, "op": "num", "x": 1.0, "arr": [2]}],
            )
        )

    def test_v03_barrel_second_entry_tampering_and_workspace_deps(self) -> None:
        # Part A: tamper ONLY the second `types` entry in index.toml (after a valid first `types` entry).
        with tempfile.TemporaryDirectory(prefix="dsh011-second-types-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_toml_path = root / "upstream" / "maps" / "vendor" / "cosmokit" / "src" / "index.toml"
            orig_toml = idx_toml_path.read_text(encoding="utf-8")

            clone_block = (
                '[[symbols]]\nupstream = "clone"\ntarget = "clone"\nkind = "reexport"\n'
                'source_module = "types"\nsource_plan = "009"\n'
                'source_blob = "0aab4420c16776750ae4c5891ec3d6c3a1a8231b"'
            )
            self.assertIn(clone_block, orig_toml)

            # 1. Wrong source_plan (008 instead of 009) on second `types` entry: must fail!
            idx_toml_path.write_text(
                orig_toml.replace(clone_block, clone_block.replace('source_plan = "009"', 'source_plan = "008"')),
                encoding="utf-8",
            )
            p_plan = run_verify(
                ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "o1")]
            )
            self.assertNotEqual(p_plan.returncode, 0)
            self.assertIn("clone", p_plan.stderr)

            # 2. Wrong source_blob on second `types` entry: must fail!
            idx_toml_path.write_text(
                orig_toml.replace(
                    clone_block,
                    clone_block.replace(
                        'source_blob = "0aab4420c16776750ae4c5891ec3d6c3a1a8231b"',
                        'source_blob = "deadbeef00000000000000000000000000000000"',
                    ),
                ),
                encoding="utf-8",
            )
            p_blob = run_verify(
                ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "o2")]
            )
            self.assertNotEqual(p_blob.returncode, 0)
            self.assertIn("mismatch", p_blob.stderr)

            # 3. Wrong target binding on second `types` entry: must fail!
            idx_toml_path.write_text(
                orig_toml.replace(clone_block, clone_block.replace('target = "clone"', 'target = "deep_equal"')),
                encoding="utf-8",
            )
            p_tgt = run_verify(
                ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "o3")]
            )
            self.assertNotEqual(p_tgt.returncode, 0)

        # Part B: virtual downstream package in isolated temp root (real repo dsh.lock stays clean).
        with tempfile.TemporaryDirectory(prefix="dsh011-ws-dep-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            orig_lock = lock_path.read_text(encoding="utf-8")

            schema_blob = subprocess.run(
                ["git", "-C", str(DSH_REPO), "rev-parse", f"{PINNED_COMMIT}:vendor/schemastery/src/index.ts"],
                capture_output=True, text=True, check=True,
            ).stdout.strip()
            schema_pkg_blob = subprocess.run(
                ["git", "-C", str(DSH_REPO), "rev-parse", f"{PINNED_COMMIT}:vendor/schemastery/package.json"],
                capture_output=True, text=True, check=True,
            ).stdout.strip()

            virtual_leaf = f"""
[leaves."099"]
name = "schemastery-probe"
package_json = "vendor/schemastery/package.json"
package_json_blob = "{schema_pkg_blob}"
source = "vendor/schemastery/src/index.ts"
source_blob = "{schema_blob}"
expected_static_imports = ["@deepseek-ai/cosmokit", "@deepseek-ai/cosmokit"]
expected_type_imports = ["@standard-schema/spec"]
depends_on = ["010"]
target = "vendor/cosmokit/src/index.at"
target_test = "vendor/cosmokit/tests/index.spec.at"
map = "upstream/maps/vendor/cosmokit/src/index.toml"
"""
            lock_path.write_text(orig_lock + virtual_leaf, encoding="utf-8")
            out_ok = tmp / "out_ok"
            p_ok = run_verify(
                ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(out_ok)]
            )
            self.assertEqual(p_ok.returncode, 0, msg=f"{p_ok.stdout}\n{p_ok.stderr}")
            graph = json.loads((out_ok / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["099"]["resolved_runtime_edges"], ["vendor/cosmokit/src/index.ts"])
            self.assertEqual(graph["leaves"]["099"]["type_imports"], ["@standard-schema/spec"])
            # 008 & 009 share types.ts (10 leaves excluding 099 -> 9 unique files + 1 for 099 = 10 unique sources).
            self.assertEqual(graph["unique_source_count"], 10)

            # Deleting depends_on for @deepseek-ai/cosmokit must fail.
            lock_path.write_text(orig_lock + virtual_leaf.replace('depends_on = ["010"]', "depends_on = []"), encoding="utf-8")
            p_missing_dep = run_verify(
                ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out_miss")]
            )
            self.assertNotEqual(p_missing_dep.returncode, 0)
            self.assertIn("vendor/cosmokit/src/index.ts", p_missing_dep.stderr)

            # Wrong entry depends_on = ["003"] instead of ["010"] must fail.
            lock_path.write_text(orig_lock + virtual_leaf.replace('depends_on = ["010"]', 'depends_on = ["003"]'), encoding="utf-8")
            p_wrong_entry = run_verify(
                ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out_wrong")]
            )
            self.assertNotEqual(p_wrong_entry.returncode, 0)
            self.assertIn("vendor/cosmokit/src/index.ts", p_wrong_entry.stderr)

    def test_v04_subprocess_nonzero_and_seven_audit_counterexamples(self) -> None:
        # 1. Outer verification rejects non-zero subprocess exit.
        with tempfile.TemporaryDirectory(prefix="dsh011-nonzero-") as td:
            tmp = pathlib.Path(td)
            fake_bin = tmp / "fail_auto.cmd"
            fake_bin.write_text("@echo off\necho forced nonzero 1>&2\nexit /b 3\n", encoding="utf-8")
            proc = run_verify(
                ["compare", "010", "--repo", str(DSH_REPO), "--auto-bin", str(fake_bin), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("failed", proc.stderr)

        # 2. Reproduce the 7 diagnostic parity counterexamples from docs/reviews/r2-a-port-audit.md
        #    against frozen RC TS (9c2670d3) vs current Auto implementation; routed to PLAN-012..017.
        with tempfile.TemporaryDirectory(prefix="dsh011-7-counter-") as td:
            pkg = pathlib.Path(td) / "audit_pkg"
            src_dir = pkg / "src"
            src_dir.mkdir(parents=True, exist_ok=True)
            (pkg / "pac.at").write_text('name: "musk-audit-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")

            for mod in ("misc", "volatile", "array", "string", "time", "types"):
                ts_bytes = subprocess.run(
                    ["git", "-C", str(DSH_REPO), "show", f"{PINNED_COMMIT}:vendor/cosmokit/src/{mod}.ts"],
                    capture_output=True, check=True,
                ).stdout
                (src_dir / f"{mod}.ts").write_bytes(ts_bytes)
                (src_dir / f"{mod}.at").write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "src" / f"{mod}.at").read_bytes())

            (src_dir / "rc.mjs").write_text(
                """import { Time } from './time.ts'
import { Binary, deepEqual } from './types.ts'
import { createVolatile } from './volatile.ts'

const bad = new Date(NaN)
const origBuf = globalThis.Buffer
const b64 = Binary.toHex(Binary.fromBase64('-_8='))
globalThis.Buffer = undefined
const hexNoBuf = Binary.toHex(Binary.fromHex(' a-1+f'))
globalThis.Buffer = origBuf
const items = [
  ['format_frac', Time.format(1.5)],
  ['template_invalid', Time.template('yyyy-MM', bad)],
  ['date_number_invalid', String(Time.getDateNumber(bad, 0))],
  ['from_base64_urlsafe', b64],
  ['from_hex_fallback', hexNoBuf],
  ['url_ipv6_eq', deepEqual(new URL('https://[0:0:0:0:0:0:0:1]/'), new URL('https://[::1]/'), true)],
  ['volatile_sparse_hole', 0 in createVolatile([, 1]).get()],
]
for (const [k, v] of items) {
  console.log('TRACE|' + JSON.stringify({ case: k, step: 1, op: k, val: v }))
  console.log('CASE_PASS|' + k)
}
console.log('ALL_SPEC_PASS|7')
""",
                encoding="utf-8",
            )
            (src_dir / "main.at").write_text(
                """use time.JsDate
use time.get_date_number
use time.format
use time.template
use types.Binary
use types.deep_equal
use misc.JsVal
use volatile.create_volatile
use volatile.volatile_get

fn emit_str(c Str, v Str) {
    print("TRACE|{\\"case\\":\\"" + c + "\\",\\"step\\":1,\\"op\\":\\"" + c + "\\",\\"val\\":\\"" + v + "\\"}")
    print("CASE_PASS|" + c)
}

fn emit_bool(c Str, v bool) {
    var bs = "false"
    if v {
        bs = "true"
    }
    print("TRACE|{\\"case\\":\\"" + c + "\\",\\"step\\":1,\\"op\\":\\"" + c + "\\",\\"val\\":" + bs + "}")
    print("CASE_PASS|" + c)
}

fn main() int {
    emit_str("format_frac", format(1.5d))
    emit_str("template_invalid", template("yyyy-MM", JsDate.invalid()))
    emit_str("date_number_invalid", get_date_number(JsDate.invalid(), true, 0).to_js_str())
    emit_str("from_base64_urlsafe", Binary.to_hex(Binary.from_base64("-_8=")))
    emit_str("from_hex_fallback", Binary.to_hex(Binary.from_hex_with_env(" a-1+f", false)))
    emit_bool("url_ipv6_eq", deep_equal(JsVal.of_url("https://[0:0:0:0:0:0:0:1]/"), JsVal.of_url("https://[::1]/"), true))
    var arr = JsVal.of_sparse_array(2)
    arr.arr_set(1, JsVal.of_int(1))
    var snap = volatile_get(create_volatile(arr))
    emit_bool("volatile_sparse_hole", snap.arr_has_slot(0))
    print("ALL_SPEC_PASS|7")
    return 0
}
""",
                encoding="utf-8",
            )

            ts_proc = subprocess.run(
                ["node", "--experimental-transform-types", "src/rc.mjs"],
                cwd=str(pkg), capture_output=True, text=True, check=True,
            )
            proof_path = pkg / "proof.json"
            auto_env = dict(os.environ)
            auto_env["AUTO_ACE_RUST"] = "ace"
            auto_env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
            subprocess.run(
                [str(AUTO_BIN), "rust", "src/main.at"],
                cwd=str(pkg), env=auto_env, capture_output=True, text=True, check=True,
            )
            proof = json.loads(proof_path.read_text(encoding="utf-8"))
            self.assertEqual(proof.get("engine"), "a2r")
            self.assertGreaterEqual(int(proof.get("a2r_dispatches", 0)), 1)
            self.assertEqual(proof.get("legacy_dispatches"), 0)

            exe_path = pkg / ("audit.exe" if os.name == "nt" else "audit")
            subprocess.run(
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe_path)],
                cwd=str(pkg), capture_output=True, text=True, check=True,
            )
            auto_proc = subprocess.run([str(exe_path)], cwd=str(pkg), capture_output=True, text=True, check=True)

            ts_traces, ts_cases = verify.parse_trace_output(ts_proc.stdout, 7)
            auto_traces, auto_cases = verify.parse_trace_output(auto_proc.stdout, 7)
            self.assertEqual(ts_cases, auto_cases)

            expected_diffs = [
                (3, "from_base64_urlsafe", "fbff", ""),
                (4, "from_hex_fallback", "0aff0f", "000000"),
                (5, "url_ipv6_eq", True, False),
            ]
            for idx, cname, exp_ts, exp_auto in expected_diffs:
                d = verify.first_trace_diff([ts_traces[idx]], [auto_traces[idx]])
                self.assertIsNotNone(d, msg=f"counterexample {cname} expected to be detected by verify.first_trace_diff")
                assert d is not None
                self.assertEqual(d["case"], cname)
                self.assertEqual(d["path"], "$.val")
                self.assertEqual(d["ts_value"], exp_ts)
                self.assertEqual(d["auto_value"], exp_auto)

            # Counterexamples #1-#3 (Time precision/Invalid Date) resolved in PLAN-014; #7 resolved in PLAN-012.
            resolved_cases = [
                (0, "format_frac", "1.5ms"),
                (1, "template_invalid", "NaN-NaN"),
                (2, "date_number_invalid", "NaN"),
                (6, "volatile_sparse_hole", False),
            ]
            for idx, cname, expected_val in resolved_cases:
                self.assertEqual(ts_traces[idx]["case"], cname)
                self.assertEqual(ts_traces[idx]["val"], expected_val)
                self.assertEqual(auto_traces[idx]["val"], expected_val)
                self.assertIsNone(verify.first_trace_diff([ts_traces[idx]], [auto_traces[idx]]))


if __name__ == "__main__":
    unittest.main()
