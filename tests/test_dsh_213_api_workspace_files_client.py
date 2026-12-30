"""Verification harness for PLAN-213: @deepseek-ai/dsh-api-workspace-files client (full 9/9)."""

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


class Plan213ApiWorkspaceFilesClientTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-213-src-") as td:
            res = _run_verify(
                "check-source",
                "213",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=213", res.stdout)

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
        with tempfile.TemporaryDirectory(prefix="dsh-213-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "687580a7a34ec27f6a464a3a6c4b214bca386960"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "213",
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
                "cf_skip_backslash_norm",
                "packages/api/workspace-files/src/client/change_feed.at",
                'if i == path.len() || path.sub(i, i + 1) == "\\\\" {',
                "if i == path.len() {",
            ),
            (
                "cf_skip_refresh_on_reconnect",
                "packages/api/workspace-files/src/client/change_feed.at",
                "if acked {",
                "if false {",
            ),
            (
                "cf_wrong_absent_kind",
                "packages/api/workspace-files/src/client/change_feed.at",
                'out.set_str("kind", JsVal.of_str("absent"))',
                'out.set_str("kind", JsVal.of_str("changed"))',
            ),
            (
                "cf_skip_open_after_wait",
                "packages/api/workspace-files/src/client/change_feed.at",
                "if after.tag() != TAG_UNDEF {",
                "if false {",
            ),
            (
                "provider_wrong_unsupported_code",
                "packages/api/workspace-files/src/client/provider.at",
                '"workspace-file/unsupported-address"',
                '"workspace-file/unknown-workspace"',
            ),
            (
                "provider_skip_dup_version_dedup",
                "packages/api/workspace-files/src/client/provider.at",
                "if nv.tag() == TAG_STR && cv.tag() == TAG_STR && nv.as_str() == cv.as_str() {",
                "if false {",
            ),
            (
                "provider_skip_absent_dedup",
                "packages/api/workspace-files/src/client/provider.at",
                'if kind.tag() == TAG_STR && kind.as_str() == "absent" {',
                "if false {",
            ),
            (
                "client_wrong_inject_service",
                "packages/api/workspace-files/src/client/index.at",
                'arr.arr_push(JsVal.of_str("remote.workspaceFiles"))',
                'arr.arr_push(JsVal.of_str("remote.workspace"))',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-213-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "213",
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
        with tempfile.TemporaryDirectory(prefix="dsh-213-cmp-") as td:
            res = _run_verify(
                "compare",
                "213",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=213", res.stdout)


if __name__ == "__main__":
    unittest.main()
