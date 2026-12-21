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


class Plan071StorageDomainTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh071-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "071", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "071")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["071"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "storage" / "storage-domain"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)
                self.assertNotIn("use dsh_storage.error.", text)
                self.assertNotIn("use dsh_storage.registry.", text)

            # Neg 1: corrupt domain.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "f7450a0b86dccc92a788103c1b7cdb14e196a229", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "071", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/storage/storage-domain/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            idx_file = iso2 / "packages" / "storage" / "storage-domain" / "src" / "index.at"
            idx_file.write_text(
                "use dsh_storage.error.is_storage_error\n" + idx_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "071", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `dsh_storage.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh071-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "071", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(rep["vitest_total_count"], 32)
            self.assertEqual(len(rep["vitest_cases"]), 32)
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
                "packages/storage/storage-domain/src/index.ts",
                "packages/storage/storage-domain/src/domain.ts",
                "packages/storage/storage-domain/src/spec.ts",
                "packages/storage/storage-domain/src/error.ts",
            ):
                self.assertIn(expected_rel, rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = [
            (
                "allow-compat-eq-version",
                "packages/storage/storage-domain/src/domain_spec.at",
                "if !sp_is_nonneg_int(cv.share()) || cv.as_int() >= ver {",
                "if !sp_is_nonneg_int(cv.share()) || cv.as_int() > ver {",
            ),
            (
                "skip-quarantine-on-unknown-state",
                "packages/storage/storage-domain/src/domain.at",
                'if c.tag() == TAG_STR && c.as_str() == "unknown-state" {\n                state.set_str("failure", err_val.share())',
                'if false && c.tag() == TAG_STR && c.as_str() == "unknown-state" {\n                state.set_str("failure", err_val.share())',
            ),
            (
                "skip-dedup-delete-many",
                "packages/storage/storage-domain/src/domain.at",
                "if !dm_str_list_has(present.share(), k.clone()) && dm_records_find(records.share(), k.clone()) >= 0 {",
                "if dm_records_find(records.share(), k.clone()) >= 0 {",
            ),
            (
                "skip-backup-on-invalid",
                "packages/storage/storage-domain/src/index.at",
                'var can_backup = policy_v.tag() == TAG_STR && policy_v.as_str() == "backup-and-skip" && backup_fn.tag() != TAG_UNDEFINED',
                "var can_backup = false",
            ),
        ]
        for label, rel, old, new in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh071-mut-{label}-") as td:
                    iso = make_isolated_root(pathlib.Path(td) / "iso")
                    target = iso / rel
                    src = target.read_text(encoding="utf-8")
                    self.assertEqual(src.count(old), 1, f"expected unique target for {label}")
                    target.write_text(src.replace(old, new, 1), encoding="utf-8")
                    out_dir = pathlib.Path(td) / "out"
                    proc = run_verify(["compare", "071", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)], root=iso)
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {label} unexpectedly passed!\n{proc.stdout}\n{proc.stderr}")


if __name__ == "__main__":
    unittest.main()
