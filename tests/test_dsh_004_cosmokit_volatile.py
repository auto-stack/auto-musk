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
    shutil.copytree(REPO_ROOT / "vendor", root / "vendor")
    shutil.copytree(REPO_ROOT / "tools", root / "tools")
    return root


def compile_auto_package(tmp: pathlib.Path, main_source: str) -> subprocess.CompletedProcess[str]:
    pkg_dir = tmp / "pkg"
    src_dir = pkg_dir / "src"
    src_dir.mkdir(parents=True, exist_ok=True)
    (pkg_dir / "pac.at").write_text('name: "dsh-volatile-probe"\nversion: "0.1.0"\napi: "rust"\n', encoding="utf-8")
    (src_dir / "misc.at").write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "src" / "misc.at").read_bytes())
    (src_dir / "volatile.at").write_bytes((REPO_ROOT / "vendor" / "cosmokit" / "src" / "volatile.at").read_bytes())
    (src_dir / "volatile_consumer.at").write_bytes(
        (REPO_ROOT / "vendor" / "cosmokit" / "tests" / "volatile_consumer.at").read_bytes()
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


class Plan004CosmokitVolatileVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh004-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "004", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(graph["leaves"]["004"]["static_imports"], [])
            self.assertEqual(graph["leaves"]["004"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh004-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "004", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_source_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh004-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "a64c35f253e1619c20b8f95ee32fab0e1eb2684b",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "004", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v01_negative_tampered_license_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh004-neg-lic-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lic_path = root / "upstream" / "licenses" / "cosmokit-LICENSE"
            lic_path.write_text("tampered license\n", encoding="utf-8")
            proc = run_verify(
                ["check-source", "004", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("license", proc.stderr)

    def test_v01_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh004-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            vol_path = root / "vendor" / "cosmokit" / "src" / "volatile.at"
            src = vol_path.read_text(encoding="utf-8")
            self.assertIn("update_volatile", src)
            vol_path.write_text(src.replace("update_volatile", "removed_update_vol"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "004", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("update_volatile", proc.stderr)

    def test_auto_compile_time_volatile_snapshot_readonly_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh004-snap-ok-") as td:
            ok_proc = compile_auto_package(
                pathlib.Path(td),
                """
use volatile.VolatileSnapshot
use misc.int_to_str

fn main() int {
    var snap = VolatileSnapshot<int>.from_value(42)
    print("SNAP=" + int_to_str(snap.value))
    return 0
}
""",
            )
            self.assertEqual(ok_proc.returncode, 0, msg=f"{ok_proc.stdout}\n{ok_proc.stderr}")

        with tempfile.TemporaryDirectory(prefix="dsh004-snap-fail-") as td:
            bad_proc = compile_auto_package(
                pathlib.Path(td),
                """
use volatile.VolatileSnapshot

fn main() int {
    var snap = VolatileSnapshot<int>.from_value(42)
    snap.value = 99
    return 0
}
""",
            )
            combined = bad_proc.stdout + "\n" + bad_proc.stderr
            self.assertNotEqual(bad_proc.returncode, 0)
            self.assertIn("source.immutable-field", combined)

    def test_v01_v02_v03_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh004-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "004", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["vitest"], 0)
            self.assertEqual(len(receipt["vitest_cases"]), 1)
            self.assertEqual(receipt["vitest_total_count"], 17)
            self.assertEqual(receipt["ts_cases"], receipt["auto_cases"])
            self.assertEqual(len(receipt["auto_cases"]), 5)
            self.assertIsNone(receipt["first_diff"])
            self.assertEqual(receipt["proof"]["engine"], "a2r")
            self.assertGreaterEqual(len(receipt["binary_sha256"]), 64)

    def test_v04_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "ancestors-to-global-visited",
                "    var child_anc = clone_dyn_list_plus(ancestors, value.raw)\n    if t == JS_ARRAY {",
                "    ancestors.push(value.raw)\n    var child_anc = ancestors\n    if t == JS_ARRAY {",
            ),
            (
                "update-replaces-target-instead-of-mutating-cell",
                "    var box = WritableVolatileBox { ref_obj: target }\n    var _written = box.write_snapshot(volatile_get(source))",
                "    var _rebound = create_volatile(volatile_get(source))",
            ),
            (
                "snapshot-shallow-copy-without-freeze",
                "    var out_obj = JsVal.of_object()\n    var keys = value.own_enumerable_string_keys()\n    var i = 0\n    var n = keys.len()\n    while i < n {\n        var k = keys.get(i).clone()\n        var child = snapshot_inner(value.get_str(k), child_anc)\n        out_obj.set_str(k, child)\n        i = i + 1\n    }\n    return out_obj.freeze()",
                "    return value",
            ),
        ]
        for label, needle, replacement in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh004-mut-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    vol_path = root / "vendor" / "cosmokit" / "src" / "volatile.at"
                    src = vol_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    vol_path.write_text(src.replace(needle, replacement), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "004", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stderr)
                    self.assertTrue(
                        "Auto verify binary failed" in proc.stderr
                        or "divergence" in proc.stderr
                        or "spec cases incomplete" in proc.stderr
                        or "trace output was empty" in proc.stderr,
                        msg=proc.stderr,
                    )


if __name__ == "__main__":
    unittest.main()
