import json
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


class Plan001DequeVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive_397_manifests(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "001", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertTrue({"001", "002", "003", "004"}.issubset(graph["leaves"].keys()))
            self.assertEqual(sorted(graph["leaves"].keys()), sorted(lock_data["leaves"].keys()))
            self.assertEqual(graph["leaves"]["001"]["static_imports"], [])

    def test_v01_negative_wrong_commit_alpha_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-neg-commit-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(
                ["check-source", "001", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(out_dir)]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "8d117b749980fbc413b4ff1a549cbc920949fd2d",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")

            proc = run_verify(
                ["check-source", "001", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v01_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "packages" / "util" / "deque" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            self.assertIn("push_front", src)
            idx_path.write_text(src.replace("push_front", "removed_op"), encoding="utf-8")

            proc = run_verify(
                ["check-source", "001", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("push_front", proc.stderr)

    def test_v01_negative_failing_subprocess_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-neg-subproc-") as td:
            tmp = pathlib.Path(td)
            fake_bin = tmp / "fail_auto.cmd"
            fake_bin.write_text("@echo off\necho forced failure 1>&2\nexit /b 2\n", encoding="utf-8")
            proc = run_verify(
                [
                    "compare",
                    "001",
                    "--repo",
                    str(DSH_REPO),
                    "--auto-bin",
                    str(fake_bin),
                    "--out-dir",
                    str(tmp / "out"),
                ]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("failed", proc.stderr)

    def test_v02_v03_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "001", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(len(receipt["vitest_cases"]), 7)
            self.assertTrue(all(c["status"] == "passed" for c in receipt["vitest_cases"]))
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 8)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(len(receipt["binary_sha256"]), 64)

    def test_v04_negative_retained_reference_variant_fails(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-neg-ret-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "packages" / "util" / "deque" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            target = "        .buffer.set(idx, None)"
            self.assertIn(target, src)
            idx_path.write_text(src.replace(target, "        // negative control: retain removed slot"), encoding="utf-8")

            proc = run_verify(
                ["compare", "001", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertTrue(
                "Auto verify binary failed" in proc.stderr or "divergence" in proc.stderr,
                msg=f"expected execution/comparison failure, got:\n{proc.stderr}",
            )

    def test_v04_negative_strict_lt_compact_variant_fails(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh001-neg-cmp-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            idx_path = root / "packages" / "util" / "deque" / "src" / "index.at"
            src = idx_path.read_text(encoding="utf-8")
            target = "if cap > MIN_CAPACITY && .count <= cap / 4 {"
            self.assertIn(target, src)
            idx_path.write_text(src.replace(target, "if cap > MIN_CAPACITY && .count < cap / 4 {"), encoding="utf-8")

            proc = run_verify(
                ["compare", "001", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertTrue(
                "Auto verify binary failed" in proc.stderr or "divergence" in proc.stderr,
                msg=f"expected execution/comparison failure, got:\n{proc.stderr}",
            )


if __name__ == "__main__":
    unittest.main()
