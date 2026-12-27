from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import tomllib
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


class Plan142ToolJobsTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh142-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "142", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=142", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 1)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(lock_data["leaves"]["142"]["scc_deferred_sources"], [])

        pkg_root = REPO_ROOT / "packages" / "jobs" / "tool-jobs"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/jobs/tool-jobs/pac.at",
            "packages/jobs/tool-jobs/src/render.at",
            "packages/jobs/tool-jobs/src/index.at",
            "packages/jobs/tool-jobs/tests/dsh_tool_jobs.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh142-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "91481719246e6d590aab126a2f77cb26f8a1eff6"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "142", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh142-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            target_path = iso / "packages" / "jobs" / "tool-jobs" / "src" / "index.at"
            text = target_path.read_text(encoding="utf-8")
            old_imp = "use dsh_jobs.index.job_id"
            self.assertEqual(text.count(old_imp), 1)
            target_path.write_text(
                text.replace(old_imp, "use dsh_jobs.other.job_id", 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "142", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        mutations = (
            (
                "leak_log_chunk_in_delta",
                "packages/jobs/tool-jobs/src/render.at",
                'if chan != "log" {',
                "if true {",
            ),
            (
                "skip_wait_timeout_cap_check",
                "packages/jobs/tool-jobs/src/index.at",
                "if wait_default > wait_cap {",
                "if false {",
            ),
            (
                "skip_killed_by_model_suppression",
                "packages/jobs/tool-jobs/src/index.at",
                "if was_killed || awaited { return JsVal.of_undefined() }",
                "if awaited { return JsVal.of_undefined() }",
            ),
            (
                "ignore_wake_budget_limit",
                "packages/jobs/tool-jobs/src/index.at",
                "if spent < wb {",
                "if true {",
            ),
            (
                "skip_wait_timeout_clamp",
                "packages/jobs/tool-jobs/src/index.at",
                "if wait_ms > wait_cap { wait_ms = wait_cap }",
                "var _no_clamp = 0",
            ),
        )

        for name, rel, old, _new in mutations:
            src = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src.count(old), 1, f"anchor not unique for {name}: {old}")

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh142-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                target.write_text(src.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "142", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return name, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} unexpectedly survived:\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} failed for non-divergence reason:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh142-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "142", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("compare PASS plan=142", proc.stdout)


if __name__ == "__main__":
    unittest.main()
