"""Verification test suite for PLAN-224 (`@deepseek-ai/dsh-session-query` Batch 2, 12/12 closure)."""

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


class Plan224SessionQueryTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-224-src-") as td:
            res = _run_verify(
                "check-source",
                "224",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=224", res.stdout)

        pkg_dir = ROOT / "packages" / "session-query" / "session-query"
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
        with tempfile.TemporaryDirectory(prefix="dsh-224-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "dfb11fec65a338654c45feb520b862a6cc489592"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "224",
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
                "corpus_live_skip_header_clone",
                "packages/session-query/session-query/src/corpus.at",
                "var header = cp_deep_clone(cp_gp(session.share(), \"header\"), 0)",
                "var header = cp_gp(session.share(), \"header\")",
            ),
            (
                "corpus_invert_sort_order",
                "packages/session-query/session-query/src/corpus.at",
                "if cur_t > prev_t {",
                "if cur_t < prev_t {",
            ),
            (
                "corpus_project_many_skip_dedup",
                "packages/session-query/session-query/src/corpus.at",
                "if !seen.has_own(JsKey.str(id_s.clone())) {",
                "if true {",
            ),
            (
                "obs_skip_seed_freeze",
                "packages/session-query/session-query/src/observation.at",
                "seed.freeze()",
                "// skip freeze",
            ),
            (
                "obs_skip_lru_evict",
                "packages/session-query/session-query/src/observation.at",
                "if cache.arr_len() <= cap {",
                "if true {",
            ),
            (
                "obs_live_skip_disposed_check",
                "packages/session-query/session-query/src/observation.at",
                "if ob_gp(st.share(), \"disposed\").as_bool() {\n                var shared_st = ob_gp(st, \"shared\")",
                "if false {\n                var shared_st = ob_gp(st, \"shared\")",
            ),
            (
                "engine_allow_negative_read_window",
                "packages/session-query/session-query/src/index.at",
                "if read_window_max < 0 {",
                "if false {",
            ),
            (
                "engine_skip_read_window_clamp",
                "packages/session-query/session-query/src/index.at",
                "if iv < 0 || iv > max_w {",
                "if iv < 0 {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-224-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "224",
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

    def test_04_compare_full_pass(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-224-cmp-") as td:
            res = _run_verify(
                "compare",
                "224",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=224", res.stdout)


if __name__ == "__main__":
    unittest.main()
