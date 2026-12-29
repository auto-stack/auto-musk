"""Verification test suite for PLAN-170 (`@deepseek-ai/dsh-tool-bash-persistent`)."""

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


class Plan170ToolBashPersistentTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-170-src-") as td:
            res = _run_verify(
                "check-source",
                "170",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=170", res.stdout)

        pkg_dir = ROOT / "packages" / "shell" / "tool-bash-persistent"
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
        with tempfile.TemporaryDirectory(prefix="dsh-170-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "ac8d11ef771775cbb4217304312ebb6c961bc7d7"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "170",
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
                "skip_init_rejected_check",
                "packages/shell/tool-bash-persistent/src/index.at",
                "if is_exited || is_to {",
                "if false {",
            ),
            (
                "skip_bash_quote_single",
                "packages/shell/tool-bash-persistent/src/index.at",
                'out = out + "\\\\\'"',
                'out = out + "\'"',
            ),
            (
                "skip_exit_zero_marker",
                "packages/shell/tool-bash-persistent/src/index.at",
                'if ec.tag() == TAG_INT {\n        marker_v = JsVal.of_str("[Command finished with exit code " + ec.as_int().to(Str) + "]")\n    }',
                'if ec.tag() == TAG_INT && ec.as_int() != 0 {\n        marker_v = JsVal.of_str("[Command finished with exit code " + ec.as_int().to(Str) + "]")\n    }',
            ),
            (
                "skip_surrogate_pair_guard",
                "packages/shell/tool-bash-persistent/src/index.at",
                "if text.char_at(i).to_codepoint() > 0xFFFF {\n            step = 2\n        }",
                "if false {\n            step = 2\n        }",
            ),
            (
                "skip_trim_multiple_nls",
                "packages/shell/tool-bash-persistent/src/index.at",
                "    while hi > 0 {\n        if s.char_at(hi - 1).to_codepoint() == 10 {\n            hi = hi - 1\n            if hi > 0 && s.char_at(hi - 1).to_codepoint() == 13 {\n                hi = hi - 1\n            }\n        } else {\n            break\n        }\n    }",
                "    if hi > 0 {\n        if s.char_at(hi - 1).to_codepoint() == 10 {\n            hi = hi - 1\n            if hi > 0 && s.char_at(hi - 1).to_codepoint() == 13 {\n                hi = hi - 1\n            }\n        }\n    }",
            ),
        ]

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh-170-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                if txt.count(old) != 1:
                    raise AssertionError(f"mutation {name}: expected 1 match for {old!r}, got {txt.count(old)}")
                target.write_bytes(txt.replace(old, new, 1).encode("utf-8"))
                res = _run_verify(
                    "compare",
                    "170",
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
        with tempfile.TemporaryDirectory(prefix="dsh-170-cmp-") as td:
            res = _run_verify(
                "compare",
                "170",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=170", res.stdout)


if __name__ == "__main__":
    unittest.main()
