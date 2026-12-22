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


class Plan082SubprocessTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh082-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "082", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "082")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["082"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "subprocess" / "subprocess"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt error.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "df6acbec1808bbaf0cd99e58206bc1ea623caf7a", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "082", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/subprocess/subprocess/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            idx_file = iso2 / "packages" / "subprocess" / "subprocess" / "src" / "index.at"
            idx_file.write_text(
                "use dsh_http_proxy.install.proxy_environment_for_child\n" + idx_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "082", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `dsh_http_proxy.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh082-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "082", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            if sys.platform == "win32":
                # Pinned upstream vitest.config.ts:43 lists packages/subprocess/subprocess/tests/**/*.spec.ts
                # under windowsUnsupportedTests on win32; dual-side probe covers all 4 cases / 8 traces.
                self.assertIn(rep["exits"]["vitest"], (None, 0))
                self.assertEqual(rep["vitest_total_count"], 0)
                self.assertEqual(rep["vitest_pending_count"], 0)
                self.assertEqual(len(rep["vitest_cases"]), 0)
            else:
                self.assertEqual(rep["exits"]["vitest"], 0)
                self.assertEqual(rep["vitest_total_count"], 16)
                self.assertEqual(rep["vitest_pending_count"], 0)
                self.assertEqual(len(rep["vitest_cases"]), 16)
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
            self.assertIn("packages/subprocess/subprocess/src/index.ts", rels)
            self.assertIn("packages/subprocess/subprocess/src/error.ts", rels)
            self.assertIn("packages/subprocess/subprocess/src/control.ts", rels)
            self.assertIn("packages/subprocess/subprocess/src/types.ts", rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "misclassify-enoent-as-failed",
                "packages/subprocess/subprocess/src/error.at",
                '            "SUBPROCESS_SPAWN_NOT_FOUND",',
                '            "SUBPROCESS_SPAWN_FAILED",',
            ),
            (
                "classify-harness-error",
                "packages/subprocess/subprocess/src/error.at",
                "    if !spe_is_error_instance(error.share()) || is_harness_error_js(error.share()) {",
                "    if !spe_is_error_instance(error.share()) {",
            ),
            (
                "allow-token-env-leak",
                "packages/subprocess/subprocess/src/index.at",
                ' || spi_contains(up, "TOKEN")',
                ' || spi_contains(up, "NEVER_TOKEN")',
            ),
            (
                "keep-dsh-prefix-env",
                "packages/subprocess/subprocess/src/index.at",
                "            if !is_sensitive_env_name(k.clone()) && !spi_starts_with(up, DSH_ENV_PREFIX) {",
                "            if !is_sensitive_env_name(k.clone()) {",
            ),
            (
                "skip-control-marker-delete",
                "packages/subprocess/subprocess/src/control.at",
                "    sp_env_delete(SUBPROCESS_CONTROL_ENV)",
                "    // marker leaked",
            ),
        )
        for name, rel, old, new in mutations:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"dsh082-{name}-") as td:
                    iso = make_isolated_root(pathlib.Path(td) / "iso")
                    target = iso / rel
                    text = target.read_text(encoding="utf-8")
                    self.assertIn(old, text, msg=f"anchor missing for {name}")
                    target.write_text(text.replace(old, new, 1), encoding="utf-8")
                    proc = run_cmd(
                        [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "082", "--repo", str(DSH_REPO)],
                        cwd=iso,
                    )
                    self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")


if __name__ == "__main__":
    unittest.main()
