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


class Plan066FsTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh066-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "066", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "066")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["066"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "fs" / "fs"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("use dsh_llm.error.", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt errno.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "5378ef58bd9c7139dca13f4db7ee00d8ec8b90f7", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "066", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/fs/fs/src/errno.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            err_file = iso2 / "packages" / "fs" / "fs" / "src" / "errno.at"
            err_file.write_text("use dsh_llm.error.is_js_error\n" + err_file.read_text(encoding="utf-8"), encoding="utf-8")
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "066", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `dsh_llm.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh066-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "066", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(rep["vitest_total_count"], 24)
            self.assertEqual(len(rep["vitest_cases"]), 24)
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
            for src_rel in (
                "packages/fs/fs/src/index.ts",
                "packages/fs/fs/src/types.ts",
                "packages/fs/fs/src/errno.ts",
            ):
                self.assertIn(src_rel, rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = [
            (
                "errno-skip-fs-error-passthrough",
                "packages/fs/fs/src/errno.at",
                "    if is_fs_error(error.share()) {",
                "    if false && is_fs_error(error.share()) {",
            ),
            (
                "errno-misclassify-eisdir",
                "packages/fs/fs/src/errno.at",
                '        return fs_error_create(failure + ": not a regular file", "FS_NOT_REGULAR_FILE", opts)',
                '        return fs_error_create(failure + ": not a regular file", "FS_IO_ERROR", opts)',
            ),
            (
                "watch-skip-throw-if-aborted",
                "packages/fs/fs/src/index.at",
                "        if signal.tag() != TAG_UNDEFINED && signal.tag() != TAG_NULL {",
                "        if false && signal.tag() != TAG_UNDEFINED && signal.tag() != TAG_NULL {",
            ),
            (
                "fs-error-drop-cause",
                "packages/fs/fs/src/types.at",
                '    if options.tag() == TAG_OBJECT && options.has_own(JsKey.str("cause")) {',
                '    if false && options.tag() == TAG_OBJECT && options.has_own(JsKey.str("cause")) {',
            ),
        ]
        for label, rel, old, new in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh066-mut-{label}-") as td:
                    iso = make_isolated_root(pathlib.Path(td) / "iso")
                    target = iso / rel
                    src = target.read_text(encoding="utf-8")
                    self.assertEqual(src.count(old), 1, f"expected unique target for {label}")
                    target.write_text(src.replace(old, new, 1), encoding="utf-8")
                    out_dir = pathlib.Path(td) / "out"
                    proc = run_verify(["compare", "066", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)], root=iso)
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {label} unexpectedly passed!\n{proc.stdout}\n{proc.stderr}")


if __name__ == "__main__":
    unittest.main()
