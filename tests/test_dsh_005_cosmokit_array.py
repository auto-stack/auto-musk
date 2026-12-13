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


class Plan005CosmokitArrayVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive_with_misc_edge(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh005-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "005", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(
                graph["leaves"]["005"]["static_imports"],
                [{"kind": "runtime", "specifier": "./misc.ts"}],
            )
            self.assertEqual(graph["leaves"]["005"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh005-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "005", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_source_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh005-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "18ed5e407fe6932b2ca9eb2267d63deffca3a8cf",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "005", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v04_negative_tampered_misc_dependency_source_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh005-neg-dep-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            target = 'source = "vendor/cosmokit/src/misc.ts"'
            self.assertIn(target, lock_text)
            lock_path.write_text(lock_text.replace(target, 'source = "vendor/cosmokit/src/wrong_misc.ts"', 1), encoding="utf-8")
            proc = run_verify(
                ["check-source", "005", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_v01_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh005-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            arr_path = root / "vendor" / "cosmokit" / "src" / "array.at"
            src = arr_path.read_text(encoding="utf-8")
            self.assertIn("deduplicate", src)
            arr_path.write_text(src.replace("deduplicate", "removed_dedup"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "005", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("deduplicate", proc.stderr)

    def test_v01_to_v04_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh005-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "005", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 4)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(len(receipt["binary_sha256"]), 64)

    def test_v04_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "remove-deletes-all-occurrences",
                """    var idx = arr_index_of_strict(list, item)
    if idx >= 0 {
        list.arr_splice_remove_one(idx)
        return true
    }
    return false""",
                """    var removed_any = false
    var idx = arr_index_of_strict(list, item)
    while idx >= 0 {
        list.arr_splice_remove_one(idx)
        removed_any = true
        idx = arr_index_of_strict(list, item)
    }
    return removed_any""",
            ),
            (
                "use-indexof-instead-of-includes",
                """fn arr_includes_svz(arr JsVal, target JsVal) bool {
    var n = arr.arr_len()
    var i = 0
    while i < n {
        if js_same_value_zero(arr.arr_get(i), target) {
            return true
        }
        i = i + 1
    }
    return false
}""",
                """fn arr_includes_svz(arr JsVal, target JsVal) bool {
    return arr_index_of_strict(arr, target) >= 0
}""",
            ),
        ]
        for label, needle, replacement in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh005-mut-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    arr_path = root / "vendor" / "cosmokit" / "src" / "array.at"
                    src = arr_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    arr_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "005", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stderr)
                    self.assertTrue(
                        "Auto verify binary failed" in proc.stderr
                        or "divergence" in proc.stderr
                        or "spec cases incomplete" in proc.stderr,
                        msg=proc.stderr,
                    )


if __name__ == "__main__":
    unittest.main()
