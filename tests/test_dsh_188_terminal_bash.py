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

PLAN_ID = "188"
AUTO_SPEC_FILES = [
    "packages/terminal/terminal-bash/src/session.at",
    "packages/terminal/terminal-bash/src/index.at",
]

MUTATIONS = [
    (
        "wrong_plugin_name",
        "packages/terminal/terminal-bash/src/index.at",
        'pub const PLUGIN_NAME Str = "terminal-bash"',
        'pub const PLUGIN_NAME Str = "terminal-local"',
    ),
    (
        "wrong_no_sandbox_code",
        "packages/terminal/terminal-bash/src/index.at",
        '"NO_SANDBOX",',
        '"SANDBOX_MISSING",',
    ),
    (
        "wrong_invalid_argv_code",
        "packages/terminal/terminal-bash/src/index.at",
        '    if argv.arr_len() == 0 {\n        return promise_reject(make_subprocess_error_js("terminal-bash: sandbox returned empty argv", "SUBPROCESS_INVALID_ARGV", JsVal.of_undefined()))',
        '    if argv.arr_len() == 0 {\n        return promise_reject(make_subprocess_error_js("terminal-bash: sandbox returned empty argv", "INVALID_ARGV", JsVal.of_undefined()))',
    ),
    (
        "wrong_pwsh_no_color",
        "packages/terminal/terminal-bash/src/index.at",
        'out.set_str("NO_COLOR", JsVal.of_str("1"))',
        'out.set_str("NO_COLOR", JsVal.of_str("0"))',
    ),
    (
        "wrong_read_offset_msg",
        "packages/terminal/terminal-bash/src/session.at",
        '"PTY read offset must be a non-negative safe integer"',
        '"PTY read offset invalid"',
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


class Plan188TerminalBashTest(unittest.TestCase):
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
        with tempfile.TemporaryDirectory(prefix="auto-musk-188-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/terminal/terminal-bash", copy / "packages/terminal/terminal-bash")
            target = copy / "packages/terminal/terminal-bash/src/index.at"
            target.write_text(
                target.read_text(encoding="utf-8") + "\n// tamper\nuse.rs.fake\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutation_parity(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-188-{name}-") as td:
                    copy = Path(td) / "repo"
                    shutil.copytree(ROOT / "upstream", copy / "upstream")
                    shutil.copytree(ROOT / "tools", copy / "tools")
                    shutil.copytree(ROOT / "vendor", copy / "vendor")
                    shutil.copytree(ROOT / "packages", copy / "packages")
                    target = copy / rel
                    text = target.read_text(encoding="utf-8")
                    self.assertEqual(text.count(old), 1)
                    target.write_text(text.replace(old, new, 1), encoding="utf-8")
                    res = _run_verify("compare", copy)
                    self.assertNotEqual(res.returncode, 0, msg=f"mutation {name} survived")
                    self.assertIn("TS vs Auto divergence", res.stdout + res.stderr)

    def test_04_compare_parity(self) -> None:
        res = _run_verify("compare", ROOT)
        self.assertEqual(res.returncode, 0, msg=res.stdout + res.stderr)
        self.assertIn(f"compare PASS plan={PLAN_ID}", res.stdout)


if __name__ == "__main__":
    unittest.main()
