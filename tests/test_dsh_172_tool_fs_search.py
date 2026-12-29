from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DSH_REPO = Path("D:/github/deepseek-harness")
sys.path.insert(0, str(ROOT / "tools" / "dsh"))

import verify  # noqa: E402

PLAN_ID = "172"
AUTO_SPEC_FILES = [
    "packages/fs/tool-fs-search/src/glob.at",
    "packages/fs/tool-fs-search/src/grep.at",
    "packages/fs/tool-fs-search/src/index.at",
]

MUTATIONS = [
    (
        "skip_glob_vcs_prune_contents",
        "packages/fs/tool-fs-search/src/glob.at",
        'parts.arr_push(JsVal.of_str("--glob=!**/" + name + "/**"))',
        'var _skip_vcs_contents = name',
    ),
    (
        "skip_glob_sampling_round_robin",
        "packages/fs/tool-fs-search/src/glob.at",
        "if total != seen {",
        "if false {",
    ),
    (
        "allow_grep_negated_include",
        "packages/fs/tool-fs-search/src/grep.at",
        'if include.len() > 0 && include.slice(0, 1).to(Str) == "!" {',
        "if false {",
    ),
    (
        "skip_grep_strip_eol",
        "packages/fs/tool-fs-search/src/grep.at",
        "return s.slice(0, n - 2).to(Str)",
        "return s",
    ),
    (
        "skip_index_grace_max_check",
        "packages/fs/tool-fs-search/src/index.at",
        "if idx_is_safe_pos_int_float(gfv) && gfv > MAX_TIMER_DELAY_F64 {",
        "if false {",
    ),
]


def _run_verify(cmd: str, repo_root: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            sys.executable,
            "-B",
            str(repo_root / "tools" / "dsh" / "verify.py"),
            cmd,
            PLAN_ID,
            "--repo",
            str(DSH_REPO),
        ],
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


class Plan172ToolFsSearchTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify("check-source", ROOT)
        self.assertEqual(res.returncode, 0, msg=res.stdout + res.stderr)
        self.assertIn(f"check-source PASS plan={PLAN_ID}", res.stdout)

        for rel in AUTO_SPEC_FILES:
            raw = (ROOT / rel).read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF detected in {rel}")
            text = raw.decode("utf-8")
            for tok in ("use.rs", 'extern "C"', "prop_own_value"):
                self.assertNotIn(tok, text, f"forbidden token {tok!r} in {rel}")

        pkg_rs = list((ROOT / "packages/fs/tool-fs-search").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-172-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/fs/tool-fs-search", copy / "packages/fs/tool-fs-search")
            target = copy / "packages/fs/tool-fs-search/src/glob.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace("pub const GLOB_MAX_RESULTS int = 100", "pub const _TAMPERED int = 100", 1),
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0, "tampered symbol must fail check-source")

    def test_03_mutations_killed(self) -> None:
        for name, rel, anchor, replacement in MUTATIONS:
            with self.subTest(mutation=name):
                path = ROOT / rel
                original = path.read_bytes()
                try:
                    src = original.decode("utf-8")
                    self.assertEqual(src.count(anchor), 1, f"anchor {name} not unique")
                    path.write_bytes(src.replace(anchor, replacement, 1).encode("utf-8"))
                    res = _run_verify("compare", ROOT)
                    combined = res.stdout + res.stderr
                    self.assertNotEqual(res.returncode, 0, f"mutation {name} survived!\n{combined}")
                    self.assertIn("TS vs Auto divergence", combined, f"mutation {name} failed for wrong reason:\n{combined}")
                finally:
                    path.write_bytes(original)

    def test_04_compare_parity(self) -> None:
        res = _run_verify("compare", ROOT)
        self.assertEqual(res.returncode, 0, msg=res.stdout + res.stderr)
        self.assertIn(f"compare PASS plan={PLAN_ID}", res.stdout)
        self.assertIn("traces=6", res.stdout)


if __name__ == "__main__":
    unittest.main()
