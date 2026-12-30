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

PLAN_ID = "187"
AUTO_SPEC_FILES = [
    "packages/terminal/terminal-bash/src/config.at",
    "packages/terminal/terminal-bash/src/sanitize.at",
]

MUTATIONS = [
    (
        "wrong_default_bash_shell",
        "packages/terminal/terminal-bash/src/config.at",
        'pub const DEFAULT_BASH_SHELL Str = "/bin/bash"',
        'pub const DEFAULT_BASH_SHELL Str = "/bin/sh"',
    ),
    (
        "wrong_validate_handoff_msg",
        "packages/terminal/terminal-bash/src/config.at",
        '"terminal-bash: handoffGraceMs must be at least pollIntervalMs so one readiness poll runs inside the grace window"',
        '"terminal-bash: handoffGraceMs invalid"',
    ),
    (
        "wrong_prompt_marker_prefix",
        "packages/terminal/terminal-bash/src/sanitize.at",
        'pub const PROMPT_MARKER_PREFIX Str = "133;D;"',
        'pub const PROMPT_MARKER_PREFIX Str = "133;C;"',
    ),
    (
        "wrong_controlled_prompt",
        "packages/terminal/terminal-bash/src/sanitize.at",
        'pub const CONTROLLED_PROMPT Str = "dsh> "',
        'pub const CONTROLLED_PROMPT Str = "$ "',
    ),
    (
        "wrong_normalize_strip_bel",
        "packages/terminal/terminal-bash/src/sanitize.at",
        '        } else if cp == 7 {\n            // strip BEL',
        '        } else if cp == 7 {\n            out = out + "!"',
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


class Plan187TerminalBashCoreTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/terminal/terminal-bash").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-187-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/terminal/terminal-bash", copy / "packages/terminal/terminal-bash")
            target = copy / "packages/terminal/terminal-bash/src/config.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace(
                    '"/bin/bash"', '"/bin/bash_tampered"'
                )
                + "\n// use.rs\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-187-mut-{name}-") as td:
                    copy = Path(td) / "repo"
                    shutil.copytree(ROOT / "upstream", copy / "upstream")
                    shutil.copytree(ROOT / "tools", copy / "tools")
                    shutil.copytree(ROOT / "packages", copy / "packages")
                    shutil.copytree(ROOT / "vendor", copy / "vendor")
                    p = copy / rel
                    text = p.read_text(encoding="utf-8")
                    self.assertEqual(text.count(old), 1, f"{name}: anchor not unique")
                    p.write_text(text.replace(old, new, 1), encoding="utf-8")
                    res = _run_verify("compare", copy)
                    self.assertNotEqual(res.returncode, 0, f"{name} survived!")
                    combined = res.stdout + res.stderr
                    self.assertIn("TS vs Auto divergence", combined, f"{name} did not fail on divergence: {combined[-800:]}")

    def test_04_compare_parity(self) -> None:
        res = _run_verify("compare", ROOT)
        self.assertEqual(res.returncode, 0, msg=res.stdout + res.stderr)
        self.assertIn(f"compare PASS plan={PLAN_ID}", res.stdout)
        self.assertIn("traces=6", res.stdout)


if __name__ == "__main__":
    unittest.main()
