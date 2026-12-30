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

PLAN_ID = "183"
AUTO_SPEC_FILES = [
    "packages/shell/bash-local/src/index.at",
]

MUTATIONS = [
    (
        "wrong_env_term_override",
        "packages/shell/bash-local/src/index.at",
        '    out.set_str("TERM", JsVal.of_str("dumb"))',
        '    out.set_str("TERM", JsVal.of_str("xterm"))',
    ),
    (
        "wrong_bash_argv_flag",
        "packages/shell/bash-local/src/index.at",
        '        argv.arr_push(JsVal.of_str("-c"))',
        '        argv.arr_push(JsVal.of_str("-x"))',
    ),
    (
        "wrong_default_on_expiry",
        "packages/shell/bash-local/src/index.at",
        '        on_exp = JsVal.of_str("kill")',
        '        on_exp = JsVal.of_str("none")',
    ),
    (
        "wrong_kill_second_return",
        "packages/shell/bash-local/src/index.at",
        '        if lbe_gp(proc.share(), "status").as_str() != "running" {\n            return JsVal.of_bool(false)\n        }',
        '        if lbe_gp(proc.share(), "status").as_str() != "running" {\n            return JsVal.of_bool(true)\n        }',
    ),
    (
        "wrong_grace_bound_msg",
        "packages/shell/bash-local/src/index.at",
        '        throw_plain_error("Error", "bash-local: graceMs must be no greater than " + MAX_TIMER_DELAY_MS.to(Str))',
        '        throw_plain_error("Error", "bash-local: graceMs invalid")',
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


class Plan183BashLocalTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/shell/bash-local").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-183-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/shell/bash-local", copy / "packages/shell/bash-local")
            target = copy / "packages/shell/bash-local/src/index.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace(
                    '"TERM"', '"TERM_TAMPERED"'
                )
                + "\n// use.rs\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-183-mut-{name}-") as td:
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
