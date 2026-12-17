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


class Plan036UtilValuesTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh036-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "036", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["plan_id"], "036")
            self.assertEqual(check["commit"], PINNED_COMMIT)
            self.assertEqual(len(check["peer_checks"]), 1)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["036"]["scc_deferred_sources"], [])
            self.assertGreaterEqual(check["covered_source_count"], 50)

            # Purity & barrel-only imports across packages/util/values
            allowed_prefixes = ("core.", "partial_json.", "cosmokit.index.", "schemastery.index.", "cordis.index.", "util_values.index.")
            for rel in (
                "packages/util/values/src/core.at",
                "packages/util/values/src/partial_json.at",
                "packages/util/values/src/index.at",
                "packages/util/values/tests/util_values.spec.at",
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

            # Neg 1: corrupt peer blob for packages/util/values/src/partial-json.ts in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "2fd6f7867eed136d7ca3ee558622c435995b4bd0", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd([sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "036", "--repo", str(DSH_REPO)], cwd=iso1)
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: corrupt test_blob for leaf 036 in dsh.lock
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            lock2 = iso2 / "upstream" / "dsh.lock"
            lock2.write_text(
                lock2.read_text(encoding="utf-8").replace(
                    'test_blob = "94116b4c89cdab45dafd0e5d880771e7d9c431f0"',
                    'test_blob = "' + ("0" * 40) + '"',
                ),
                encoding="utf-8",
            )
            neg2 = run_cmd([sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "036", "--repo", str(DSH_REPO)], cwd=iso2)
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("test blob mismatch", neg2.stderr)

            # Neg 3: cordis barrel bypass in packages/util/values/src/core.at
            iso3 = make_isolated_root(pathlib.Path(td) / "n3")
            core_file = iso3 / "packages" / "util" / "values" / "src" / "core.at"
            core_file.write_text("use cordis.utils.throw_plain_error\n" + core_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg3 = run_cmd([sys.executable, "-B", str(iso3 / "tools" / "dsh" / "verify.py"), "check-source", "036", "--repo", str(DSH_REPO)], cwd=iso3)
            self.assertNotEqual(neg3.returncode, 0)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh036-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "036", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["vitest_total_count"], 102)
            self.assertEqual(receipt["vitest_pending_count"], 0)
            self.assertEqual(len(receipt["vitest_cases"]), 102)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["trace_steps_compared"], 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)

    def test_03_negative_mutations_rejected(self) -> None:
        mutations: list[tuple[str, str, str, str]] = [
            (
                "mut1_allow_neg_zero_in_json_value",
                "packages/util/values/src/core.at",
                "} else if ct == JS_BOOL || ct == JS_STR || ct == JS_INT || ct == JS_FLOAT {",
                "} else if ct == JS_BOOL || ct == JS_STR || ct == JS_INT || ct == JS_FLOAT || ct == JS_NEG_ZERO {",
            ),
            (
                "mut2_freeze_abort_signal",
                "packages/util/values/src/core.at",
                "if !is_abort_signal_obj(node.share()) {",
                "if true {",
            ),
            (
                "mut3_partial_json_no_odd_backslash_escape",
                "packages/util/values/src/partial_json.at",
                "var odd_slashes = ((end - slash_start) % 2) == 1",
                "var odd_slashes = false",
            ),
            (
                "mut4_partial_json_skip_refresh_completion",
                "packages/util/values/src/partial_json.at",
                "if has_completions {",
                "if false && has_completions {",
            ),
        ]
        with tempfile.TemporaryDirectory(prefix="dsh036-mut-") as td:
            for name, rel_path, old, new in mutations:
                iso = make_isolated_root(pathlib.Path(td) / name)
                target = iso / rel_path
                src = target.read_text(encoding="utf-8")
                self.assertIn(old, src, msg=f"mutation anchor missing for {name}")
                target.write_text(src.replace(old, new, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "036", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")

    def test_04_typeprobe_and_cross_pkg_controls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh036-ctrl-") as td:
            td_path = pathlib.Path(td)
            # 1. Negative TypeScript type-probe control (tsc must reject invalid LengthReadOptions.step type)
            bad_probe = td_path / "bad-probe.ts"
            bad_probe.write_text(
                "import type { LengthReadOptions } from '@deepseek-ai/dsh-util-values'\n"
                "export const bad: LengthReadOptions = { step: '4' }\n",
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
                                "@deepseek-ai/dsh-util-values": ["./packages/util/values/src"],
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
                "packages/util/values",
            ]:
                shutil.copytree(REPO_ROOT / rel, consumer_dir / rel)
            app = consumer_dir / "app"
            (app / "src").mkdir(parents=True)
            (app / "pac.at").write_text(
                'name: "util-values-consumer"\nversion: "0.1.0"\napi: "rust"\n\n'
                'dep "cosmokit" {\n    path: "../vendor/cosmokit"\n}\n'
                'dep "schemastery" {\n    path: "../vendor/schemastery"\n}\n'
                'dep "cordis" {\n    path: "../vendor/cordis"\n}\n'
                'dep "util_values" {\n    path: "../packages/util/values"\n}\n',
                encoding="utf-8",
            )
            (app / "src" / "main.at").write_text(
                "use cosmokit.index.JsVal\n"
                "use cordis.index.throw_plain_error\n"
                "use util_values.index.PartialArguments\n"
                "use util_values.index.WeakMapWithValues\n"
                "use util_values.index.is_json_value\n\n"
                "fn main() void {\n"
                "    var pa = PartialArguments.from_text(\"{\\\"cmd\\\":\\\"ls\\\"}\")\n"
                "    if pa.text(\"cmd\").as_str() != \"ls\" { throw_plain_error(\"AssertionError\", \"partial text\") }\n"
                "    if !is_json_value(JsVal.of_int(42)) { throw_plain_error(\"AssertionError\", \"is_json_value\") }\n"
                "    var wm = WeakMapWithValues.new()\n"
                "    var k = JsVal.of_object()\n"
                "    var _u = wm.set(k.share(), JsVal.of_str(\"ok\"))\n"
                "    if wm.get(k).as_str() != \"ok\" { throw_plain_error(\"AssertionError\", \"wm\") }\n"
                "    print(\"CROSS_PKG_036_OK\")\n"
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
                ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "consumer036.exe")],
                cwd=app,
            )
            self.assertEqual(rc_bin.returncode, 0, msg=f"{rc_bin.stdout}\n{rc_bin.stderr}")
            rp = run_cmd([str(app / "consumer036.exe")], cwd=app)
            self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
            self.assertIn("CROSS_PKG_036_OK", rp.stdout)

            # Negative control: importing non-existent symbol from `util_values.index` fails compilation
            (app / "src" / "main.at").write_text(
                "use util_values.index.NonExistentValuesSymbol\nfn main() void {}\n",
                encoding="utf-8",
            )
            neg_auto = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=aenv)
            self.assertNotEqual(neg_auto.returncode, 0)


if __name__ == "__main__":
    unittest.main()
