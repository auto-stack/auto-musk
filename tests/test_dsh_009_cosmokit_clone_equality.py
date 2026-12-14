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


class Plan009CosmokitCloneEqualityVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive_and_graph(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh009-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "009", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["test_blob"], "75d2a5f1f60df22d26f7b74b82c318be31cdb170")
            self.assertEqual(
                graph["leaves"]["009"]["static_imports"],
                [
                    {"kind": "runtime", "specifier": "./misc.ts"},
                    {"kind": "runtime", "specifier": "./volatile.ts"},
                ],
            )
            self.assertEqual(graph["leaves"]["009"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh009-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "009", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_test_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh009-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "75d2a5f1f60df22d26f7b74b82c318be31cdb170",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "009", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v04_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh009-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            types_path = root / "vendor" / "cosmokit" / "src" / "types.at"
            src = types_path.read_text(encoding="utf-8")
            self.assertIn("deep_equal", src)
            types_path.write_text(src.replace("deep_equal", "removed_deq"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "009", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("deep_equal", proc.stderr)

    def test_v01_to_v04_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh009-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "009", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["vitest"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["ts_driver"], 0)
            self.assertEqual(receipt["vitest_total_count"], 17)
            self.assertEqual(len(receipt["vitest_cases"]), 2)
            names = [c["fullName"] for c in receipt["vitest_cases"]]
            self.assertTrue(any("ignores reference contents while retaining ordinary differences" in n for n in names))
            self.assertTrue(any("compares sparse array slots as undefined in both directions" in n for n in names))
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
                "clone-drop-refs-cache",
                """    var cached_idx = ref_map_get_idx(ref_buckets, ref_ids, ref_nexts, cid)
    if cached_idx >= 0 {
        return ref_vals.get(cached_idx).share()
    }""",
                """    var cached_idx = -1
    if cached_idx >= 0 {
        return ref_vals.get(cached_idx).share()
    }""",
                ("Auto verify binary failed", "divergence"),
            ),
            (
                "deep-equal-global-visited",
                """    anc_add(anc_buckets, anc_keys, anc_nexts, cid)
    var ok = compare_objects(a.share(), b.share(), strict, anc_buckets, anc_keys, anc_nexts)
    anc_remove_last(anc_buckets, anc_keys, anc_nexts, cid)
    return ok""",
                """    anc_add(anc_buckets, anc_keys, anc_nexts, cid)
    var ok = compare_objects(a.share(), b.share(), strict, anc_buckets, anc_keys, anc_nexts)
    return ok""",
                ("divergence",),
            ),
            (
                "deep-equal-strict-ignores-nullable",
                """    if !strict && is_nullable(a.share()) && is_nullable(b.share()) {
        return true
    }""",
                """    if is_nullable(a.share()) && is_nullable(b.share()) {
        return true
    }""",
                ("divergence",),
            ),
        ]
        for label, needle, replacement, expected_msgs in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh009-mut-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    types_path = root / "vendor" / "cosmokit" / "src" / "types.at"
                    src = types_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    types_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "009", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stderr)
                    self.assertTrue(
                        any(m in proc.stderr for m in expected_msgs),
                        msg=f"expected one of {expected_msgs} in stderr:\n{proc.stderr}",
                    )


if __name__ == "__main__":
    unittest.main()
