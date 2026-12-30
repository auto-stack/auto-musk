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

PLAN_ID = "191"
AUTO_SPEC_FILES = [
    "packages/fs/tool-fs/src/error.at",
    "packages/fs/tool-fs/src/image_error.at",
    "packages/fs/tool-fs/src/mutation_result.at",
    "packages/fs/tool-fs/src/session_cwd.at",
    "packages/fs/tool-fs/src/read_target.at",
    "packages/fs/tool-fs/src/diff.at",
    "packages/fs/tool-fs/src/sandbox.at",
]

MUTATIONS = [
    (
        "wrong_not_observed_msg",
        "packages/fs/tool-fs/src/error.at",
        '"cannot modify \\"" + display_path + "\\": file has not been read \\u{2014} read the file, then retry"',
        '"cannot modify \\"" + display_path + "\\": unread"',
    ),
    (
        "wrong_image_error_name",
        "packages/fs/tool-fs/src/image_error.at",
        'var _dn = define_data_descriptor(inst.share(), JsKey.str("name"), JsVal.of_str("ImageInputError"), true, false, true)',
        'var _dn = define_data_descriptor(inst.share(), JsKey.str("name"), JsVal.of_str("ImageError"), true, false, true)',
    ),
    (
        "wrong_not_found_code",
        "packages/fs/tool-fs/src/read_target.at",
        '"FS_NOT_FOUND"',
        '"FS_MISSING"',
    ),
    (
        "wrong_diff_context",
        "packages/fs/tool-fs/src/diff.at",
        "pub const DIFF_CONTEXT int = 3",
        "pub const DIFF_CONTEXT int = 1",
    ),
    (
        "wrong_sandbox_missing_msg",
        "packages/fs/tool-fs/src/sandbox.at",
        '"tool-fs: the mounted filesystem confines but ctx.sandboxPolicy is missing"',
        '"tool-fs: missing sandboxPolicy"',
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


class Plan191ToolFsCoreTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/fs/tool-fs").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-191-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/fs/tool-fs", copy / "packages/fs/tool-fs")
            target = copy / "packages/fs/tool-fs/src/error.at"
            target.write_text(
                target.read_text(encoding="utf-8") + "\n// tamper\nuse.rs.fake\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutation_parity(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-191-{name}-") as td:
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
