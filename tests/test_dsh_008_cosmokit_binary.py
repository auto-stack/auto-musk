import json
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


class Plan008CosmokitBinaryVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive_and_graph(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh008-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "008", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(
                graph["leaves"]["008"]["static_imports"],
                [
                    {"kind": "runtime", "specifier": "./misc.ts"},
                    {"kind": "runtime", "specifier": "./volatile.ts"},
                ],
            )
            self.assertEqual(graph["leaves"]["008"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh008-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "008", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_source_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh008-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "0aab4420c16776750ae4c5891ec3d6c3a1a8231b",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "008", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v01_negative_missing_depends_on_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh008-neg-dep-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace('depends_on = ["003", "004"]', 'depends_on = ["003"]')
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "008", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("missing from declared depends_on", proc.stderr)

    def test_v04_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh008-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            types_path = root / "vendor" / "cosmokit" / "src" / "types.at"
            src = types_path.read_text(encoding="utf-8")
            self.assertIn("from_base64", src)
            types_path.write_text(src.replace("from_base64", "removed_fb64"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "008", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("from_base64", proc.stderr)

    def test_v01_to_v04_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh008-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "008", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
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

    def test_v04_auto_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "binary-is-accepts-view",
                """    static fn is_binary(source JsVal) bool {
        return is_array_buffer_like(source.share())
    }""",
                """    static fn is_binary(source JsVal) bool {
        return is_array_buffer_like(source.share()) || source.is_array_buffer_view()
    }""",
            ),
            (
                "binary-from-source-ignores-view-offsets",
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
            (
                "binary-from-hex-mishandles-invalid-pair",
                """fn decode_hex_node(source Str) List<int> {
    var out = List<int>.new()
    var units = str_to_utf16_units(source)
    var n = units.len()
    var i = 0
    while i + 1 < n {
        var d0 = hex_digit_val(units.get(i))
        var d1 = hex_digit_val(units.get(i + 1))
        if d0 < 0 || d1 < 0 {
            break
        }
        out.push(d0 * 16 + d1)
        i = i + 2
    }
    return out
}""",
                """fn decode_hex_node(source Str) List<int> {
    return decode_hex_fallback(source)
}""",
            ),
        ]
        for label, needle, replacement in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh008-mut-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    types_path = root / "vendor" / "cosmokit" / "src" / "types.at"
                    src = types_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    types_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "008", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stderr)
                    self.assertIn("divergence", proc.stderr)


if __name__ == "__main__":
    unittest.main()
