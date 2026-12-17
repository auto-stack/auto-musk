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


class Plan035BootUtilFsTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh035-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "035", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "035")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 1)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["035"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 48)

            # Purity & barrel-only imports across home-paths & atomic-write
            allowed_prefixes = ("cosmokit.index.", "cordis.index.", "schemastery.index.", "home_paths.index.", "atomic_write.index.")
            for rel in (
                "packages/util/home-paths/src/index.at",
                "packages/util/atomic-write/src/index.at",
                "packages/util/home-paths/tests/boot_util_fs.spec.at",
            ):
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

            # Neg 1: corrupt peer blob for atomic-write/src/index.ts in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "60e2c67b8cc31f591f76bf0f8781bb7f6ef2cbdc", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "035", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: corrupt test_blob for leaf 035 in dsh.lock
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    'test_blob = "1cbc3b3ad91f5a966c392199ea87571c0ccc9c1f"',
                    'test_blob = "' + ("0" * 40) + '"',
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "035", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("test blob mismatch", neg2.stderr)

            # Neg 3: cordis barrel bypass in packages/util/atomic-write/src/index.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            aw_file = iso3 / "packages" / "util" / "atomic-write" / "src" / "index.at"
            aw_file.write_text("use cordis.fiber.promise_resolve\n" + aw_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "035", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh035-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "035", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 53)
            expected_passed = 51 if sys.platform == "win32" else 53
            expected_pending = 2 if sys.platform == "win32" else 0
            self.assertEqual(receipt["vitest_pending_count"], expected_pending)
            self.assertEqual(len(receipt["vitest_cases"]), expected_passed)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["trace_steps_compared"], 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

    def test_03_negative_mutations_rejected(self) -> None:
        mutations: list[tuple[str, str, str, str]] = [
            (
                "mut1_expand_home_no_tilde",
                "packages/util/home-paths/src/index.at",
                '    if prefix == "~/" || prefix == "~\\\\" {',
                '    if prefix == "~/" {',
            ),
            (
                "mut2_canonicalize_skip_opendir",
                "packages/util/home-paths/src/index.at",
                "            if missing.len() > 0 {",
                "            if false && missing.len() > 0 {",
            ),
            (
                "mut3_claim_sha256_corrupt",
                "packages/util/atomic-write/src/index.at",
                '    var claim = lock_path.clone() + ".takeover-" + sha256_hex(record.clone()).slice(0, 16).to(Str)',
                '    var claim = lock_path.clone() + ".takeover-0000000000000000"',
            ),
            (
                "mut4_holder_exited_allow_self",
                "packages/util/atomic-write/src/index.at",
                "    if pid == _aw_pid {\n        return false\n    }",
                "    if pid == _aw_pid {\n        return true\n    }",
            ),
        ]
        with tempfile.TemporaryDirectory(prefix="dsh035-mut-") as td:
            for name, rel_path, old, new in mutations:
                iso = make_isolated_root(pathlib.Path(td) / name)
                target = iso / rel_path
                src = target.read_text(encoding="utf-8")
                self.assertIn(old, src, msg=f"mutation anchor missing for {name}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "035", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")

    def test_04_typeprobe_and_cross_pkg_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh035-ctrl-") as td:
            td_path = pathlib.Path(td)
            # 1. Negative TypeScript type-probe control (tsc must reject missing required `mode`)
            bad_probe = td_path / "bad-probe.ts"
            bad_probe.write_text(
                "import type { WriteFileAtomicOptions } from '@deepseek-ai/dsh-atomic-write'\n"
                "export const bad: WriteFileAtomicOptions = { dirMode: 0o700 }\n",
                encoding="utf-8",
            )
            tsconfig = td_path / "tsconfig.json"
            tsconfig.write_text(
                json.dumps(
                    {
                        "compilerOptions": {
                            "target": "ES2022",
                            "module": "NodeNext",
                            "moduleResolution": "NodeNext",
                            "strict": True,
                            "noEmit": True,
                            "skipLibCheck": True,
                            "baseUrl": str(DSH_REPO),
                            "paths": {
                                "@deepseek-ai/dsh-atomic-write": ["./packages/util/atomic-write/src"],
                                "@deepseek-ai/dsh-home-paths": ["./packages/util/home-paths/src"],
                                "@deepseek-ai/cordis": ["./vendor/cordis/src"],
                                "@deepseek-ai/cosmokit": ["./vendor/cosmokit/src"],
                                "@deepseek-ai/schemastery": ["./vendor/schemastery/src"],
                            },
                        },
                        "include": [str(bad_probe)],
                    }
                ),
                encoding="utf-8",
            )
            tsc_cmd = str(DSH_REPO / "node_modules" / ".bin" / ("tsc.cmd" if os.name == "nt" else "tsc"))
            neg_tsc = run_cmd([tsc_cmd, "-p", str(tsconfig)], cwd=DSH_REPO)
            self.assertNotEqual(neg_tsc.returncode, 0, msg="negative type probe unexpectedly type-checked")

            # 2. Cross-package Auto consumer control: positive + negative assertion
            consumer_dir = td_path / "consumer"
            for rel in [
                "vendor/cosmokit",
                "vendor/schemastery",
                "vendor/cordis",
                "packages/util/home-paths",
                "packages/util/atomic-write",
            ]:
                shutil.copytree(REPO_ROOT / rel, consumer_dir / rel)
            app = consumer_dir / "app"
            (app / "src").mkdir(parents=True)
            (app / "pac.at").write_text(
                'name: "boot-util-fs-consumer"\nversion: "0.1.0"\napi: "rust"\n\n'
                'dep "cosmokit" {\n    path: "../vendor/cosmokit"\n}\n'
                'dep "schemastery" {\n    path: "../vendor/schemastery"\n}\n'
                'dep "cordis" {\n    path: "../vendor/cordis"\n}\n'
                'dep "home_paths" {\n    path: "../packages/util/home-paths"\n}\n'
                'dep "atomic_write" {\n    path: "../packages/util/atomic-write"\n}\n',
                encoding="utf-8",
            )
            (app / "src" / "main.at").write_text(
                "use cosmokit.index.JsVal\n"
                "use cordis.index.promise_state\n"
                "use cordis.index.throw_plain_error\n"
                "use home_paths.index.expand_home_path\n"
                "use home_paths.index.dsh_home_display\n"
                "use atomic_write.index.WriteFileAtomicOptions\n"
                "use atomic_write.index.aw_mkdir\n"
                "use atomic_write.index.aw_pump\n"
                "use atomic_write.index.aw_read_file\n"
                "use atomic_write.index.reset_atomic_write_host\n"
                "use atomic_write.index.sha256_hex\n"
                "use atomic_write.index.write_file_atomic\n\n"
                "fn main() void {\n"
                "    var expanded = expand_home_path(\"~/.dsh\")\n"
                "    if dsh_home_display(\"/other\") != \"$DSH_HOME\" { throw_plain_error(\"AssertionError\", \"display\") }\n"
                "    if sha256_hex(\"abc\") != \"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\" { throw_plain_error(\"AssertionError\", \"sha256\") }\n"
                "    reset_atomic_write_host()\n"
                "    aw_mkdir(\"C:/tmp/c035\", true, 448)\n"
                "    var p = write_file_atomic(\"C:/tmp/c035/a.txt\", JsVal.of_str(expanded), WriteFileAtomicOptions { mode: 384, dir_mode: JsVal.of_undefined() })\n"
                "    aw_pump()\n"
                "    if promise_state(p) != 1 { throw_plain_error(\"AssertionError\", \"write\") }\n"
                "    if aw_read_file(\"C:/tmp/c035/a.txt\").as_str() == \"\" { throw_plain_error(\"AssertionError\", \"read\") }\n"
                "    print(\"CROSS_PKG_035_OK\")\n"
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
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "consumer035.exe")],
                cwd=app,
            )
            self.assertEqual(rc_bin.returncode, 0, msg=f"{rc_bin.stdout}\n{rc_bin.stderr}")
            rp = run_cmd([str(app / "consumer035.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn("CROSS_PKG_035_OK", rp.stdout)

            # Negative control: importing non-existent symbol from `atomic_write.index` fails compilation
            (app / "src" / "main.at").write_text(
                "use atomic_write.index.NonExistentAtomicWriteSymbol\nfn main() void {}\n",
                encoding="utf-8",
            )
            neg_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertNotEqual(neg_auto.returncode, 0)


if __name__ == "__main__":
    unittest.main()
