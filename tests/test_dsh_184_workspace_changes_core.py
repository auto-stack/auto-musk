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

PLAN_ID = "184"
AUTO_SPEC_FILES = [
    "packages/deliverables/workspace-changes/src/types.at",
    "packages/deliverables/workspace-changes/src/numstat.at",
    "packages/deliverables/workspace-changes/src/paths.at",
    "packages/deliverables/workspace-changes/src/compare.at",
    "packages/deliverables/workspace-changes/src/capture.at",
    "packages/deliverables/workspace-changes/src/git.at",
]

MUTATIONS = [
    (
        "wrong_home_tilde_prefix",
        "packages/deliverables/workspace-changes/src/paths.at",
        '    if home != "" && is_inside(home.clone(), absolute.clone()) {\n        return "~/" + to_posix(wp_relative(home, absolute))\n    }',
        '    if home != "" && is_inside(home.clone(), absolute.clone()) {\n        return "$" + to_posix(wp_relative(home, absolute))\n    }',
    ),
    (
        "wrong_numstat_binary_flag",
        "packages/deliverables/workspace-changes/src/numstat.at",
        '        var is_binary = added_s == "-"',
        '        var is_binary = added_s == "?"',
    ),
    (
        "wrong_compare_context_lines",
        "packages/deliverables/workspace-changes/src/compare.at",
        'const CONTEXT_LINES int = 3',
        'const CONTEXT_LINES int = 2',
    ),
    (
        "wrong_capture_same_absent",
        "packages/deliverables/workspace-changes/src/capture.at",
        '    if ka == "absent" || kb == "absent" {\n        return ka == kb\n    }',
        '    if ka == "absent" || kb == "absent" {\n        return false\n    }',
    ),
    (
        "wrong_git_literal_pathspecs",
        "packages/deliverables/workspace-changes/src/git.at",
        '    env.set_str("GIT_LITERAL_PATHSPECS", JsVal.of_str("1"))',
        '    env.set_str("GIT_LITERAL_PATHSPECS", JsVal.of_str("0"))',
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


class Plan184WorkspaceChangesCoreTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/deliverables/workspace-changes").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-184-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/deliverables/workspace-changes", copy / "packages/deliverables/workspace-changes")
            target = copy / "packages/deliverables/workspace-changes/src/git.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace(
                    '"GIT_LITERAL_PATHSPECS"', '"GIT_LITERAL_PATHSPECS_TAMPERED"'
                )
                + "\n// use.rs\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-184-mut-{name}-") as td:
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
