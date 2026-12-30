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

PLAN_ID = "194"
AUTO_SPEC_FILES = [
    "packages/fs/tool-fs/src/write.at",
    "packages/fs/tool-fs/src/edit.at",
    "packages/fs/tool-fs/src/index.at",
]

MUTATIONS = [
    (
        "wrong_plugin_name",
        "packages/fs/tool-fs/src/index.at",
        'pub const PLUGIN_NAME Str = "tool-fs"',
        'pub const PLUGIN_NAME Str = "tool-filesystem"',
    ),
    (
        "wrong_create_verb",
        "packages/fs/tool-fs/src/write.at",
        'verb = "Created"',
        'verb = "Wrote"',
    ),
    (
        "wrong_write_call_title",
        "packages/fs/tool-fs/src/write.at",
        '        v_out.set_str("title", JsVal.of_str("Write " + fp))\n        v_out.set_str("diffs", diffs)\n        v_out.set_str("locations", locs)',
        '        v_out.set_str("title", JsVal.of_str("Save " + fp))\n        v_out.set_str("diffs", diffs)\n        v_out.set_str("locations", locs)',
    ),
    (
        "wrong_edit_single_msg",
        "packages/fs/tool-fs/src/edit.at",
        'return "The file " + display_path + " has been updated successfully."',
        'return "Updated " + display_path + "."',
    ),
    (
        "wrong_edit_call_title",
        "packages/fs/tool-fs/src/edit.at",
        '        v_out.set_str("title", JsVal.of_str("Edit " + fp))\n        v_out.set_str("diffs", diffs)\n        v_out.set_str("locations", locs)',
        '        v_out.set_str("title", JsVal.of_str("Modify " + fp))\n        v_out.set_str("diffs", diffs)\n        v_out.set_str("locations", locs)',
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


class Plan194ToolFsTest(unittest.TestCase):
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
        with tempfile.TemporaryDirectory(prefix="auto-musk-194-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/fs/tool-fs", copy / "packages/fs/tool-fs")
            target = copy / "packages/fs/tool-fs/src/index.at"
            target.write_text(
                target.read_text(encoding="utf-8") + "\n// tamper\nuse.rs.fake\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutation_parity(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-194-{name}-") as td:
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
