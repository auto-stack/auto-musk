"""Verification test suite for PLAN-270 (`@deepseek-ai/dsh-harness-dev-context`)."""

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


class Plan270HarnessDevContextTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-270-src-") as td:
            res = _run_verify(
                "check-source",
                "270",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=270", res.stdout)

        pkg_dir = ROOT / "packages" / "context" / "harness-dev-context"
        self.assertEqual(list(pkg_dir.rglob("*.rs")), [])
        for f in sorted(pkg_dir.rglob("*")):
            if not f.is_file():
                continue
            raw = f.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF found in {f}")
            txt = raw.decode("utf-8")
            for tok in FORBIDDEN_TOKENS:
                self.assertNotIn(tok, txt, f"forbidden token {tok!r} in {f}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-270-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "40ae8f38f11ec2020ad156f1e2dcc15d92e048db"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "270",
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
                "wrong_plugin_name",
                "packages/context/harness-dev-context/src/index.at",
                'pub const PLUGIN_NAME Str = "harness-dev-context"',
                'pub const PLUGIN_NAME Str = "harness-dev-ctx"',
            ),
            (
                "wrong_source_section_name",
                "packages/context/harness-dev-context/src/index.at",
                'pub const HARNESS_SOURCE Str = "harness:source"',
                'pub const HARNESS_SOURCE Str = "harness:src"',
            ),
            (
                "wrong_legacy_prompt_key",
                "packages/context/harness-dev-context/src/index.at",
                'pub const LEGACY_PROMPT Str = "harnessDevLegacyPrompt"',
                'pub const LEGACY_PROMPT Str = "harnessDevLegacy"',
            ),
            (
                "allow_newline_in_legacy_paragraph",
                "packages/context/harness-dev-context/src/index.at",
                'if str_contains_char(paragraph.clone(), "\\n") { return JsVal.of_null() }',
                'if str_contains_char(paragraph.clone(), "\\r") { return JsVal.of_null() }',
            ),
            (
                "drop_empty_prompt_guard",
                "packages/context/harness-dev-context/src/index.at",
                'if btext.tag() != TAG_STR || btext.as_str() == "" { return state }',
                'if btext.tag() != TAG_STR { return state }',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-270-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                res = _run_verify(
                    "compare",
                    "270",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(Path(td) / "out"),
                )
                return name, res.returncode, f"{res.stdout}\n{res.stderr}"

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} wrong error:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-270-cmp-") as td:
            res = _run_verify(
                "compare",
                "270",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=270", res.stdout)


if __name__ == "__main__":
    unittest.main()
