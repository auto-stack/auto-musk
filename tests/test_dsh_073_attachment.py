from __future__ import annotations

import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DSH_REPO = pathlib.Path("D:/github/deepseek-harness")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"

ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def run_cmd(cmd: list[str], cwd: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        cwd=str(cwd or REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def run_verify(args: list[str], root: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    base = root or REPO_ROOT
    return run_cmd([sys.executable, "-B", str(base / "tools" / "dsh" / "verify.py"), *args], cwd=base)


def make_isolated_root(dest: pathlib.Path) -> pathlib.Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(REPO_ROOT / rel, dest / rel)
    return dest


class Plan073AttachmentTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh073-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "073", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "073")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["073"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "attachment" / "attachment"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)
                self.assertNotIn("use dsh_llm.error.", text)

            # Neg 1: corrupt admission.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "8a5b5ab41bb929cf977cb7be7d7f332d01e21022", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "073", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/attachment/attachment/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            idx_file = iso2 / "packages" / "attachment" / "attachment" / "src" / "index.at"
            idx_file.write_text(
                "use cordis.runtime.Context\n" + idx_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "073", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh073-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "073", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(rep["vitest_total_count"], 31)
            self.assertEqual(len(rep["vitest_cases"]), 31)
            self.assertTrue(all(vc.get("status") == "passed" for vc in rep["vitest_cases"]))
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            self.assertEqual(rep["proof"]["engine"], "a2r")
            self.assertEqual(rep["proof"]["legacy_dispatches"], 0)
            self.assertGreater(rep["proof"]["a2r_dispatches"], 0)
            resolved = json.loads((out_dir / "ts-resolved-imports.json").read_text(encoding="utf-8"))
            rels = {x.get("resolved_rel") for x in resolved}
            for expected_rel in (
                "packages/attachment/attachment/src/index.ts",
                "packages/attachment/attachment/src/admission.ts",
                "packages/attachment/attachment/src/brand.ts",
                "packages/attachment/attachment/src/error.ts",
                "packages/attachment/attachment/src/request-projection.ts",
            ):
                self.assertIn(expected_rel, rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = [
            (
                "skip-image-count-limit",
                "packages/attachment/attachment/src/index.at",
                "    if count > max_cnt {",
                "    if false && count > max_cnt {",
            ),
            (
                "allow-empty-image-base64",
                "packages/attachment/attachment/src/admission.at",
                '        var decoded = decode_canonical_base64(data_s, true, "INVALID_IMAGE_BASE64")',
                '        var decoded = decode_canonical_base64(data_s, false, "INVALID_IMAGE_BASE64")',
            ),
            (
                "skip-non-canonical-check",
                "packages/attachment/attachment/src/admission.at",
                "    var valid = bytes.len() > 0 && b64_encode(clone_int_list(bytes)) == data",
                "    var valid = true",
            ),
            (
                "skip-long-edge-clamp",
                "packages/attachment/attachment/src/request_projection.at",
                "    if long_edge >= rp_max_int(width, height) {",
                "    if false && long_edge >= rp_max_int(width, height) {",
            ),
        ]
        for label, rel, old, new in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh073-mut-{label}-") as td:
                    iso = make_isolated_root(pathlib.Path(td) / "iso")
                    target = iso / rel
                    src = target.read_text(encoding="utf-8")
                    self.assertEqual(src.count(old), 1, f"expected unique target for {label}")
                    target.write_text(src.replace(old, new, 1), encoding="utf-8")
                    out_dir = pathlib.Path(td) / "out"
                    proc = run_verify(["compare", "073", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)], root=iso)
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {label} unexpectedly passed!\n{proc.stdout}\n{proc.stderr}")


if __name__ == "__main__":
    unittest.main()
