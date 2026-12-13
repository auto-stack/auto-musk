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
DEFAULT_AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")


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
    return root


def compile_auto_package(tmp: pathlib.Path, main_source: str) -> subprocess.CompletedProcess[str]:
    pkg_dir = tmp / "pkg"
    src_dir = pkg_dir / "src"
    src_dir.mkdir(parents=True, exist_ok=True)
    (pkg_dir / "pac.at").write_text('name: "dsh-error-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
    (src_dir / "error.at").write_bytes((REPO_ROOT / "packages" / "util" / "error" / "src" / "index.at").read_bytes())
    (src_dir / "reexport_consumer.at").write_bytes(
        (REPO_ROOT / "packages" / "util" / "error" / "tests" / "reexport_consumer.at").read_bytes()
    )
    (src_dir / "main.at").write_text(main_source, encoding="utf-8")
    env = dict(os.environ)
    env["AUTO_ACE_RUST"] = "ace"
    env["AUTO_ACE_RUST_PROOF"] = str(tmp / "proof.json")
    return subprocess.run(
        [str(DEFAULT_AUTO_BIN), "rust", "src/main.at"],
        cwd=str(pkg_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan002HarnessErrorVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "002", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(graph["leaves"]["002"]["static_imports"], [])
            self.assertEqual(graph["leaves"]["002"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_alpha_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "002", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "dac2a1b412ef58c201fe107b6a08514f53be4ac7",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "002", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v01_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "packages" / "util" / "error" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("derived", src)
            idx_path.write_text(src.replace("derived", "removed_ctor"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "002", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("derived", proc.stderr)

    def test_v02_v03_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "002", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(len(receipt["vitest_cases"]), 2)
            self.assertTrue(all(c["status"] == "passed" for c in receipt["vitest_cases"]))
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 5)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(len(receipt["binary_sha256"]), 64)

    def test_v04_readonly_code_legal_read_and_compile_time_write_rejection(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-ro-ok-") as td:
            ok_proc = compile_auto_package(
                pathlib.Path(td),
                """
use error.HarnessError
use reexport_consumer.HarnessError as ReHarnessError
use reexport_consumer.read_reexported_code

fn main() int {
    var e ReHarnessError = HarnessError.new_simple("failed", "FAILED")
    var c1 = e.code.clone()
    var c2 = read_reexported_code(e)
    print(c1 + "|" + c2)
    return 0
}
""",
            )
            self.assertEqual(ok_proc.returncode, 0, msg=f"{ok_proc.stdout}\n{ok_proc.stderr}")

        with tempfile.TemporaryDirectory(prefix="dsh002-ro-fail-") as td:
            bad_proc = compile_auto_package(
                pathlib.Path(td),
                """
use error.HarnessError

fn main() int {
    var e = HarnessError.new_simple("failed", "FAILED")
    e.code = "MUTATED"
    return 0
}
""",
            )
            combined = bad_proc.stdout + "\n" + bad_proc.stderr
            self.assertNotEqual(bad_proc.returncode, 0)
            self.assertIn("source.immutable-field", combined)

    def test_v04_negative_derived_name_hardcoded_fails(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-neg-name-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "packages" / "util" / "error" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            target = 'name: type_name.clone(),'
            self.assertIn(target, src)
            idx_path.write_text(src.replace(target, 'name: "HarnessError",'), encoding="utf-8")
            proc = run_verify(
                ["compare", "002", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertTrue("Auto verify binary failed" in proc.stderr or "divergence" in proc.stderr)

    def test_v04_negative_cause_stringified_fails(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-neg-cause-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "packages" / "util" / "error" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            target = "    static fn with_error(err ErrorLike) ErrorOptions {"
            self.assertIn(target, src)
            replacement = (
                "    static fn with_error(err ErrorLike) ErrorOptions {\n"
                "        var str_cause dynamic = err.message()\n"
                "        return ErrorOptions { has_cause: true, cause_kind: CAUSE_STR, cause: str_cause }\n"
                "    }\n"
                "    static fn _unused_with_error(err ErrorLike) ErrorOptions {"
            )
            idx_path.write_text(src.replace(target, replacement), encoding="utf-8")
            proc = run_verify(
                ["compare", "002", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertTrue("Auto verify binary failed" in proc.stderr or "divergence" in proc.stderr)

    def test_v04_negative_swapped_constructor_params_fails(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh002-neg-swap-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "packages" / "util" / "error" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            target = "    static fn new(message Str, code Str, options ErrorOptions) HarnessError {"
            self.assertIn(target, src)
            idx_path.write_text(
                src.replace(target, "    static fn new(code Str, message Str, options ErrorOptions) HarnessError {"),
                encoding="utf-8",
            )
            proc = run_verify(
                ["compare", "002", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertTrue("Auto verify binary failed" in proc.stderr or "divergence" in proc.stderr)


if __name__ == "__main__":
    unittest.main()
