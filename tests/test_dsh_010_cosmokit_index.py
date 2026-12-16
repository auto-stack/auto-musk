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


class Plan010CosmokitIndexVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive_and_barrel_graph(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh010-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "010", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "b6b7144168ae62cf1242fe051baa4ba35babcaa7")
            self.assertEqual(len(check["checked_symbols"]), 41)
            self.assertEqual(
                graph["leaves"]["010"]["static_imports"],
                [
                    {"kind": "runtime", "specifier": "./array.ts"},
                    {"kind": "runtime", "specifier": "./types.ts"},
                    {"kind": "runtime", "specifier": "./misc.ts"},
                    {"kind": "runtime", "specifier": "./string.ts"},
                    {"kind": "runtime", "specifier": "./time.ts"},
                    {"kind": "runtime", "specifier": "./volatile.ts"},
                ],
            )
            self.assertEqual(graph["leaves"]["010"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_barrel_tampering_rejected(self) -> None:
        idx_rel = pathlib.Path("vendor") / "cosmokit" / "src" / "index.at"
        cases = [
            ("missing-reexport", "pub use string.param_case as hyphenate\n", ""),
            ("comment-only", "pub use string.param_case as hyphenate\n", "// pub use string.param_case as hyphenate\n"),
            ("wrong-module-binding", "pub use string.param_case as hyphenate\n", "pub use misc.param_case as hyphenate\n"),
            ("wrapper-instead-of-alias", "pub use string.param_case as hyphenate\n", "pub use string.hyphenate\n"),
            ("shadowing-local-pub-fn", "pub use string.param_case as hyphenate\n", "pub fn hyphenate(s Str) Str { return s }\n"),
        ]
        for label, needle, replacement in cases:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh010-neg-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    idx_path = root / idx_rel
                    src = idx_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    idx_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["check-source", "010", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stdout)

        with tempfile.TemporaryDirectory(prefix="dsh010-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "010", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_to_v04_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh010-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "010", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["ts_driver"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertEqual(receipt["ts_node_flags"], ["--experimental-transform-types"])
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 4)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(receipt["proof"]["a2r_dispatches"], 1)
            self.assertEqual(receipt["proof"]["legacy_dispatches"], 0)
            self.assertGreaterEqual(len(receipt["binary_sha256"]), 64)

    def test_v03_native_heap_lifecycle_and_positive_leak_control(self) -> None:
        self.assertTrue(AUTO_BIN.is_file(), f"missing auto binary: {AUTO_BIN}")
        with tempfile.TemporaryDirectory(prefix="dsh010-gc-") as td:
            pkg = pathlib.Path(td) / "pkg"
            (pkg / "src").mkdir(parents=True, exist_ok=True)
            (pkg / "pac.at").write_text('name: "cosmokit-gc-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
            for mod_name in ("misc.at", "volatile.at", "array.at", "string.at", "time.at", "types.at", "index.at"):
                (pkg / "src" / mod_name).write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "src" / mod_name).read_bytes())
            for cons_name in ("consumer_cordis_logger.at", "consumer_loader_schema.at"):
                (pkg / "src" / cons_name).write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "tests" / cons_name).read_bytes())
            (pkg / "src" / "main.at").write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "tests" / "index.spec.at").read_bytes())

            env = dict(os.environ)
            env["AUTO_ACE_RUST"] = "ace"
            codegen = subprocess.run([str(AUTO_BIN), "rust", "src/main.at"], cwd=str(pkg), env=env, capture_output=True, text=True)
            self.assertEqual(codegen.returncode, 0, msg=f"{codegen.stdout}\n{codegen.stderr}")
            exe = pkg / ("cosmokit-gc-probe.exe" if os.name == "nt" else "cosmokit-gc-probe")
            rustc = subprocess.run(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe)], cwd=str(pkg), capture_output=True, text=True)
            self.assertEqual(rustc.returncode, 0, msg=f"{rustc.stdout}\n{rustc.stderr}")
            run_proc = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, check=True)

            metrics_line = next(
                (ln for ln in run_proc.stdout.splitlines() if ln.startswith("LIFECYCLE_METRICS|")),
                None,
            )
            self.assertIsNotNone(metrics_line, msg=f"missing LIFECYCLE_METRICS line in:\n{run_proc.stdout}")
            metrics = json.loads(metrics_line.split("|", 1)[1])
            base_live = metrics["baseline_live"]
            self.assertGreater(base_live, 0)
            self.assertEqual(metrics["live_rounds"], [base_live, base_live, base_live])
            slots = metrics["slots"]
            # slots[0] follows the 200-graph warmup; rounds 1..3 each allocate 1000
            # graphs so slots stabilize at the round-1 high-water mark (slots[1]).
            self.assertEqual(len(slots), 4)
            self.assertEqual(len(set(slots[1:])), 1, msg=f"slots grew across GC rounds: {slots}")
            self.assertLess(slots[-1], metrics["total_allocs"])
            self.assertTrue(all(r > 0 for r in metrics["reclaimed"]))
            self.assertTrue(all(f > 0 for f in metrics["reusable"]))
            self.assertGreater(metrics["total_reclaimed"], 3000)
            leak = metrics["leak_live"]
            self.assertGreater(leak[0], base_live)
            self.assertGreater(leak[1], leak[0])
            self.assertGreater(leak[2], leak[1])
            self.assertEqual(metrics["post_cleanup_live"], base_live)
            self.assertTrue(metrics["accounting_ok"])
            self.assertTrue(metrics["flat_live"])
            self.assertTrue(metrics["slots_reused"])
            self.assertGreaterEqual(metrics["gc_runs"], 8)

    def test_v04_r2a_completeness_no_double_count_and_vitest_ledger(self) -> None:
        lock = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
        leaves = lock["leaves"]
        expected_ids = {f"{i:03d}" for i in range(1, 11)}
        self.assertTrue(expected_ids.issubset(leaves.keys()), msg=f"missing baseline leaves: {expected_ids - set(leaves.keys())}")
        cosmokit_sources = {
            leaf["source"]
            for leaf in leaves.values()
            if leaf["source"].startswith("vendor/cosmokit/src/")
        }
        self.assertEqual(
            cosmokit_sources,
            {
                "vendor/cosmokit/src/misc.ts",
                "vendor/cosmokit/src/volatile.ts",
                "vendor/cosmokit/src/array.ts",
                "vendor/cosmokit/src/string.ts",
                "vendor/cosmokit/src/time.ts",
                "vendor/cosmokit/src/types.ts",
                "vendor/cosmokit/src/index.ts",
            },
        )
        # 008 and 009 both target types.ts without inflating unique source file count.
        self.assertEqual(leaves["008"]["source"], "vendor/cosmokit/src/types.ts")
        self.assertEqual(leaves["009"]["source"], "vendor/cosmokit/src/types.ts")
        types_map = tomllib.loads((REPO_ROOT / "upstream" / "maps" / "vendor" / "cosmokit" / "src" / "types.toml").read_text(encoding="utf-8"))
        va = types_map["vitest_attribution"]
        self.assertEqual(va["total_tests"], 17)
        covered = sum(len(v) for k, v in va.items() if k.startswith("plan_") and k.endswith("_tests"))
        self.assertEqual(covered + va["remaining_upstream_tests"], 17)

        for pid in [f"{i:03d}" for i in range(1, 11)]:
            with tempfile.TemporaryDirectory(prefix=f"dsh010-chk-{pid}-") as td:
                proc = run_verify(["check-source", pid, "--repo", str(DSH_REPO), "--out-dir", str(pathlib.Path(td) / "out")])
                self.assertEqual(proc.returncode, 0, msg=f"plan {pid} check-source failed:\n{proc.stderr}")


if __name__ == "__main__":
    unittest.main()
