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

PLAN_ID = "186"
AUTO_SPEC_FILES = [
    "packages/shell/bash-sandbox/src/helpers.at",
    "packages/shell/bash-sandbox/src/index.at",
]

MUTATIONS = [
    (
        "wrong_inject_service",
        "packages/shell/bash-sandbox/src/index.at",
        '    out.arr_push(JsVal.of_str("sandboxPolicy"))',
        '    out.arr_push(JsVal.of_str("policy"))',
    ),
    (
        "wrong_full_access_denied_flag",
        "packages/shell/bash-sandbox/src/index.at",
        '        sb.set_str("mode", sbe_gp(st, "mode"))\n        sb.set_str("denied", JsVal.of_bool(false))',
        '        sb.set_str("mode", sbe_gp(st, "mode"))\n        sb.set_str("denied", JsVal.of_bool(true))',
    ),
    (
        "wrong_result_memoization",
        "packages/shell/bash-sandbox/src/index.at",
        '        var cached = sbe_gp(st.share(), "decorated")\n        if cached.tag() != TAG_UNDEF {\n            return cached\n        }',
        '        var cached = sbe_gp(st.share(), "decorated")\n        if false {\n            return cached\n        }',
    ),
    (
        "wrong_runner_failed_flag",
        "packages/shell/bash-sandbox/src/index.at",
        '            if rf {\n                sb.set_str("runnerFailed", JsVal.of_bool(true))\n            }',
        '            if rf {\n                sb.set_str("runnerFailed", JsVal.of_bool(false))\n            }',
    ),
    (
        "wrong_classify_denial_negate",
        "packages/shell/bash-sandbox/src/helpers.at",
        '    return matches_signature(exit_code, stderr_text, signatures)',
        '    return !matches_signature(exit_code, stderr_text, signatures)',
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


class Plan186BashSandboxTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/shell/bash-sandbox").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-186-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/shell/bash-sandbox", copy / "packages/shell/bash-sandbox")
            target = copy / "packages/shell/bash-sandbox/src/index.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace(
                    '"SandboxBashExecutor"', '"SandboxBashExecutorTampered"'
                )
                + "\n// use.rs\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-186-mut-{name}-") as td:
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
