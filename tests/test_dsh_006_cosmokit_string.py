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
    shutil.copytree(REPO_ROOT / "tools", root / "tools")
    return root


class Plan006CosmokitStringVerificationTest(unittest.TestCase):
    def test_v01_check_source_positive_zero_runtime_imports(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh006-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "006", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(graph["leaves"]["006"]["static_imports"], [])
            self.assertEqual(graph["leaves"]["006"]["manifest_edges"]["runtime"], [])

    def test_v01_negative_wrong_commit_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh006-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "006", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

    def test_v01_negative_tampered_source_blob_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh006-neg-blob-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            lock_path = root / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            tampered = lock_text.replace(
                "6f7084488196e9d73075dfcdb72cd5998ba6dfe6",
                "0000000000000000000000000000000000000000",
            )
            self.assertNotEqual(lock_text, tampered)
            lock_path.write_text(tampered, encoding="utf-8")
            proc = run_verify(
                ["check-source", "006", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("blob mismatch", proc.stderr)

    def test_v04_negative_deleted_symbol_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh006-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            str_path = root / "vendor" / "cosmokit" / "src" / "string.at"
            src = str_path.read_text(encoding="utf-8")
            self.assertIn("hyphenate", src)
            str_path.write_text(src.replace("hyphenate", "removed_hyp"), encoding="utf-8")
            proc = run_verify(
                ["check-source", "006", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("hyphenate", proc.stderr)

    def test_v01_to_v04_compare_parity_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh006-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "006", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            receipt = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["exits"]["compare"], 0)
            self.assertEqual(receipt["exits"]["type_probe"], 0)
            self.assertEqual(receipt["exits"]["ts_driver"], 0)
            self.assertIsNone(receipt["exits"]["vitest"])
            self.assertEqual(receipt["ts_node_flags"], ["--experimental-transform-types"])
            self.assertIn("--experimental-transform-types", receipt["commands"]["ts_driver"])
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
                "remove-acronym-lookahead",
                """            if state == STATE_UPPER {
                var next = -1
                if i + 1 < n {
                    next = units.get(i + 1)
                }
                if next >= 97 && next <= 122 {
                    output.push(delimiter)
                }
                output.push(code + 32)
            }""",
                """            if state == STATE_UPPER {
                output.push(code + 32)
            }""",
            ),
            (
                "strip-all-trailing-slashes",
                """pub fn trim_slash(source Str) Str {
    var units = str_to_utf16(source)
    var n = units.len()
    if n > 0 && units.get(n - 1) == 47 {
        var trimmed = List<int>.new()
        var i = 0
        while i < n - 1 {
            trimmed.push(units.get(i))
            i = i + 1
        }
        return utf16_to_str(trimmed)
    }
    return source
}""",
                """pub fn trim_slash(source Str) Str {
    var units = str_to_utf16(source)
    var n = units.len()
    while n > 0 && units.get(n - 1) == 47 {
        n = n - 1
    }
    var trimmed = List<int>.new()
    var i = 0
    while i < n {
        trimmed.push(units.get(i))
        i = i + 1
    }
    return utf16_to_str(trimmed)
}""",
            ),
        ]
        for label, needle, replacement in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix="dsh006-mut-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    str_path = root / "vendor" / "cosmokit" / "src" / "string.at"
                    src = str_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src)
                    str_path.write_text(src.replace(needle, replacement, 1), encoding="utf-8")
                    proc = run_verify(
                        ["compare", "006", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")]
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=proc.stderr)
                    self.assertIn("divergence", proc.stderr)

    def test_v04_ts_type_mutation_negative_control(self) -> None:
        tsc_js = DSH_REPO / "node_modules" / "typescript" / "bin" / "tsc"
        self.assertTrue(tsc_js.is_file(), f"missing tsc compiler: {tsc_js}")
        raw_ts = subprocess.run(
            ["git", "-C", str(DSH_REPO), "show", f"{PINNED_COMMIT}:vendor/cosmokit/src/string.ts"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        ).stdout
        mutated_ts = raw_ts.replace(
            "export type camelize<S extends string>",
            "type hidden_camelize<S extends string>",
        ).replace(
            "export type hyphenate<S extends string>",
            "type hidden_hyphenate<S extends string>",
        )
        self.assertNotEqual(raw_ts, mutated_ts)

        probe_src = (REPO_ROOT / "tools" / "dsh" / "probes" / "cosmokit-string-types.ts").read_text(encoding="utf-8")
        probe_local = probe_src.replace("./rc/vendor/cosmokit/src/string.ts", "./string.ts")

        with tempfile.TemporaryDirectory(prefix="dsh006-ts-mut-") as td:
            tmp = pathlib.Path(td)
            (tmp / "string.ts").write_text(mutated_ts, encoding="utf-8")
            (tmp / "probe-types.ts").write_text(probe_local, encoding="utf-8")
            proc = subprocess.run(
                [
                    "node",
                    str(tsc_js),
                    "--noEmit",
                    "--strict",
                    "--target",
                    "ES2022",
                    "--module",
                    "ESNext",
                    "--moduleResolution",
                    "bundler",
                    "--allowImportingTsExtensions",
                    "--skipLibCheck",
                    str(tmp / "probe-types.ts"),
                ],
                cwd=str(tmp),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            self.assertNotEqual(proc.returncode, 0, msg="type probe unexpectedly passed after deleting camelize/hyphenate types")
            combined = f"{proc.stdout}\n{proc.stderr}"
            self.assertTrue("camelize" in combined or "hyphenate" in combined, msg=combined)


if __name__ == "__main__":
    unittest.main()
