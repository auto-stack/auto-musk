"""Verification test suite for PLAN-171 (`@deepseek-ai/dsh-tool-fs-search` core slice)."""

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


class Plan171ToolFsSearchCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-171-src-") as td:
            res = _run_verify(
                "check-source",
                "171",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=171", res.stdout)

        pkg_dir = ROOT / "packages" / "fs" / "tool-fs-search"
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
        with tempfile.TemporaryDirectory(prefix="dsh-171-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "970846b99a6d00d1a2f1fa259d0250f6e7fab64f"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "171",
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
                "skip_has_own_value_guard",
                "packages/fs/tool-fs-search/src/direct_call.at",
                'if decision.has_own(JsKey.str("value")) {',
                'if false {',
            ),
            (
                "skip_invalid_pattern_classify",
                "packages/fs/tool-fs-search/src/search_core.at",
                'if sc_contains(lowered.clone(), "regex parse error") || sc_contains(lowered, "error parsing glob") {',
                'if false {',
            ),
            (
                "skip_utf8_truncation_suffix",
                "packages/fs/tool-fs-search/src/search_core.at",
                'if sc_gp(kept, "truncated").as_bool() {\n        return txt + " (line truncated)"\n    }',
                'if false {\n        return txt + " (line truncated)"\n    }',
            ),
            (
                "skip_workdir_outside_passthrough",
                "packages/fs/tool-fs-search/src/search_core.at",
                "if common < w_segs.len() {\n        // Outside workdir -> pass through unchanged.\n        return path\n    }",
                "if false {\n        // Outside workdir -> pass through unchanged.\n        return path\n    }",
            ),
            (
                "skip_meta_byte_cap",
                "packages/fs/tool-fs-search/src/presentation.at",
                "if pr_meta_bytes(meta.share()) <= max_meta_bytes {\n        return meta\n    }",
                "if true {\n        return meta\n    }",
            ),
        ]

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh-171-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                if txt.count(old) != 1:
                    raise AssertionError(f"mutation {name}: expected 1 match for {old!r}, got {txt.count(old)}")
                target.write_bytes(txt.replace(old, new, 1).encode("utf-8"))
                res = _run_verify(
                    "compare",
                    "171",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(Path(td) / "out"),
                )
                return name, res.returncode, res.stdout + "\n" + res.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} unexpectedly passed!\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} did not fail on divergence:\n{output}")

    def test_04_compare_parity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-171-cmp-") as td:
            res = _run_verify(
                "compare",
                "171",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=171", res.stdout)


if __name__ == "__main__":
    unittest.main()
