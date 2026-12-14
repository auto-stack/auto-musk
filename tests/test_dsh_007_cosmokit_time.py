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


class Plan007CosmokitTimeVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive_zero_runtime_imports(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh007-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "007", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(graph["leaves"]["007"]["static_imports"], [])
            self.assertEqual(graph["leaves"]["007"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh007-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "007", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_source_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh007-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "6f9065493e56e8a5592704858a51a5d25f605a88",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "007", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v04_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh007-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            time_path = root / "vendor" / "cosmokit" / "src" / "time.at"
            src = time_path.read_text(encoding="utf-8")
            self.assertIn("from_date_number", src)
            time_path.write_text(src.replace("from_date_number", "removed_fdn"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "007", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("from_date_number", proc.stderr)

    def test_v01_to_v04_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh007-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "007", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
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

    def test_v01_process_restart_resets_timezone_offset(self) -> None:
        self.assertTrue(AUTO_BIN.is_file(), f"missing auto binary: {AUTO_BIN}")
        with tempfile.TemporaryDirectory(prefix="dsh007-restart-") as td:
            pkg = pathlib.Path(td) / "pkg"
            (pkg / "src").mkdir(parents=True, exist_ok=True)
            (pkg / "pac.at").write_text('name: "tz-restart"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
            (pkg / "src" / "time.at").write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "src" / "time.at").read_bytes())
            (pkg / "src" / "main.at").write_text(
                """use time.get_timezone_offset
use time.set_timezone_offset
use time.wall_tz_offset_min

fn main() int {
    var init_tz = get_timezone_offset()
    var os_tz = wall_tz_offset_min()
    set_timezone_offset(195)
    var after_tz = get_timezone_offset()
    print(init_tz.to(Str) + "|" + os_tz.to(Str) + "|" + after_tz.to(Str))
    0
}
""",
                encoding="utf-8",
            )
            env = dict(os.environ)
            env["AUTO_ACE_RUST"] = "ace"
            codegen = subprocess.run([str(AUTO_BIN), "rust", "src/main.at"], cwd=str(pkg), env=env, capture_output=True, text=True)
            self.assertEqual(codegen.returncode, 0, msg=f"{codegen.stdout}\n{codegen.stderr}")
            exe = pkg / ("tz-restart.exe" if os.name == "nt" else "tz-restart")
            rustc = subprocess.run(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe)], cwd=str(pkg), capture_output=True, text=True)
            self.assertEqual(rustc.returncode, 0, msg=f"{rustc.stdout}\n{rustc.stderr}")
            run1 = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, check=True)
            run2 = subprocess.run([str(exe)], cwd=str(pkg), capture_output=True, text=True, check=True)
            line1 = run1.stdout.splitlines()[0].strip()
            line2 = run2.stdout.splitlines()[0].strip()
            self.assertEqual(line1, line2)
            init_s, os_s, after_s = line1.split("|")
            self.assertEqual(init_s, os_s)
            self.assertEqual(after_s, "195")

    def test_v04_auto_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "truncate-date-number-toward-zero",
                """    var adj_ms i64 = date.ms - eff_offset.to(i64) * minute
    var days i64 = floor_div_i64(adj_ms, day)
    return DateNumber.of(days.to(int))""",
                """    var adj_ms i64 = date.ms - eff_offset.to(i64) * minute
    var days i64 = adj_ms / day
    return DateNumber.of(days.to(int))""",
            ),
            (
                "round-negative-half-away-from-zero",
                """fn js_round_f64(x f64) i64 {
    return js_floor_f64(x + 0.5d)
}""",
                """fn js_round_f64(x f64) i64 {
    if x < 0.0d {
        return 0i64 - js_floor_f64((0.0d - x) + 0.5d)
    }
    return js_floor_f64(x + 0.5d)
}""",
            ),
            (
                "global-replace-in-template",
                """fn replace_first(source Str, needle Str, replacement Str) Str {
    var sn = source.len()
    var nn = needle.len()
    if nn == 0 || nn > sn {
        return source
    }
    var i = 0
    while i + nn <= sn {
        if match_literal(source, i, needle) {
            return source.slice(0, i).to(Str) + replacement + source.slice(i + nn, sn).to(Str)
        }
        i = i + 1
    }
    return source
}""",
                """fn replace_first(source Str, needle Str, replacement Str) Str {
    var cur = source
    var nn = needle.len()
    if nn == 0 {
        return cur
    }
    var i = 0
    while i + nn <= cur.len() {
        if match_literal(cur, i, needle) {
            cur = cur.slice(0, i).to(Str) + replacement + cur.slice(i + nn, cur.len()).to(Str)
            i = i + replacement.len()
        } else {
            i = i + 1
        }
    }
    return cur
}""",
            ),
        ]
        for label, needle, replacement in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh007-mut-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    time_path = root / "vendor" / "cosmokit" / "src" / "time.at"
                    src = time_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    time_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "007", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stderr)
                    self.assertIn("divergence", proc.stderr)


if __name__ == "__main__":
    unittest.main()
