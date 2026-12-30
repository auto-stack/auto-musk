"""Verification harness for PLAN-212: @deepseek-ai/dsh-api-workspace-files host (4/9)."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERIFY = ROOT / "tools" / "dsh" / "verify.py"
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def _make_isolated_root(dest: Path) -> Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(
            ROOT / rel,
            dest / rel,
            ignore=shutil.ignore_patterns("__pycache__", ".tmp-*", "target"),
        )
    return dest


def _run_verify(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan212ApiWorkspaceFilesHostTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-212-src-") as td:
            res = _run_verify(
                "check-source",
                "212",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=212", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "workspace-files"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-212-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "66b25581f3109efebaf1f11135c1eeeb62752e69"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "212",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
                "--out-dir",
                str(out_dir),
            )
            self.assertNotEqual(res.returncode, 0, "tampered blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "index_read_skip_nul_check",
                "packages/api/workspace-files/src/index.at",
                "if wf_has_nul(text) {",
                "if false {",
            ),
            (
                "index_locate_allow_symlink",
                "packages/api/workspace-files/src/index.at",
                'if etype != "file" {',
                "if false {",
            ),
            (
                "index_readbytes_skip_window_cap",
                "packages/api/workspace-files/src/index.at",
                "if len_f > max_b.to(f64) {",
                "if false {",
            ),
            (
                "index_readbytes_allow_abs_with_base",
                "packages/api/workspace-files/src/index.at",
                'if rel.len() == 0 || rel.sub(0, 1) == "/" || wf_has_scheme_prefix(rel.clone()) || wf_has_nul(rel.clone()) {',
                "if false {",
            ),
            (
                "index_list_skip_containment",
                "packages/api/workspace-files/src/index.at",
                "if !(contains.tag() == TAG_BOOL && contains.as_bool()) {",
                "if false {",
            ),
            (
                "index_list_wrong_truncated",
                "packages/api/workspace-files/src/index.at",
                'out.set_str("truncated", JsVal.of_bool(children.arr_len() > max_e))',
                'out.set_str("truncated", JsVal.of_bool(false))',
            ),
            (
                "index_search_allow_blank_query",
                "packages/api/workspace-files/src/index.at",
                "if q.len() == 0 {",
                "if false {",
            ),
            (
                "changes_wrong_ready_kind",
                "packages/api/workspace-files/src/changes.at",
                'fr.set_str("kind", JsVal.of_str("ready"))',
                'fr.set_str("kind", JsVal.of_str("open"))',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-212-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "212",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(out_dir),
                )
                return (name, res.returncode, res.stdout + "\n" + res.stderr)

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, combined in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!")
            self.assertIn("TS vs Auto divergence", combined, f"mutation {name} failed wrong way:\n{combined}")

    def test_04_compare_full(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-212-cmp-") as td:
            res = _run_verify(
                "compare",
                "212",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=212", res.stdout)


if __name__ == "__main__":
    unittest.main()
