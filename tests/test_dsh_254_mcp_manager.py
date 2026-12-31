"""Verification test suite for PLAN-254 (`@deepseek-ai/dsh-mcp-manager`, closes `packages/mcp/*` 100%)."""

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


class Plan254McpManagerTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-254-src-") as td:
            res = _run_verify(
                "check-source",
                "254",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=254", res.stdout)

        pkg_dir = ROOT / "packages" / "mcp" / "mcp-manager"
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
        with tempfile.TemporaryDirectory(prefix="dsh-254-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "001de0fdcf0569a99c32fe12c6a72bc30b0c4814"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "254",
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
                "wrong_invalid_name_msg",
                "packages/mcp/mcp-manager/src/index.at",
                'throw_plain_error("Error", path + ": server name must match /^[A-Za-z0-9_-]{1,32}$/ — rename the entry key")',
                'throw_plain_error("Error", path + ": bad name")',
            ),
            (
                "wrong_stdio_cmd_msg",
                "packages/mcp/mcp-manager/src/index.at",
                'throw_plain_error("Error", path + ": a stdio server requires \\"command\\"")',
                'throw_plain_error("Error", path + ": missing cmd")',
            ),
            (
                "wrong_http_url_msg",
                "packages/mcp/mcp-manager/src/index.at",
                'throw_plain_error("Error", path + ": a streamable-http server requires \\"url\\"")',
                'throw_plain_error("Error", path + ": missing url")',
            ),
            (
                "wrong_dup_register_msg",
                "packages/mcp/mcp-manager/src/index.at",
                'throw_plain_error("Error", "mcp-manager: server \\"" + name + "\\" is already configured or registered")',
                'throw_plain_error("Error", "mcp-manager: duplicate")',
            ),
            (
                "wrong_unknown_restart_msg",
                "packages/mcp/mcp-manager/src/index.at",
                'return promise_reject(mm_make_error("mcp-manager: unknown server \\"" + name + "\\" — it is neither configured nor registered"))',
                'return promise_reject(mm_make_error("mcp-manager: missing server"))',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-254-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "254",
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
        with tempfile.TemporaryDirectory(prefix="dsh-254-cmp-") as td:
            res = _run_verify(
                "compare",
                "254",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=254", res.stdout)


if __name__ == "__main__":
    unittest.main()
