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


def compile_auto_binary(pkg: pathlib.Path, files: dict[str, str]) -> pathlib.Path:
    src_dir = pkg / "src"
    src_dir.mkdir(parents=True, exist_ok=True)
    (pkg / "pac.at").write_text('name: "dsh-014-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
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
    if cg.returncode != 0:
        raise AssertionError(f"Auto codegen failed ({cg.returncode}):\n{cg.stdout}\n{cg.stderr}")
    proof = json.loads(proof_path.read_text(encoding="utf-8"))
    if proof.get("engine") != "a2r" or int(proof.get("a2r_dispatches", 0)) < 1 or proof.get("legacy_dispatches") != 0:
        raise AssertionError(f"invalid A2R proof: {proof}")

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
    return exe


def cosmokit_src_files(override_time: str | None = None) -> dict[str, str]:
    files = {}
    for mod in COSMOKIT_MODULES:
        files[f"{mod}.at"] = (REPO_ROOT / "vendor" / "cosmokit" / "src" / f"{mod}.at").read_text(encoding="utf-8")
    if override_time is not None:
        files["time.at"] = override_time
    return files


class Plan014TimePrecisionTest(unittest.TestCase):
    def test_v01_fractional_duration_format_and_parse_time(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh014-v01-") as td:
            tmp = pathlib.Path(td)
            out_dir = tmp / "out"
            proc = run_verify(["compare", "007", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(receipt["proof"]["a2r_dispatches"], 1)
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

            cases = {}
            for ln in (out_dir / "auto-traces.jsonl").read_text(encoding="utf-8").splitlines():
                if ln.startswith("TRACE|"):
                    obj = json.loads(ln[6:])
                    cases[obj["case"]] = obj

            c2 = cases["case_2_v02_parse_time_and_fixed_clock_parse_date"]
            # parseTime('0.0005s') == 0.5 and parseTime('0.000125s') == 0.125 without truncation
            self.assertEqual(c2["parse_time"][-2], 0.5)
            self.assertEqual(c2["parse_time"][-1], 0.125)
            # Time.parseDate('0.0005s') applies TimeClip truncation on fixedMs (1709222709007 + 0.5 -> 1709222709007)
            self.assertEqual(c2["parse_date"][-1], "1709222709007")

            c3 = cases["case_3_v03_format_rounding_digits_and_template"]
            fmt = c3["format_out"]
            self.assertEqual(fmt[:6], ["1.5ms", "-0.125ms", "0ms", "0.5ms", "999.9ms", "-999.9ms"])
            self.assertEqual(fmt[12:16], ["2s", "-1s", "-500ms", "0ms"])

            # Non-finite helpers match RC Time.format(NaN / ±Infinity)
            pkg = tmp / "nonfinite_pkg"
            files = {
                "time.at": (REPO_ROOT / "vendor" / "cosmokit" / "src" / "time.at").read_text(encoding="utf-8"),
                "main.at": (
                    "use time.Time\n"
                    "fn main() int {\n"
                    "    print(Time.format_nan() + \"|\" + Time.format_pos_inf() + \"|\" + Time.format_neg_inf())\n"
                    "    0\n"
                    "}\n"
                ),
            }
            exe = compile_auto_binary(pkg, files)
            run_nf = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, check=True)
            self.assertNotIn("trap:", run_nf.stdout)
            auto_nf = run_nf.stdout.splitlines()[0].strip()

            rc_dir = tmp / "rc_nf"
            rc_dir.mkdir()
            (rc_dir / "time.ts").write_text(git_show_rc("vendor/cosmokit/src/time.ts"), encoding="utf-8")
            (rc_dir / "chk.ts").write_text(
                "import { Time } from './time.ts'\n"
                "console.log(Time.format(NaN) + '|' + Time.format(Infinity) + '|' + Time.format(-Infinity))\n",
                encoding="utf-8",
            )
            ts_nf = subprocess.run(
                ["node", "--experimental-transform-types", "chk.ts"],
                cwd=str(rc_dir), capture_output=True, text=True, check=True,
            ).stdout.strip()
            self.assertEqual(auto_nf, ts_nf)
            self.assertEqual(auto_nf, "NaNms|Infinityd|-Infinityd")

    def test_v02_invalid_date_propagation_vs_epoch_zero(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh014-v02-") as td:
            tmp = pathlib.Path(td)
            pkg = tmp / "pkg"
            files = cosmokit_src_files()
            files["time_consumer.at"] = (REPO_ROOT / "vendor" / "cosmokit" / "tests" / "time_consumer.at").read_text(encoding="utf-8")
            files["main.at"] = (
                "use index.Time\n"
                "use index.JsDate\n"
                "use index.DateNumber\n"
                "use time_consumer.render_log_time_with_date\n"
                "fn bstr(b bool) Str {\n"
                "    if b { return \"true\" }\n"
                "    return \"false\"\n"
                "}\n"
                "fn main() int {\n"
                "    var inv = JsDate.invalid()\n"
                "    var ep = JsDate.from_ms(0i64)\n"
                "    var g_inv = Time.get_date_number(inv, true, 0)\n"
                "    var g_ep = Time.get_date_number(ep, true, 0)\n"
                "    var round_inv = Time.from_date_number_val(g_inv, true, 0)\n"
                "    var clip_hi = JsDate.from_ms(8640000000000001i64)\n"
                "    print(\"g_inv=\" + g_inv.to_js_str())\n"
                "    print(\"g_ep=\" + g_ep.to_js_str())\n"
                "    print(\"round_valid=\" + bstr(round_inv.is_valid()))\n"
                "    print(\"clip_valid=\" + bstr(clip_hi.is_valid()))\n"
                "    print(\"tpl_pair=\" + Time.template(\"yyyy-MM\", inv) + \"|\" + Time.template(\"yyyy-MM\", ep))\n"
                "    print(\"tpl_cons=\" + render_log_time_with_date(\"yyyy-yy-MM-dd hh:mm:ss.SSS yyyy hh\", inv))\n"
                "    0\n"
                "}\n"
            )
            exe = compile_auto_binary(pkg, files)
            run_p = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, check=True)
            self.assertNotIn("trap:", run_p.stdout)
            lines = {ln.split("=", 1)[0]: ln.split("=", 1)[1] for ln in run_p.stdout.splitlines() if "=" in ln}

            self.assertEqual(lines["g_inv"], "NaN")
            self.assertEqual(lines["g_ep"], "0")
            self.assertEqual(lines["round_valid"], "false")
            self.assertEqual(lines["clip_valid"], "false")
            self.assertEqual(lines["tpl_pair"], "NaN-NaN|1970-01")
            self.assertEqual(lines["tpl_cons"], "NaN-N-NaN-NaN NaN:NaN:NaN.NaN yyyy hh")

            # Verify TS RC matches identically under TZ=UTC
            rc_dir = tmp / "rc"
            rc_dir.mkdir()
            (rc_dir / "time.ts").write_text(git_show_rc("vendor/cosmokit/src/time.ts"), encoding="utf-8")
            (rc_dir / "chk.ts").write_text(
                "import { Time } from './time.ts'\n"
                "const inv = new Date(NaN)\n"
                "const ep = new Date(0)\n"
                "console.log(Time.getDateNumber(inv, 0) + '|' + Time.getDateNumber(ep, 0))\n"
                "console.log(Number.isNaN(Time.fromDateNumber(Time.getDateNumber(inv, 0), 0).getTime()))\n"
                "console.log(Time.template('yyyy-MM', inv) + '|' + Time.template('yyyy-MM', ep))\n"
                "console.log(Time.template('yyyy-yy-MM-dd hh:mm:ss.SSS yyyy hh', inv))\n",
                encoding="utf-8",
            )
            env = dict(os.environ)
            env["TZ"] = "UTC"
            ts_out = subprocess.run(
                ["node", "--experimental-transform-types", "chk.ts"],
                cwd=str(rc_dir), env=env, capture_output=True, text=True, check=True,
            ).stdout.splitlines()
            self.assertEqual(ts_out[0], "NaN|0")
            self.assertEqual(ts_out[1], "true")
            self.assertEqual(ts_out[2], "NaN-NaN|1970-01")
            self.assertEqual(ts_out[3], "NaN-N-NaN-NaN NaN:NaN:NaN.NaN yyyy hh")

    def test_v03_isolated_process_timezones_dst_and_iso_parsing(self) -> None:
        # Ensure placeholder constants/truncations are absent from probes/specs
        ts_probe = (REPO_ROOT / "tools" / "dsh" / "probes" / "cosmokit-time.ts").read_text(encoding="utf-8")
        at_spec = (REPO_ROOT / "vendor" / "cosmokit" / "tests" / "time.spec.at").read_text(encoding="utf-8")
        self.assertNotIn("Math.trunc(Time.parseTime", ts_probe)
        self.assertNotIn("locale_tag_present", ts_probe)
        self.assertNotIn("locale_tag_present", at_spec)

        with tempfile.TemporaryDirectory(prefix="dsh014-v03-") as td:
            tmp = pathlib.Path(td)
            pkg = tmp / "pkg"
            files = cosmokit_src_files()
            files["main.at"] = (
                "use index.Time\n"
                "use index.JsDate\n"
                "use index.wall_tz_name\n"
                "fn fmt_ms(d JsDate) Str {\n"
                "    if !d.is_valid() { return \"NaN\" }\n"
                "    return d.value_of().to(Str)\n"
                "}\n"
                "fn main() int {\n"
                "    // 2024-03-01T00:00:00.000Z = 1709251200000\n"
                "    // US DST spring: 2024-03-10T06:30:00Z = 1710052200000; +1h = 1710055800000\n"
                "    // US DST fall:   2024-11-03T05:30:00Z = 1730611800000; +1h = 1730615400000\n"
                "    var d_mar1 = JsDate.from_ms(1709251200000i64)\n"
                "    var d_sp1 = JsDate.from_ms(1710052200000i64)\n"
                "    var d_sp2 = JsDate.from_ms(1710055800000i64)\n"
                "    var d_fa1 = JsDate.from_ms(1730611800000i64)\n"
                "    var d_fa2 = JsDate.from_ms(1730615400000i64)\n"
                "    var orig = Time.get_timezone_offset()\n"
                "    var gdn_def = Time.get_date_number(d_mar1, false, 0).to_js_str()\n"
                "    var gdn_z = Time.get_date_number(d_mar1, true, 0).to_js_str()\n"
                "    Time.set_timezone_offset(-480)\n"
                "    var gdn_after = Time.get_date_number(d_mar1, false, 0).to_js_str()\n"
                "    Time.set_timezone_offset(orig)\n"
                "    var p1 = wall_tz_name() + \"|\" + orig.to(Str) + \"|\" + gdn_def + \"|\" + gdn_z + \"|\" + gdn_after\n"
                "    var p2 = Time.template(\"yyyy-MM-dd hh:mm\", d_mar1) + \"|\" + Time.template(\"yyyy-MM-dd hh:mm\", d_sp1) + \"|\" + Time.template(\"yyyy-MM-dd hh:mm\", d_sp2) + \"|\" + Time.template(\"yyyy-MM-dd hh:mm\", d_fa1) + \"|\" + Time.template(\"yyyy-MM-dd hh:mm\", d_fa2)\n"
                "    var p3 = fmt_ms(Time.parse_date(\"2024\")) + \"|\" + fmt_ms(Time.parse_date(\"2024-02-29\")) + \"|\" + fmt_ms(Time.parse_date(\"2024-02-29T12:34:56.789+08:00\")) + \"|\" + fmt_ms(Time.parse_date(\"2024-02-29T12:34:56-05:30\")) + \"|\" + fmt_ms(Time.parse_date(\"2023-02-29\"))\n"
                "    print(\"OBS=\" + p1 + \"|\" + p2 + \"|\" + p3)\n"
                "    0\n"
                "}\n"
            )
            exe = compile_auto_binary(pkg, files)

            rc_dir = tmp / "rc"
            rc_dir.mkdir()
            (rc_dir / "time.ts").write_text(git_show_rc("vendor/cosmokit/src/time.ts"), encoding="utf-8")
            (rc_dir / "obs.ts").write_text(
                "import { Time } from './time.ts'\n"
                "function fmtMs(d: Date) { const t = d.getTime(); return Number.isNaN(t) ? 'NaN' : String(t) }\n"
                "const dMar1 = new Date(1709251200000)\n"
                "const dSp1 = new Date(1710052200000)\n"
                "const dSp2 = new Date(1710055800000)\n"
                "const dFa1 = new Date(1730611800000)\n"
                "const dFa2 = new Date(1730615400000)\n"
                "const orig = Time.getTimezoneOffset()\n"
                "const gdnDef = String(Time.getDateNumber(dMar1))\n"
                "const gdnZ = String(Time.getDateNumber(dMar1, 0))\n"
                "Time.setTimezoneOffset(-480)\n"
                "const gdnAfter = String(Time.getDateNumber(dMar1))\n"
                "Time.setTimezoneOffset(orig)\n"
                "const payload = (process.env.TZ || '')\n"
                "  + '|' + String(orig)\n"
                "  + '|' + gdnDef + '|' + gdnZ + '|' + gdnAfter\n"
                "  + '|' + Time.template('yyyy-MM-dd hh:mm', dMar1)\n"
                "  + '|' + Time.template('yyyy-MM-dd hh:mm', dSp1)\n"
                "  + '|' + Time.template('yyyy-MM-dd hh:mm', dSp2)\n"
                "  + '|' + Time.template('yyyy-MM-dd hh:mm', dFa1)\n"
                "  + '|' + Time.template('yyyy-MM-dd hh:mm', dFa2)\n"
                "  + '|' + fmtMs(Time.parseDate('2024'))\n"
                "  + '|' + fmtMs(Time.parseDate('2024-02-29'))\n"
                "  + '|' + fmtMs(Time.parseDate('2024-02-29T12:34:56.789+08:00'))\n"
                "  + '|' + fmtMs(Time.parseDate('2024-02-29T12:34:56-05:30'))\n"
                "  + '|' + fmtMs(Time.parseDate('2023-02-29'))\n"
                "console.log('OBS=' + payload)\n",
                encoding="utf-8",
            )

            for tz_name in ("UTC", "Asia/Shanghai", "America/New_York"):
                with self.subTest(tz=tz_name):
                    env = dict(os.environ)
                    env["TZ"] = tz_name
                    a_proc = subprocess.run([str(exe)], cwd=str(pkg), env=env, capture_output=True, text=True, check=True)
                    self.assertNotIn("trap:", a_proc.stdout)
                    t_proc = subprocess.run(
                        ["node", "--experimental-transform-types", "obs.ts"],
                        cwd=str(rc_dir), env=env, capture_output=True, text=True, check=True,
                    )
                    a_obs = next(ln[4:] for ln in a_proc.stdout.splitlines() if ln.startswith("OBS="))
                    t_obs = next(ln[4:] for ln in t_proc.stdout.splitlines() if ln.startswith("OBS="))
                    self.assertEqual(a_obs, t_obs)

            # Confirm real environment telemetry lines were emitted in compare 007
            cmp_out = tmp / "cmp007"
            cmp_proc = run_verify(["compare", "007", "--repo", str(DSH_REPO), "--out-dir", str(cmp_out)])
            self.assertEqual(cmp_proc.returncode, 0, msg=f"{cmp_proc.stdout}\n{cmp_proc.stderr}")
            ts_raw = (cmp_out / "ts-traces.jsonl").read_text(encoding="utf-8")
            auto_raw = (cmp_out / "auto-traces.jsonl").read_text(encoding="utf-8")
            self.assertIn("TS_ENV|locale=", ts_raw)
            self.assertIn("AUTO_ENV|tz_env=", auto_raw)

    def test_v04_logger_consumer_subsecond_and_negative_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh014-v04-") as td:
            tmp = pathlib.Path(td)
            pkg = tmp / "pkg"
            files = cosmokit_src_files()
            files["main.at"] = (
                "use index.Time\n"
                "use index.JsDate\n"
                "fn main() int {\n"
                "    print(\"L1=+\" + Time.format(1.5d))\n"
                "    print(\"L2=+\" + Time.format(-0.125d))\n"
                "    print(\"L3=+\" + Time.format(-1500.0d))\n"
                "    print(\"L4=\" + Time.template(\"yyyy-MM\", JsDate.invalid()))\n"
                "    0\n"
                "}\n"
            )
            exe = compile_auto_binary(pkg, files)
            auto_out = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, check=True)
            self.assertNotIn("trap:", auto_out.stdout)
            auto_lines = [ln for ln in auto_out.stdout.splitlines() if ln.startswith("L")]

            rc_dir = tmp / "rc"
            rc_dir.mkdir()
            for mod in COSMOKIT_MODULES:
                (rc_dir / f"{mod}.ts").write_text(git_show_rc(f"vendor/cosmokit/src/{mod}.ts"), encoding="utf-8")
            (rc_dir / "chk.ts").write_text(
                "import { Time } from './index.ts'\n"
                "console.log('L1=+' + Time.format(1.5))\n"
                "console.log('L2=+' + Time.format(-0.125))\n"
                "console.log('L3=+' + Time.format(-1500))\n"
                "console.log('L4=' + Time.template('yyyy-MM', new Date(NaN)))\n",
                encoding="utf-8",
            )
            ts_out = subprocess.run(
                ["node", "--experimental-transform-types", "chk.ts"],
                cwd=str(rc_dir), capture_output=True, text=True, check=True,
            )
            ts_lines = [ln for ln in ts_out.stdout.splitlines() if ln.startswith("L")]
            self.assertEqual(auto_lines, ts_lines)
            self.assertEqual(auto_lines, ["L1=+1.5ms", "L2=+-0.125ms", "L3=+-1s", "L4=NaN-NaN"])

            # Negative controls 1 & 2: restore sub-second int truncation, and restore Invalid Date -> 0 / tpl
            compare_muts = [
                (
                    "restore-subsecond-truncation",
                    "    return js_number_to_string(ms) + \"ms\"",
                    "    return i64_to_text(ms.to(i64)) + \"ms\"",
                ),
                (
                    "restore-invalid-date-fallback-zero",
                    "    if !date.valid {\n        return DateNumber.nan()\n    }",
                    "    if !date.valid {\n        return DateNumber.of(0)\n    }",
                ),
                (
                    "restore-invalid-template-early-return",
                    "    if !time.valid {\n        var out_inv = replace_first(tpl, \"yyyy\", \"NaN\")",
                    "    if !time.valid {\n        return tpl\n    }\n    if false {\n        var out_inv = replace_first(tpl, \"yyyy\", \"NaN\")",
                ),
            ]
            for label, needle, replacement in compare_muts:
                with self.subTest(negative=label):
                    sub = tmp / f"neg-{label}"
                    sub.mkdir()
                    root = make_isolated_root(sub)
                    time_path = root / "vendor" / "cosmokit" / "src" / "time.at"
                    src = time_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    time_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(["compare", "007", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(sub / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"{label} unexpectedly passed")
                    self.assertIn("divergence", proc.stderr)

            # Negative control 3: forge timezone offset to 0 fails isolated TZ=Asia/Shanghai parity check
            orig_time = (REPO_ROOT / "vendor" / "cosmokit" / "src" / "time.at").read_text(encoding="utf-8")
            forged_time = orig_time.replace(
                "var _timezone_offset int = wall_tz_offset_min()",
                "var _timezone_offset int = 0",
            ).replace(
                "pub fn wall_tz_offset_min() int {\n    return wall_tz_offset_min_at(wall_now_ms())\n}",
                "pub fn wall_tz_offset_min() int {\n    return 0\n}",
            )
            self.assertNotEqual(orig_time, forged_time)
            neg_tz_pkg = tmp / "neg_tz_pkg"
            neg_tz_files = cosmokit_src_files(override_time=forged_time)
            neg_tz_files["main.at"] = (
                "use index.Time\n"
                "fn main() int { print(Time.get_timezone_offset().to(Str)); 0 }\n"
            )
            neg_exe = compile_auto_binary(neg_tz_pkg, neg_tz_files)
            env = dict(os.environ)
            env["TZ"] = "Asia/Shanghai"
            forged_out = subprocess.run([str(neg_exe)], cwd=str(neg_tz_pkg), env=env, capture_output=True, text=True, check=True)
            self.assertNotEqual(forged_out.stdout.splitlines()[0].strip(), "-480")


if __name__ == "__main__":
    unittest.main()
