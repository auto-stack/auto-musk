"""Verification harness for PLAN-158: @deepseek-ai/dsh-session-title-first-prompt-llm (1/1 complete)."""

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


class Plan158SessionTitleFirstPromptLlmTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-158-src-") as td:
            res = _run_verify(
                "check-source",
                "158",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=158", res.stdout)

        pkg_root = ROOT / "packages" / "session" / "session-title-first-prompt-llm"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-158-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "1cd6aa26ea23be4b45142a8ef6de52a164a23dda"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "158",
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
                "skip_emphasis_unwrap",
                "packages/session/session-title-first-prompt-llm/src/index.at",
                "if has_inner_marker {\n                            return line\n                        }\n                        return inner",
                "return line",
            ),
            (
                "skip_inner_marker_guard",
                "packages/session/session-title-first-prompt-llm/src/index.at",
                "var has_inner_marker = stf_contains_str(inner.clone(), marker)",
                "var has_inner_marker = false",
            ),
            (
                "skip_floor_effort_selection",
                "packages/session/session-title-first-prompt-llm/src/index.at",
                'return stf_gp(efforts.arr_get(0), "id")',
                "return JsVal.of_undefined()",
            ),
            (
                "skip_tool_calls_finish_reject",
                "packages/session/session-title-first-prompt-llm/src/index.at",
                '} else if fkind == "tool-calls" {',
                '} else if fkind == "__never__" {',
            ),
            (
                "skip_target_words_validation",
                "packages/session/session-title-first-prompt-llm/src/index.at",
                'out.set_str("targetWords", stf_assert_target("targetWords", target_words))',
                'out.set_str("targetWords", target_words)',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-158-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "158",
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
        with tempfile.TemporaryDirectory(prefix="dsh-158-cmp-") as td:
            res = _run_verify(
                "compare",
                "158",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=158", res.stdout)


if __name__ == "__main__":
    unittest.main()
