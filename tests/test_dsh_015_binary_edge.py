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
    (pkg / "pac.at").write_text('name: "dsh-015-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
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


def cosmokit_src_files() -> dict[str, str]:
    return {
        f"{mod}.at": (REPO_ROOT / "vendor" / "cosmokit" / "src" / f"{mod}.at").read_text(encoding="utf-8")
        for mod in COSMOKIT_MODULES
    }


def stage_rc_cosmokit(rc_dir: pathlib.Path) -> None:
    rc_dir.mkdir(parents=True, exist_ok=True)
    for mod in ("misc", "volatile", "array", "string", "time", "types", "index"):
        (rc_dir / f"{mod}.ts").write_text(git_show_rc(f"vendor/cosmokit/src/{mod}.ts"), encoding="utf-8")


class Plan015BinaryEdgeTest(unittest.TestCase):
    def test_v01_node_vs_fallback_base64_urlsafe_and_return_types(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh015-v01-") as td:
            tmp = pathlib.Path(td)
            out_dir = tmp / "cmp"
            proc = run_verify(["compare", "008", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(receipt["proof"]["a2r_dispatches"], 1)
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

            rc_dir = tmp / "rc"
            stage_rc_cosmokit(rc_dir)
            (rc_dir / "node_b64.ts").write_text(
                "import { Binary } from './types.ts'\n"
                "const tag = (v: unknown) => Object.prototype.toString.call(v).slice(8, -1)\n"
                "const cases = ['-_8=', '____', '+/8=', '////', '---___', 'ab!cd', 'AQ=A', '😀AQI=', 'AQ😀I=', 'AQI=']\n"
                "console.log(JSON.stringify(cases.map(s => { const v = Binary.fromBase64(s); return [s, tag(v), Binary.toHex(v)] })))\n",
                encoding="utf-8",
            )
            (rc_dir / "nobuf_b64.ts").write_text(
                "(globalThis as any).Buffer = undefined\n"
                "import { Binary } from './types.ts'\n"
                "const tag = (v: unknown) => Object.prototype.toString.call(v).slice(8, -1)\n"
                "const cases = ['+/8=', '////', 'AQI=', 'AQI', 'AQ', '', ' A Q\\nI = ', '-_8=', '____', 'AQ=A', 'AQI=extra', 'A', '!!!', '😀AQI=']\n"
                "console.log(JSON.stringify(cases.map(s => { try { const v = Binary.fromBase64(s); return [s, 'OK', tag(v), Binary.toHex(v)] } catch (e: any) { return [s, 'ERR', e.name, ''] } })))\n",
                encoding="utf-8",
            )

            ts_node = json.loads(
                subprocess.run(
                    ["node", "--experimental-transform-types", "node_b64.ts"],
                    cwd=str(rc_dir), capture_output=True, text=True, encoding="utf-8", check=True,
                ).stdout
            )
            ts_nobuf = json.loads(
                subprocess.run(
                    ["node", "--experimental-transform-types", "nobuf_b64.ts"],
                    cwd=str(rc_dir), capture_output=True, text=True, encoding="utf-8", check=True,
                ).stdout
            )

            pkg = tmp / "pkg"
            files = cosmokit_src_files()
            files["main.at"] = (
                "use index.Binary\n"
                "fn run_node(s Str) void {\n"
                "    var v = Binary.from_base64_with_env(s, true)\n"
                "    print(\"NODE|\" + v.to_string_tag() + \"|\" + Binary.to_hex(v))\n"
                "}\n"
                "fn run_fb(s Str) void {\n"
                "    try {\n"
                "        var v = Binary.from_base64_with_env(s, false)\n"
                "        print(\"FB|OK|\" + v.to_string_tag() + \"|\" + Binary.to_hex(v))\n"
                "    } catch e {\n"
                "        print(\"FB|ERR|InvalidCharacterError|\")\n"
                "    }\n"
                "}\n"
                "fn main() int {\n"
                "    var n_in = List<Str>.new()\n"
                "    n_in.push(\"-_8=\")\n"
                "    n_in.push(\"____\")\n"
                "    n_in.push(\"+/8=\")\n"
                "    n_in.push(\"////\")\n"
                "    n_in.push(\"---___\")\n"
                "    n_in.push(\"ab!cd\")\n"
                "    n_in.push(\"AQ=A\")\n"
                "    n_in.push(\"😀AQI=\")\n"
                "    n_in.push(\"AQ😀I=\")\n"
                "    n_in.push(\"AQI=\")\n"
                "    var i = 0\n"
                "    while i < n_in.len() { run_node(n_in.get(i).clone()); i = i + 1 }\n"
                "    var f_in = List<Str>.new()\n"
                "    f_in.push(\"+/8=\")\n"
                "    f_in.push(\"////\")\n"
                "    f_in.push(\"AQI=\")\n"
                "    f_in.push(\"AQI\")\n"
                "    f_in.push(\"AQ\")\n"
                "    f_in.push(\"\")\n"
                "    f_in.push(\" A Q\\nI = \")\n"
                "    f_in.push(\"-_8=\")\n"
                "    f_in.push(\"____\")\n"
                "    f_in.push(\"AQ=A\")\n"
                "    f_in.push(\"AQI=extra\")\n"
                "    f_in.push(\"A\")\n"
                "    f_in.push(\"!!!\")\n"
                "    f_in.push(\"😀AQI=\")\n"
                "    var j = 0\n"
                "    while j < f_in.len() { run_fb(f_in.get(j).clone()); j = j + 1 }\n"
                "    0\n"
                "}\n"
            )
            exe = compile_auto_binary(pkg, files)
            auto_run = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, encoding="utf-8", check=True)
            self.assertNotIn("trap:", auto_run.stdout)
            auto_node = [ln.split("|")[1:] for ln in auto_run.stdout.splitlines() if ln.startswith("NODE|")]
            auto_fb = [ln.split("|")[1:] for ln in auto_run.stdout.splitlines() if ln.startswith("FB|")]
            self.assertEqual(auto_node, [row[1:] for row in ts_node])
            self.assertEqual(auto_fb, [row[1:] for row in ts_nobuf])
            # Confirm `-_8=` is fbff under Node and InvalidCharacterError without Buffer
            self.assertEqual(auto_node[0], ["ArrayBuffer", "fbff"])
            self.assertEqual(auto_node[1], ["ArrayBuffer", "ffffff"])
            self.assertEqual(auto_fb[2], ["OK", "Uint8Array", "0102"])
            self.assertEqual(auto_fb[7], ["ERR", "InvalidCharacterError", ""])

    def test_v02_hex_node_vs_fallback_parseint_and_utf16_pairs(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh015-v02-") as td:
            tmp = pathlib.Path(td)
            rc_dir = tmp / "rc"
            stage_rc_cosmokit(rc_dir)
            hex_cases_js = "[' a-1+f', 'ff1z22', 'abc', '0x10', '0X10', '-f', '+f', ' f', '\\tf', '\\u00a0f', '\\ufeffa', 'a😀b', '😀a', '00😀ff', '-1', 'f-1', '1-f']"
            (rc_dir / "node_hex.ts").write_text(
                "import { Binary } from './types.ts'\n"
                "const tag = (v: unknown) => Object.prototype.toString.call(v).slice(8, -1)\n"
                f"const cases = {hex_cases_js}\n"
                "console.log(JSON.stringify(cases.map(s => { const v = Binary.fromHex(s); return [tag(v), Binary.toHex(v)] })))\n",
                encoding="utf-8",
            )
            (rc_dir / "nobuf_hex.ts").write_text(
                "(globalThis as any).Buffer = undefined\n"
                "import { Binary } from './types.ts'\n"
                "const tag = (v: unknown) => Object.prototype.toString.call(v).slice(8, -1)\n"
                f"const cases = {hex_cases_js}\n"
                "console.log(JSON.stringify(cases.map(s => { const v = Binary.fromHex(s); return [tag(v), Binary.toHex(v)] })))\n",
                encoding="utf-8",
            )

            ts_node = json.loads(
                subprocess.run(
                    ["node", "--experimental-transform-types", "node_hex.ts"],
                    cwd=str(rc_dir), capture_output=True, text=True, encoding="utf-8", check=True,
                ).stdout
            )
            ts_nobuf = json.loads(
                subprocess.run(
                    ["node", "--experimental-transform-types", "nobuf_hex.ts"],
                    cwd=str(rc_dir), capture_output=True, text=True, encoding="utf-8", check=True,
                ).stdout
            )

            pkg = tmp / "pkg"
            files = cosmokit_src_files()
            files["main.at"] = (
                "use index.Binary\n"
                "fn main() int {\n"
                "    var xs = List<Str>.new()\n"
                "    xs.push(\" a-1+f\")\n"
                "    xs.push(\"ff1z22\")\n"
                "    xs.push(\"abc\")\n"
                "    xs.push(\"0x10\")\n"
                "    xs.push(\"0X10\")\n"
                "    xs.push(\"-f\")\n"
                "    xs.push(\"+f\")\n"
                "    xs.push(\" f\")\n"
                "    xs.push(\"\\tf\")\n"
                "    xs.push(\"\\u{00a0}f\")\n"
                "    xs.push(\"\\u{feff}a\")\n"
                "    xs.push(\"a😀b\")\n"
                "    xs.push(\"😀a\")\n"
                "    xs.push(\"00😀ff\")\n"
                "    xs.push(\"-1\")\n"
                "    xs.push(\"f-1\")\n"
                "    xs.push(\"1-f\")\n"
                "    var i = 0\n"
                "    while i < xs.len() {\n"
                "        var vn = Binary.from_hex_with_env(xs.get(i).clone(), true)\n"
                "        var vf = Binary.from_hex_with_env(xs.get(i).clone(), false)\n"
                "        print(\"N|\" + vn.to_string_tag() + \"|\" + Binary.to_hex(vn))\n"
                "        print(\"F|\" + vf.to_string_tag() + \"|\" + Binary.to_hex(vf))\n"
                "        i = i + 1\n"
                "    }\n"
                "    0\n"
                "}\n"
            )
            exe = compile_auto_binary(pkg, files)
            auto_run = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, encoding="utf-8", check=True)
            self.assertNotIn("trap:", auto_run.stdout)
            auto_n = [ln.split("|")[1:] for ln in auto_run.stdout.splitlines() if ln.startswith("N|")]
            auto_f = [ln.split("|")[1:] for ln in auto_run.stdout.splitlines() if ln.startswith("F|")]
            self.assertEqual(auto_n, ts_node)
            self.assertEqual(auto_f, ts_nobuf)
            self.assertEqual(auto_f[0], ["ArrayBuffer", "0aff0f"])
            self.assertEqual(auto_f[1], ["ArrayBuffer", "ff0122"])
            self.assertEqual(auto_n[1], ["ArrayBuffer", "ff"])

    def test_v03_full_byte_roundtrip_views_mutation_and_is_overloads(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh015-v03-") as td:
            tmp = pathlib.Path(td)
            rc_dir = tmp / "rc"
            stage_rc_cosmokit(rc_dir)
            (rc_dir / "full.ts").write_text(
                "import { is, Binary, arrayBufferToBase64, base64ToArrayBuffer, arrayBufferToHex, hexToArrayBuffer } from './index.ts'\n"
                "const bytes = Array.from({ length: 256 }, (_, i) => i)\n"
                "const ab = new Uint8Array(bytes).buffer\n"
                "const b64N = arrayBufferToBase64(ab)\n"
                "const hexN = arrayBufferToHex(ab)\n"
                "const rtB64N = Binary.toHex(base64ToArrayBuffer(b64N))\n"
                "const rtHexN = Binary.toHex(hexToArrayBuffer(hexN))\n"
                "const u8 = new Uint8Array(ab, 12, 8)\n"
                "const sliced = Binary.fromSource(u8)\n"
                "new Uint8Array(ab)[13] = 200\n"
                "const isNum = is('Number')\n"
                "const isUndef2 = is('Undefined', undefined)\n"
                "const isNumUndef = isNum(undefined)\n"
                "const sab = new SharedArrayBuffer(4)\n"
                "new Uint8Array(sab).set([1, 2, 3, 4])\n"
                "const sameSab = Binary.fromSource(sab) === sab;\n"
                "(globalThis as any).Buffer = undefined;\n"
                "const b64F = Binary.toBase64(ab)\n"
                "const hexF = Binary.toHex(ab)\n"
                "const rtB64F = Binary.toHex(Binary.fromBase64(b64F))\n"
                "console.log(JSON.stringify({ b64N, hexN, rtB64N, rtHexN, slicedBeforeMut: Binary.toHex(sliced), isUndef2, isNumUndef, sameSab, b64F, hexF, rtB64F }))\n",
                encoding="utf-8",
            )
            ts_data = json.loads(
                subprocess.run(
                    ["node", "--experimental-transform-types", "full.ts"],
                    cwd=str(rc_dir), capture_output=True, text=True, encoding="utf-8", check=True,
                ).stdout
            )

            pkg = tmp / "pkg"
            files = cosmokit_src_files()
            files["main.at"] = (
                "use index.JsVal\n"
                "use index.Binary\n"
                "use index.is_type\n"
                "use index.is_pred\n"
                "use index.array_buffer_to_base64\n"
                "use index.base64_to_array_buffer\n"
                "use index.array_buffer_to_hex\n"
                "use index.hex_to_array_buffer\n"
                "fn bstr(b bool) Str {\n"
                "    if b {\n"
                "        return \"true\"\n"
                "    }\n"
                "    return \"false\"\n"
                "}\n"
                "fn main() int {\n"
                "    var bs = List<int>.new()\n"
                "    var i = 0\n"
                "    while i < 256 {\n"
                "        bs.push(i)\n"
                "        i = i + 1\n"
                "    }\n"
                "    var ab = JsVal.of_array_buffer(bs)\n"
                "    var b64N = array_buffer_to_base64(ab.share())\n"
                "    var hexN = array_buffer_to_hex(ab.share())\n"
                "    var rtB64N = Binary.to_hex(base64_to_array_buffer(b64N.clone()))\n"
                "    var rtHexN = Binary.to_hex(hex_to_array_buffer(hexN.clone()))\n"
                "    var u8_view = JsVal.of_view(\"Uint8Array\", ab.share(), 12, 8)\n"
                "    var sliced = Binary.from_source(u8_view.share())\n"
                "    ab.buffer_set_byte(13, 200)\n"
                "    var slicedAfter = Binary.to_hex(sliced)\n"
                "    var isNum = is_pred(\"Number\")\n"
                "    var isUndef2 = is_type(\"Undefined\", JsVal.of_undefined())\n"
                "    var isNumUndef = isNum(JsVal.of_undefined())\n"
                "    var sb = List<int>.new()\n"
                "    sb.push(1)\n"
                "    sb.push(2)\n"
                "    sb.push(3)\n"
                "    sb.push(4)\n"
                "    var sab = JsVal.of_shared_array_buffer(sb)\n"
                "    var sameSab = Binary.from_source(sab.share()).same_ref(sab.share())\n"
                "    var b64F = Binary.to_base64_with_env(ab.share(), false)\n"
                "    var hexF = Binary.to_hex_with_env(ab.share(), false)\n"
                "    var rtB64F = Binary.to_hex(Binary.from_base64_with_env(b64F.clone(), false))\n"
                "    var r1 = b64N + \"|\" + hexN + \"|\" + rtB64N + \"|\" + rtHexN\n"
                "    var r2 = slicedAfter + \"|\" + bstr(isUndef2) + \"|\" + bstr(isNumUndef) + \"|\" + bstr(sameSab)\n"
                "    var r3 = b64F + \"|\" + hexF + \"|\" + rtB64F\n"
                "    print(\"R=\" + r1 + \"|\" + r2 + \"|\" + r3)\n"
                "    0\n"
                "}\n"
            )
            exe = compile_auto_binary(pkg, files)
            auto_run = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, encoding="utf-8", check=True)
            self.assertNotIn("trap:", auto_run.stdout)
            parts = next(ln[2:] for ln in auto_run.stdout.splitlines() if ln.startswith("R=")).split("|")
            self.assertEqual(parts[0], ts_data["b64N"])
            self.assertEqual(parts[1], ts_data["hexN"])
            self.assertEqual(parts[2], ts_data["rtB64N"])
            self.assertEqual(parts[3], ts_data["rtHexN"])
            self.assertEqual(parts[4], ts_data["slicedBeforeMut"])
            self.assertEqual(parts[4], "0c0d0e0f10111213")
            self.assertEqual(parts[5], "true" if ts_data["isUndef2"] else "false")
            self.assertEqual(parts[6], "true" if ts_data["isNumUndef"] else "false")
            self.assertEqual(parts[7], "true" if ts_data["sameSab"] else "false")
            self.assertEqual(parts[8], ts_data["b64F"])
            self.assertEqual(parts[9], ts_data["hexF"])
            self.assertEqual(parts[10], ts_data["rtB64F"])

    def test_v04_negative_controls_urlsafe_env_merge_and_view_enlarge(self) -> None:
        mutations = [
            (
                "revert-urlsafe-base64",
                """fn base64_digit_val_node(cp int) int {
    var sv = base64_digit_val_strict(cp)
    if sv >= 0 {
        return sv
    }
    if cp == 45 {
        return 62
    }
    if cp == 95 {
        return 63
    }
    return -1
}""",
                """fn base64_digit_val_node(cp int) int {
    return base64_digit_val_strict(cp)
}""",
            ),
            (
                "merge-fallback-into-node-env",
                """    static fn from_hex_with_env(source Str, has_buffer bool) JsVal {
        if has_buffer {
            var bytes = decode_hex_node(source)
            return JsVal.of_array_buffer(bytes)
        }
        var bytes = decode_hex_fallback(source)
        return JsVal.of_array_buffer(bytes)
    }""",
                """    static fn from_hex_with_env(source Str, has_buffer bool) JsVal {
        var bytes = decode_hex_node(source)
        return JsVal.of_array_buffer(bytes)
    }""",
            ),
            (
                "enlarge-subview-from-source",
                """    static fn from_source(source JsVal) JsVal {
        if source.is_array_buffer_view() {
            var bytes = source.buffer_bytes()
            var backing = source.view_backing()
            if backing.is_shared_array_buffer() {
                return JsVal.of_shared_array_buffer(bytes)
            }
            return JsVal.of_array_buffer(bytes)
        }
        return source
    }""",
                """    static fn from_source(source JsVal) JsVal {
        if source.is_array_buffer_view() {
            return source.view_backing()
        }
        return source
    }""",
            ),
        ]
        for label, needle, replacement in mutations:
            with self.subTest(negative=label):
                with tempfile.TemporaryDirectory(prefix="dsh015-neg-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    types_path = root / "vendor" / "cosmokit" / "src" / "types.at"
                    src = types_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    types_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "008", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=f"{label} unexpectedly passed")
                    self.assertIn("divergence", proc.stderr)


if __name__ == "__main__":
    unittest.main()
