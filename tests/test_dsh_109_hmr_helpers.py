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


class Plan109HmrHelpersTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh109-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "109", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=109", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 3)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(
                lock_data["leaves"]["109"]["scc_deferred_sources"],
                ["packages/boot/hmr/src/index.ts"],
            )

        pkg_root = REPO_ROOT / "packages" / "boot" / "hmr"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/boot/hmr/src/error.at",
            "packages/boot/hmr/src/module_files.at",
            "packages/boot/hmr/src/package_manifest.at",
            "packages/boot/hmr/src/watch_config.at",
            "packages/boot/hmr/tests/dsh_hmr_helpers.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh109-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "41815b5d8d4d02e1f5b439f5c6c3797c4b30257e"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "109", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh109-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            idx_path = iso / "packages" / "boot" / "hmr" / "src" / "error.at"
            idx_path.write_text(
                "use cordis.other.Context\n" + idx_path.read_text(encoding="utf-8"),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "109", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "relax-build-failure-text-type",
                "packages/boot/hmr/src/error.at",
                'if berr_gp(item, "text").tag() != TAG_STR {',
                'if berr_gp(item, "text").tag() == 0 {',
            ),
            (
                "skip-module-files-stale-on-change",
                "packages/boot/hmr/src/module_files.at",
                "if rec.tag() == TAG_UNDEFINED || mf_opt_str(rec) != mf_opt_str(ikey) {",
                "if false && rec.tag() == TAG_UNDEFINED {",
            ),
            (
                "skip-manifest-type-check",
                "packages/boot/hmr/src/package_manifest.at",
                "if type_v.tag() != TAG_UNDEFINED && type_v.tag() != TAG_STR {",
                "if false && type_v.tag() != TAG_UNDEFINED {",
            ),
            (
                "skip-manifest-well-formed-name",
                "packages/boot/hmr/src/package_manifest.at",
                'return k == "name" || k == "type" || k == "exports" || k == "imports"',
                'return k == "type" || k == "exports" || k == "imports"',
            ),
            (
                "skip-watch-duplicate-path-guard",
                "packages/boot/hmr/src/watch_config.at",
                "if wc_arr_has_str(paths.share(), target_filename.clone()) {",
                "if false && wc_arr_has_str(paths.share(), target_filename.clone()) {",
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh109-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "109", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation {label} survived compare 109:\n{out}")


if __name__ == "__main__":
    unittest.main()
