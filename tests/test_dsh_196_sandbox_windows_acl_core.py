"""Verification test suite for PLAN-196 (`@deepseek-ai/dsh-sandbox-windows-acl` Slice 1/2)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
VERIFY = ROOT / "tools" / "dsh" / "verify.py"

FORBIDDEN_TOKENS = ("use.rs", 'extern "C"', "prop_own_value")


def _run_verify(*args: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=str(cwd or ROOT),
        text=True,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
    )


def _make_isolated_root(dst: Path) -> Path:
    def ignore(_dir: str, names: list[str]) -> set[str]:
        return {n for n in names if n in {".git", ".worktrees", ".wt", "target", "__pycache__", "node_modules"}}

    for name in ("upstream", "vendor", "packages", "tools"):
        src = ROOT / name
        if src.exists():
            shutil.copytree(src, dst / name, ignore=ignore)
    return dst


class Plan196SandboxWindowsAclCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-196-src-") as td:
            res = _run_verify(
                "check-source",
                "196",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=196", res.stdout)

        pkg_dir = ROOT / "packages" / "sandbox" / "sandbox-windows-acl"
        rs_files = list(pkg_dir.rglob("*.rs"))
        self.assertEqual(rs_files, [], f"unexpected .rs files: {rs_files}")
        for f in sorted(pkg_dir.rglob("*")):
            if not f.is_file():
                continue
            raw = f.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF found in {f}")
            txt = raw.decode("utf-8")
            for tok in FORBIDDEN_TOKENS:
                self.assertNotIn(tok, txt, f"forbidden token {tok!r} in {f}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-196-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "82f7030b6779df4c5d20f921df510def3e5f1f46"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "196",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertNotEqual(res.returncode, 0, "tampered source_blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "drop_temp_sid_domain_sep",
                "packages/sandbox/sandbox-windows-acl/src/workspace_sid.at",
                'return "S-1-4-" + first.to(Str) + "-" + second.to(Str) + "-1"',
                'return "S-1-4-" + first.to(Str) + "-" + second.to(Str)',
            ),
            (
                "skip_boundary_self_eq",
                "packages/sandbox/sandbox-windows-acl/src/path_boundary.at",
                'if rel == "" {\n        return true\n    }',
                'if rel == "" {\n        return false\n    }',
            ),
            (
                "skip_same_sid_max_subauth",
                "packages/sandbox/sandbox-windows-acl/src/ffi.at",
                "if left_count != right_count || left_count > SID_MAX_SUB_AUTHORITIES {",
                "if left_count != right_count {",
            ),
            (
                "skip_ww_empty_write_sids_throw",
                "packages/sandbox/sandbox-windows-acl/src/token.at",
                "if wn == 0 {\n            throw_plain_error(",
                "if false {\n            throw_plain_error(",
            ),
            (
                "skip_revoke_null_dacl_false",
                "packages/sandbox/sandbox-windows-acl/src/acl.at",
                "if is_null_ptr(old_acl.share()) {\n        if !is_null_ptr(descriptor.share()) {\n            var freed = a_local_free(api.share(), descriptor)\n            if !is_null_ptr(freed) {\n                throw_last_error(api, \"LocalFree\", JsVal.of_str(\"revokeWrite(\" + path + \") descriptor\"))\n            }\n        }\n        return false\n    }",
                "if false {\n        return false\n    }",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-196-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "196",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(out_dir),
                )
                return name, res.returncode, f"{res.stdout}\n{res.stderr}"

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} wrong error:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-196-cmp-") as td:
            res = _run_verify(
                "compare",
                "196",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=196", res.stdout)


if __name__ == "__main__":
    unittest.main()
