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

PLAN_ID = "178"
AUTO_SPEC_FILES = [
    "packages/skill/skill-office/src/index.at",
]

MUTATIONS = [
    (
        "wrong_plugin_name",
        "packages/skill/skill-office/src/index.at",
        'pub const name Str = "skill-office"',
        'pub const name Str = "skill-office-wrong"',
    ),
    (
        "wrong_provider_name",
        "packages/skill/skill-office/src/index.at",
        'prov.set_str("name", JsVal.of_str("dsh-office"))',
        'prov.set_str("name", JsVal.of_str("dsh-office-bad"))',
    ),
    (
        "skip_python_section_for_docx",
        "packages/skill/skill-office/src/index.at",
        'return skill_name == "office-docx" || skill_name == "office-pptx" || skill_name == "office-xlsx"',
        'return skill_name == "office-pptx" || skill_name == "office-xlsx"',
    ),
    (
        "skip_persistent_invalidation",
        "packages/skill/skill-office/src/index.at",
        'var _iv = so_call_0(inv_fn, control)',
        'var _iv = JsVal.of_undefined()',
    ),
    (
        "skip_warning_dedup",
        "packages/skill/skill-office/src/index.at",
        'if so_get_reported(reported.share(), skill_name.clone()) != failure {',
        'if true {',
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


class Plan178SkillOfficeTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/skill/skill-office").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-178-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/skill/skill-office", copy / "packages/skill/skill-office")
            target = copy / "packages/skill/skill-office/src/index.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace("pub fn apply(", "pub fn _tampered_apply(", 1),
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
