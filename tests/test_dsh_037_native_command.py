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
    shutil.copytree(REPO_ROOT / "packages", root / "packages")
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


class Plan037NativeCommandTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh037-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "037", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "037")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 8)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["037"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 59)

            allowed_prefixes = (
                "types.",
                "host_environment.",
                "runner.",
                "path_opener.",
                "desktop_entry.",
                "file_applications_linux.",
                "file_applications_windows.",
                "file_applications.",
                "cosmokit.index.",
                "schemastery.index.",
                "cordis.index.",
                "native_command.",
            )
            src_rels = (
                "packages/util/native-command/src/types.at",
                "packages/util/native-command/src/host_environment.at",
                "packages/util/native-command/src/runner.at",
                "packages/util/native-command/src/path_opener.at",
                "packages/util/native-command/src/desktop_entry.at",
                "packages/util/native-command/src/file_applications_linux.at",
                "packages/util/native-command/src/file_applications_windows.at",
                "packages/util/native-command/src/file_applications.at",
                "packages/util/native-command/src/index.at",
                "packages/util/native-command/tests/native_command.spec.at",
            )
            for rel in src_rels:
                txt = (REPO_ROOT / rel).read_text(encoding="utf-8")
                self.assertNotIn("use.rs", txt, msg=rel)
                self.assertNotIn('extern "C"', txt, msg=rel)
                for line in txt.splitlines():
                    stripped = line.strip()
                    if stripped.startswith("use "):
                        self.assertTrue(
                            stripped[4:].startswith(allowed_prefixes),
                            msg=f"disallowed non-barrel import in {rel}: {stripped}",
                        )

            # Neg 1: corrupt peer blob for path-opener.ts in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "abd9bcba4205fb6c48a3635d57c1941890fba4e2", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "037", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: corrupt test_blob for leaf 037 in dsh.lock
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    "2ee85acc9b3a071ccc557f232bfa1a7a9a5cb463", "0" * 40
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "037", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("test blob mismatch", neg2.stderr)

            # Neg 3: cordis barrel bypass in packages/util/native-command/src/path_opener.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            po_file = iso3 / "packages" / "util" / "native-command" / "src" / "path_opener.at"
            po_file.write_text("use cordis.utils.throw_plain_error\n" + po_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "037", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh037-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "037", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 96)
            expected_passed = 96 if sys.platform == "linux" else 95
            expected_pending = 0 if sys.platform == "linux" else 1
            self.assertEqual(len(receipt["vitest_cases"]), expected_passed)
            self.assertEqual(receipt["vitest_pending_count"], expected_pending)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["trace_steps_compared"], 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

    def test_03_negative_mutations_rejected(self) -> None:
        mutations: list[tuple[str, str, str, str]] = [
            (
                "mut1_explorer_skip_comma_encoding",
                "packages/util/native-command/src/path_opener.at",
                "if c == 38 || c == 43 || c == 36 || c == 59 || c == 64 || c == 58 {",
                "if c == 44 || c == 38 || c == 43 || c == 36 || c == 59 || c == 64 || c == 58 {",
            ),
            (
                "mut2_explorer_exit1_ignores_abort",
                "packages/util/native-command/src/path_opener.at",
                "nc_throw_if_aborted(signal)\n    if caught.tag() == JS_OBJECT",
                "if caught.tag() == JS_OBJECT",
            ),
            (
                "mut3_types_allow_javascript_icon_url",
                "packages/util/native-command/src/types.at",
                "var valid_icon = ic_t == JS_NULL || (ic_t == JS_STR && is_valid_icon_data_url(icon_v.as_str()))",
                "var valid_icon = ic_t == JS_NULL || ic_t == JS_STR",
            ),
            (
                "mut4_mac_dedupe_prefer_non_default_higher_version",
                "packages/util/native-command/src/file_applications.at",
                "var held_def = held.prop_own_value(JsKey.str(\"default\")).as_bool()\n                if !held_def {",
                "var held_def = held.prop_own_value(JsKey.str(\"default\")).as_bool()\n                if true {",
            ),
        ]
        with tempfile.TemporaryDirectory(prefix="dsh037-mut-") as td:
            for name, rel_path, old, new in mutations:
                iso = make_isolated_root(pathlib.Path(td) / name)
                target = iso / rel_path
                src = target.read_text(encoding="utf-8")
                self.assertIn(old, src, msg=f"mutation anchor missing for {name}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "037", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")

    def test_04_typeprobe_and_cross_pkg_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh037-ctrl-") as td:
            td_path = pathlib.Path(td)
            # 1. Negative TypeScript type-probe control
            bad_probe = td_path / "bad-probe.ts"
            bad_probe.write_text(
                "import type { NativeFileManager } from '@deepseek-ai/dsh-native-command'\n"
                "export const bad: NativeFileManager = 'xdg'\n",
                encoding="utf-8",
            )
            tsconfig = {
                "extends": str((DSH_REPO / "tsconfig.base.json").resolve()).replace("\\", "/"),
                "compilerOptions": {
                    "noEmit": True,
                    "strict": True,
                    "composite": False,
                    "incremental": False,
                    "types": ["node"],
                    "paths": {
                        "@deepseek-ai/dsh-native-command": [
                            str((DSH_REPO / "packages/util/native-command/src/index.ts").resolve()).replace("\\", "/")
                        ],
                    },
                },
                "files": [str(bad_probe).replace("\\", "/")],
            }
            tp_cfg = td_path / "tsconfig.bad.json"
            tp_cfg.write_text(json.dumps(tsconfig), encoding="utf-8")
            tsc_res = run_cmd(["node", str(DSH_REPO / "node_modules" / "typescript" / "bin" / "tsc"), "-p", str(tp_cfg)], cwd=td_path)
            self.assertNotEqual(tsc_res.returncode, 0, msg="negative type probe should fail tsc")

            # 2. Positive & negative Auto cross-package consumption via `native_command.index.*`
            iso = make_isolated_root(td_path / "iso")
            app = td_path / "consumer-app"
            (app / "src").mkdir(parents=True, exist_ok=True)
            rel_cosmokit = os.path.relpath(iso / "vendor" / "cosmokit", app).replace("\\", "/")
            rel_schemastery = os.path.relpath(iso / "vendor" / "schemastery", app).replace("\\", "/")
            rel_cordis = os.path.relpath(iso / "vendor" / "cordis", app).replace("\\", "/")
            rel_nc = os.path.relpath(iso / "packages" / "util" / "native-command", app).replace("\\", "/")
            (app / "pac.at").write_text(
                'name: "consumer037"\nversion: "0.1.0"\napi: "rust"\n\n'
                f'dep "cosmokit" {{\n    path: "{rel_cosmokit}"\n}}\n'
                f'dep "schemastery" {{\n    path: "{rel_schemastery}"\n}}\n'
                f'dep "cordis" {{\n    path: "{rel_cordis}"\n}}\n'
                f'dep "native_command" {{\n    path: "{rel_nc}"\n}}\n',
                encoding="utf-8",
            )
            (app / "src" / "main.at").write_text(
                "use cosmokit.index.JsKey\n"
                "use cosmokit.index.JsVal\n"
                "use cordis.index.throw_plain_error\n"
                "use native_command.index.is_wsl\n"
                "use native_command.index.can_open_native_path\n"
                "use native_command.index.native_file_manager\n"
                "use native_command.index.desktop_entry_fields\n\n"
                "fn main() void {\n"
                "    var f = JsVal.of_object()\n"
                "    f.set_str(\"platform\", JsVal.of_str(\"linux\"))\n"
                "    var e = JsVal.of_object()\n"
                "    e.set_str(\"WSL_DISTRO_NAME\", JsVal.of_str(\"Ubuntu\"))\n"
                "    f.set_str(\"env\", e)\n"
                "    if !is_wsl(f.share()) { throw_plain_error(\"AssertionError\", \"is_wsl\") }\n"
                "    if !can_open_native_path(f.share()) { throw_plain_error(\"AssertionError\", \"can_open\") }\n"
                "    if native_file_manager(f).as_str() != \"explorer\" { throw_plain_error(\"AssertionError\", \"mgr\") }\n"
                "    var de = desktop_entry_fields(\"[Desktop Entry]\\nName=TestApp\\n\")\n"
                "    if de.prop_own_value(JsKey.str(\"Name\")).as_str() != \"TestApp\" { throw_plain_error(\"AssertionError\", \"de\") }\n"
                "    print(\"CROSS_PKG_037_OK\")\n"
                "}\n",
                encoding="utf-8",
            )
            proof_path = td_path / "a2r-proof.json"
            aenv = dict(os.environ)
            aenv["AUTO_ACE_RUST"] = "ace"
            aenv["AUTO_ACE_RUST_PROOF"] = str(proof_path)
            arun = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertEqual(arun.returncode, 0, msg=f"{arun.stdout}\n{arun.stderr}")
            cproof = json.loads(proof_path.read_text(encoding="utf-8"))
            self.assertEqual(cproof.get("engine"), "a2r")
            self.assertEqual(cproof.get("legacy_dispatches"), 0)
            rc_bin = run_cmd(
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "consumer037.exe")],
                cwd=app,
            )
            self.assertEqual(rc_bin.returncode, 0, msg=f"{rc_bin.stdout}\n{rc_bin.stderr}")
            rp = run_cmd([str(app / "consumer037.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn("CROSS_PKG_037_OK", rp.stdout)

            # Negative control: importing non-existent symbol fails
            (app / "src" / "main.at").write_text(
                "use native_command.index.NonExistentNativeCommandSymbol\nfn main() void {}\n",
                encoding="utf-8",
            )
            neg_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertNotEqual(neg_auto.returncode, 0)


if __name__ == "__main__":
    unittest.main()
