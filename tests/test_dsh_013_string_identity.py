import json
import os
import pathlib
import re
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

COSMOKIT_MODULES = (
    "misc",
    "volatile",
    "array",
    "string",
    "time",
    "types",
    "index",
)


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


def git_show_rc(rel_path: str) -> str:
    return subprocess.run(
        ["git", "-C", str(DSH_REPO), "show", f"{PINNED_COMMIT}:{rel_path}"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    ).stdout


def compile_auto_pkg(
    pkg: pathlib.Path,
    files: dict[str, str],
    *,
    expect_success: bool = True,
) -> tuple[subprocess.CompletedProcess[str], str, dict, str]:
    src_dir = pkg / "src"
    src_dir.mkdir(parents=True, exist_ok=True)
    (pkg / "pac.at").write_text('name: "dsh-013-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
    for name, content in files.items():
        (src_dir / name).write_text(content, encoding="utf-8")

    proof_path = pkg / "proof.json"
    env = dict(os.environ)
    env["AUTO_ACE_RUST"] = "ace"
    env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
    cg = subprocess.run(
        [str(AUTO_BIN), "rust", "src/main.at"],
        cwd=str(pkg),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if not expect_success:
        return cg, "", {}, ""
    if cg.returncode != 0:
        raise AssertionError(f"Auto codegen failed ({cg.returncode}):\n{cg.stdout}\n{cg.stderr}")
    proof = json.loads(proof_path.read_text(encoding="utf-8"))
    if proof.get("engine") != "a2r" or int(proof.get("a2r_dispatches", 0)) < 1 or proof.get("legacy_dispatches") != 0:
        raise AssertionError(f"invalid A2R proof: {proof}")

    generated_rs = (pkg / "rust" / "src" / "generated.rs").read_text(encoding="utf-8")
    exe = pkg / ("probe.exe" if os.name == "nt" else "probe")
    rc = subprocess.run(
        ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe)],
        cwd=str(pkg),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if rc.returncode != 0:
        raise AssertionError(f"rustc failed ({rc.returncode}):\n{rc.stdout}\n{rc.stderr}")
    run_proc = subprocess.run(
        [str(exe)],
        cwd=str(pkg),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if run_proc.returncode != 0 or "trap:" in run_proc.stdout:
        raise AssertionError(f"probe binary failed ({run_proc.returncode}):\n{run_proc.stdout}\n{run_proc.stderr}")
    return cg, run_proc.stdout, proof, generated_rs


def cosmokit_src_files(override_index: str | None = None) -> dict[str, str]:
    files = {}
    for mod in COSMOKIT_MODULES:
        files[f"{mod}.at"] = (REPO_ROOT / "vendor" / "cosmokit" / "src" / f"{mod}.at").read_text(encoding="utf-8")
    if override_index is not None:
        files["index.at"] = override_index
    return files


class Plan013StringIdentityTest(unittest.TestCase):
    def test_v01_alias_identity_ts_and_auto_barrel_with_wrapper_negatives(self) -> None:
        # 1. TS probe positive: camelize === camelCase and hyphenate === paramCase
        string_ts = git_show_rc("vendor/cosmokit/src/string.ts")
        misc_ts = git_show_rc("vendor/cosmokit/src/misc.ts")
        probe_ts = (REPO_ROOT / "tools" / "dsh" / "probes" / "cosmokit-string.ts").read_text(encoding="utf-8")

        with tempfile.TemporaryDirectory(prefix="dsh013-ts-id-") as td:
            tmp = pathlib.Path(td)
            rc_src = tmp / "rc" / "vendor" / "cosmokit" / "src"
            rc_src.mkdir(parents=True, exist_ok=True)
            (rc_src / "string.ts").write_text(string_ts, encoding="utf-8")
            (rc_src / "misc.ts").write_text(misc_ts, encoding="utf-8")
            (tmp / "cosmokit-string.ts").write_text(probe_ts, encoding="utf-8")

            pos = subprocess.run(
                ["node", "--experimental-transform-types", "cosmokit-string.ts"],
                cwd=str(tmp),
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(pos.returncode, 0, msg=f"{pos.stdout}\n{pos.stderr}")
            self.assertIn(
                "TS_ALIAS_IDENTITY|camelize===camelCase:true,hyphenate===paramCase:true",
                pos.stdout,
            )

            # 2. TS negative control: same-output wrappers fail strict identity check,
            #    whereas a degraded probe without `===` falsely passes.
            wrapped_ts = (
                string_ts.replace(
                    "export const camelize = camelCase",
                    "export function camelize(source: string) { return camelCase(source) }",
                )
                .replace(
                    "export const hyphenate = paramCase",
                    "export function hyphenate(source: string) { return paramCase(source) }",
                )
            )
            self.assertNotEqual(string_ts, wrapped_ts)
            (rc_src / "string.ts").write_text(wrapped_ts, encoding="utf-8")

            neg = subprocess.run(
                ["node", "--experimental-transform-types", "cosmokit-string.ts"],
                cwd=str(tmp),
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertNotEqual(neg.returncode, 0, msg="wrapper functions unexpectedly passed TS identity check")
            self.assertIn("AssertionError", f"{neg.stdout}\n{neg.stderr}")

            # Verify naive return-equality-only check cannot reject wrappers
            degraded_probe = (
                probe_ts.replace("assert.strictEqual(camelize, camelCase)", "// skipped")
                .replace("assert.strictEqual(hyphenate, paramCase)", "// skipped")
            )
            (tmp / "cosmokit-string-degraded.ts").write_text(degraded_probe, encoding="utf-8")
            degraded = subprocess.run(
                ["node", "--experimental-transform-types", "cosmokit-string-degraded.ts"],
                cwd=str(tmp),
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(degraded.returncode, 0, msg="expected return-value-only probe to miss wrapper")

        # 3. Auto positive: two independent consumers import camel_case/param_case vs camelize/hyphenate
        #    via `index.at` and resolve to the EXACT same compiled symbol in generated.rs.
        consumer_a = (
            "use index.camel_case\n"
            "use index.param_case\n"
            "pub fn run_canonical(s Str) Str {\n"
            "    return camel_case(s) + \"|\" + param_case(s)\n"
            "}\n"
        )
        consumer_b = (
            "use index.camelize\n"
            "use index.hyphenate\n"
            "pub fn run_alias(s Str) Str {\n"
            "    return camelize(s) + \"|\" + hyphenate(s)\n"
            "}\n"
        )
        main_src = (
            "use consumer_a.run_canonical\n"
            "use consumer_b.run_alias\n"
            "fn main() int {\n"
            "    print(run_canonical(\"foo-bar_baz\"))\n"
            "    print(run_alias(\"foo-bar_baz\"))\n"
            "    0\n"
            "}\n"
        )

        with tempfile.TemporaryDirectory(prefix="dsh013-auto-id-") as td:
            pkg = pathlib.Path(td) / "pkg"
            files = cosmokit_src_files()
            files["consumer_a.at"] = consumer_a
            files["consumer_b.at"] = consumer_b
            files["main.at"] = main_src
            _, stdout, _, gen_rs = compile_auto_pkg(pkg, files)
            self.assertIn("fooBarBaz|foo-bar-baz", stdout)

            def extract_body(fn_substr: str) -> str:
                m = re.search(rf"pub fn [^\n]*{re.escape(fn_substr)}[^\n]*\{{([\s\S]*?)^\}}", gen_rs, re.MULTILINE)
                self.assertIsNotNone(m, msg=f"missing function containing `{fn_substr}` in generated.rs")
                return m.group(1)

            body_a = extract_body("consumer_a_run_canonical")
            body_b = extract_body("consumer_b_run_alias")
            calls_a = re.findall(r"(fn_[A-Za-z0-9_]*_string_[A-Za-z0-9_]+)\(", body_a)
            calls_b = re.findall(r"(fn_[A-Za-z0-9_]*_string_[A-Za-z0-9_]+)\(", body_b)
            self.assertEqual(len(calls_a), 2, msg=f"unexpected calls_a={calls_a}\n{body_a}")
            self.assertEqual(calls_a, calls_b, msg=f"alias mismatch: canonical={calls_a} vs alias={calls_b}")
            self.assertTrue(calls_a[0].endswith("_string_camel_case"))
            self.assertTrue(calls_a[1].endswith("_string_param_case"))

            # 4. Auto negative control: switching `index.at` from `pub use ... as ...` to wrapper `camelize`/`hyphenate`
            #    breaks single-symbol identity in generated.rs.
            idx_src = files["index.at"]
            idx_wrapped = (
                idx_src.replace("pub use string.camel_case as camelize", "pub use string.camelize")
                .replace("pub use string.param_case as hyphenate", "pub use string.hyphenate")
            )
            self.assertNotEqual(idx_src, idx_wrapped)
            pkg_neg = pathlib.Path(td) / "pkg_neg"
            files_neg = cosmokit_src_files(override_index=idx_wrapped)
            files_neg["consumer_a.at"] = consumer_a
            files_neg["consumer_b.at"] = consumer_b
            files_neg["main.at"] = main_src
            _, _, _, gen_rs_neg = compile_auto_pkg(pkg_neg, files_neg)

            def extract_neg_body(fn_substr: str) -> str:
                m = re.search(rf"pub fn [^\n]*{re.escape(fn_substr)}[^\n]*\{{([\s\S]*?)^\}}", gen_rs_neg, re.MULTILINE)
                self.assertIsNotNone(m)
                return m.group(1)

            calls_a_neg = re.findall(r"(fn_[A-Za-z0-9_]*_string_[A-Za-z0-9_]+)\(", extract_neg_body("consumer_a_run_canonical"))
            calls_b_neg = re.findall(r"(fn_[A-Za-z0-9_]*_string_[A-Za-z0-9_]+)\(", extract_neg_body("consumer_b_run_alias"))
            self.assertNotEqual(calls_a_neg, calls_b_neg)
            self.assertTrue(calls_b_neg[0].endswith("_string_camelize"))
            self.assertTrue(calls_b_neg[1].endswith("_string_hyphenate"))

        # 5. Design §4 language-gap boundaries: exact compiler diagnostics on minimal repros
        gap_repros = [
            (
                "imported-fn-as-value",
                {
                    "m.at": "pub fn camel_case(s Str) Str { return s }\n",
                    "main.at": "use m.camel_case\nfn main() int {\n    var f = camel_case\n    0\n}\n",
                },
                ("source.module-symbol", "is not a value"),
            ),
            (
                "self-module-pub-use",
                {
                    "m.at": "pub use m.camel_case as camelize\npub fn camel_case(s Str) Str { return s }\n",
                    "main.at": "use m.camel_case\nfn main() int { 0 }\n",
                },
                ("source.module-path", "a module cannot import from itself"),
            ),
            (
                "closure-equality-unsupported",
                {
                    "main.at": "fn main() int {\n    var f = fn(s Str) Str { return s }\n    print(f == f)\n    0\n}\n",
                },
                ("Verify/verify.type-mismatch",),
            ),
        ]
        with tempfile.TemporaryDirectory(prefix="dsh013-gaps-") as td:
            for label, files, needles in gap_repros:
                with self.subTest(gap=label):
                    proc, _, _, _ = compile_auto_pkg(pathlib.Path(td) / label, files, expect_success=False)
                    self.assertNotEqual(proc.returncode, 0, msg=f"expected compile failure for {label}")
                    combined_norm = " ".join(f"{proc.stdout}\n{proc.stderr}".replace("│", " ").split())
                    for needle in needles:
                        self.assertIn(needle, combined_norm, msg=f"missing `{needle}` in diagnostic:\n{combined_norm}")

    def test_v02_format_property_number_domain_and_key_separation(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh013-v02-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "006", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(receipt["proof"]["a2r_dispatches"], 1)
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

            trace_lines = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8").splitlines()
            case3_payload = None
            for ln in trace_lines:
                if ln.startswith("TRACE|"):
                    obj = json.loads(ln[6:])
                    if obj.get("case") == "case_3_v03_format_property_and_paths":
                        case3_payload = obj
                        break
            self.assertIsNotNone(case3_payload)
            self.assertEqual(
                case3_payload["fp_nums"],
                [
                    "[0]",
                    "[0]",
                    "[1.5]",
                    "[-42]",
                    "[-123.456]",
                    "[100000000000000000000]",
                    "[1e+21]",
                    "[1.23e+21]",
                    "[0.000001]",
                    "[1e-7]",
                    "[9.999999e-7]",
                    "[1e-21]",
                    "[0.3333333333333333]",
                    "[NaN]",
                    "[Infinity]",
                    "[-Infinity]",
                    "[9007199254740991]",
                    "[-9007199254740991]",
                ],
            )
            # String keys vs numeric/special keys never collapse to identifier checks prematurely
            self.assertEqual(
                case3_payload["fp_strs"],
                [
                    ".foo",
                    ".$x",
                    "._1",
                    '[""]',
                    '["a.b"]',
                    '["123abc"]',
                    '["a\\"b\\nc\\td\\\\e\\u0007"]',
                    '["1.5"]',
                    '["0"]',
                    '["-0"]',
                    ".NaN",
                    ".Infinity",
                    '["a\'b"]',
                ],
            )
            self.assertEqual(case3_payload["fp_sym_x"], "[Symbol(x)]")
            self.assertEqual(case3_payload["fp_sym_empty"], "[Symbol()]")
            self.assertEqual(case3_payload["fp_syms_extra"], ["[Symbol()]", '[Symbol(a"b)]'])

    def test_v03_utf16_surrogates_expansions_and_type_divergence(self) -> None:
        tsc_js = DSH_REPO / "node_modules" / "typescript" / "bin" / "tsc"
        self.assertTrue(tsc_js.is_file())
        with tempfile.TemporaryDirectory(prefix="dsh013-v03-") as td:
            tmp = pathlib.Path(td)
            rc_dir = tmp / "rc" / "vendor" / "cosmokit" / "src"
            rc_dir.mkdir(parents=True, exist_ok=True)
            (rc_dir / "string.ts").write_text(git_show_rc("vendor/cosmokit/src/string.ts"), encoding="utf-8")
            (tmp / "cosmokit-string-types.ts").write_text(
                (REPO_ROOT / "tools" / "dsh" / "probes" / "cosmokit-string-types.ts").read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            tsc = subprocess.run(
                [
                    "node",
                    str(tsc_js),
                    "--noEmit",
                    "--strict",
                    "--target",
                    "ES2022",
                    "--module",
                    "ESNext",
                    "--moduleResolution",
                    "bundler",
                    "--allowImportingTsExtensions",
                    "--skipLibCheck",
                    str(tmp / "cosmokit-string-types.ts"),
                ],
                cwd=str(tmp),
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertEqual(tsc.returncode, 0, msg=f"{tsc.stdout}\n{tsc.stderr}")

            out_dir = tmp / "cmp"
            proc = run_verify(["compare", "006", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")

            trace_lines = (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8").splitlines()
            case2 = None
            for ln in trace_lines:
                if ln.startswith("TRACE|"):
                    obj = json.loads(ln[6:])
                    if obj.get("case") == "case_2_v02_utf16_capitalize_aliases_and_divergence":
                        case2 = obj
                        break
            self.assertIsNotNone(case2)
            # First-char expansion ('ßeta' -> 'SSeta', 'ﬃa' -> 'FFIa'), surrogate pair untouched
            self.assertEqual(case2["cap_str"][0], "SSeta")
            self.assertEqual(case2["cap_str"][-1], "FFIa")
            self.assertEqual(case2["cap_units"][1][:2], [55357, 56832])
            # Lone surrogates across capitalize, uncapitalize, camelCase, paramCase, snakeCase
            self.assertEqual(case2["lone_cap_units"], [[55296, 97], [56320, 97], [55296], [56320], [55296, 45, 97, 95, 66], [56320, 95, 120, 45, 89]])
            self.assertEqual(case2["lone_camel_units"][4], [55296, 65, 95, 66])
            self.assertEqual(case2["lone_param_units"][4], [55296, 97, 45, 98])
            self.assertEqual(case2["lone_snake_units"][5], [56320, 120, 95, 121])
            # Type-level vs runtime divergence preserved explicitly
            self.assertEqual(case2["camelize_x_y"], "xY")
            self.assertEqual(case2["hyphenate_AB"], "ab")

            # Auto compile-time type rejection negative controls
            bad_cases = [
                ("bad-capitalize-int", 'use string.capitalize\nfn main() int { print(capitalize(123)); 0 }\n'),
                ("bad-format-property-raw-str", 'use string.format_property\nfn main() int { print(format_property("raw")); 0 }\n'),
            ]
            for label, src in bad_cases:
                with self.subTest(auto_type_neg=label):
                    pkg = tmp / label
                    files = {"string.at": (REPO_ROOT / "vendor" / "cosmokit" / "src" / "string.at").read_text(encoding="utf-8"), "main.at": src}
                    bad_proc, _, _, _ = compile_auto_pkg(pkg, files, expect_success=False)
                    self.assertNotEqual(bad_proc.returncode, 0, msg=f"{label} unexpectedly compiled")

    def test_v04_index_consumer_and_negative_controls(self) -> None:
        # Real Auto consumer importing hyphenate + format_property from `index` vs Node importing from `vendor/cosmokit/src/index.ts`
        with tempfile.TemporaryDirectory(prefix="dsh013-v04-") as td:
            tmp = pathlib.Path(td)
            pkg = tmp / "pkg"
            files = cosmokit_src_files()
            files["main.at"] = (
                "use index.hyphenate\n"
                "use index.format_property\n"
                "use index.prop_num_f64\n"
                "use index.prop_str\n"
                "fn main() int {\n"
                "    print(\"L1=\" + hyphenate(\"HTTPServer\"))\n"
                "    print(\"L2=\" + hyphenate(\"My_Service2FA\"))\n"
                "    print(\"L3=\" + format_property(prop_num_f64(1.5d)))\n"
                "    print(\"L4=\" + format_property(prop_str(\"1.5\")))\n"
                "    0\n"
                "}\n"
            )
            _, auto_out, _, _ = compile_auto_pkg(pkg, files)
            auto_lines = [ln for ln in auto_out.splitlines() if ln.startswith("L")]

            rc_dir = tmp / "rc"
            rc_dir.mkdir(parents=True, exist_ok=True)
            for mod in COSMOKIT_MODULES:
                (rc_dir / f"{mod}.ts").write_text(git_show_rc(f"vendor/cosmokit/src/{mod}.ts"), encoding="utf-8")
            (rc_dir / "check.ts").write_text(
                "import { hyphenate, formatProperty } from './index.ts'\n"
                "console.log('L1=' + hyphenate('HTTPServer'))\n"
                "console.log('L2=' + hyphenate('My_Service2FA'))\n"
                "console.log('L3=' + formatProperty(1.5))\n"
                "console.log('L4=' + formatProperty('1.5'))\n",
                encoding="utf-8",
            )
            ts_proc = subprocess.run(
                ["node", "--experimental-transform-types", "check.ts"],
                cwd=str(rc_dir),
                capture_output=True,
                text=True,
                encoding="utf-8",
                check=True,
            )
            ts_lines = [ln for ln in ts_proc.stdout.splitlines() if ln.startswith("L")]
            self.assertEqual(auto_lines, ts_lines)

            # Negative controls on isolated root
            neg_mutations = [
                (
                    "truncate-number-channel-to-int",
                    "    if n > 0 && n <= 21 {\n        return sign + digits_slice(digits, first_nz, first_nz + n) + \".\" + digits_slice(digits, first_nz + n, last_nz + 1)\n    }",
                    "    if n > 0 && n <= 21 {\n        return sign + digits_slice(digits, first_nz, first_nz + n)\n    }",
                ),
                (
                    "convert-nan-via-str-ident",
                    "        if key.num_kind == NUM_KIND_NAN {\n            return \"[NaN]\"\n        }",
                    "        if key.num_kind == NUM_KIND_NAN {\n            return format_property_str(\"NaN\")\n        }",
                ),
            ]
            for label, needle, replacement in neg_mutations:
                with self.subTest(negative=label):
                    sub_tmp = tmp / f"neg-{label}"
                    sub_tmp.mkdir()
                    root = make_isolated_root(sub_tmp)
                    str_path = root / "vendor" / "cosmokit" / "src" / "string.at"
                    src = str_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    str_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(["compare", "006", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(sub_tmp / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"{label} unexpectedly passed")
                    self.assertIn("divergence", proc.stderr)

            # Negative control: dropping camelize<S>/hyphenate<S> type exports fails strict tsc probe
            tsc_js = DSH_REPO / "node_modules" / "typescript" / "bin" / "tsc"
            raw_ts = git_show_rc("vendor/cosmokit/src/string.ts")
            mutated_ts = (
                raw_ts.replace("export type camelize<S extends string>", "type hidden_camelize<S extends string>")
                .replace("export type hyphenate<S extends string>", "type hidden_hyphenate<S extends string>")
            )
            self.assertNotEqual(raw_ts, mutated_ts)
            type_tmp = tmp / "neg-type-map"
            (type_tmp / "rc" / "vendor" / "cosmokit" / "src").mkdir(parents=True, exist_ok=True)
            (type_tmp / "rc" / "vendor" / "cosmokit" / "src" / "string.ts").write_text(mutated_ts, encoding="utf-8")
            (type_tmp / "cosmokit-string-types.ts").write_text(
                (REPO_ROOT / "tools" / "dsh" / "probes" / "cosmokit-string-types.ts").read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            bad_tsc = subprocess.run(
                [
                    "node",
                    str(tsc_js),
                    "--noEmit",
                    "--strict",
                    "--target",
                    "ES2022",
                    "--module",
                    "ESNext",
                    "--moduleResolution",
                    "bundler",
                    "--allowImportingTsExtensions",
                    "--skipLibCheck",
                    str(type_tmp / "cosmokit-string-types.ts"),
                ],
                cwd=str(type_tmp),
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
            self.assertNotEqual(bad_tsc.returncode, 0, msg="expected tsc failure when type exports removed")
            self.assertIn("camelize", f"{bad_tsc.stdout}\n{bad_tsc.stderr}")


if __name__ == "__main__":
    unittest.main()
