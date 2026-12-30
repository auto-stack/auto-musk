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

PLAN_ID = "192"
AUTO_SPEC_FILES = [
    "packages/fs/tool-fs/src/read_render.at",
    "packages/fs/tool-fs/src/read_image.at",
    "packages/fs/tool-fs/src/read.at",
]

MUTATIONS = [
    (
        "wrong_read_max_bytes",
        "packages/fs/tool-fs/src/read_render.at",
        "pub const READ_MAX_BYTES int = 51200",
        "pub const READ_MAX_BYTES int = 40960",
    ),
    (
        "wrong_eof_footer",
        "packages/fs/tool-fs/src/read_render.at",
        'footer = "(End of file - total " + total_lines.to(Str) + " lines)"',
        'footer = "(EOF - total " + total_lines.to(Str) + " lines)"',
    ),
    (
        "wrong_webp_sig",
        "packages/fs/tool-fs/src/read_image.at",
        'if ri_match_ascii(bytes, 0, "RIFF") && ri_match_ascii(bytes, 8, "WEBP") {',
        'if ri_match_ascii(bytes, 0, "RIFF") && ri_match_ascii(bytes, 8, "WEBQ") {',
    ),
    (
        "wrong_read_limit",
        "packages/fs/tool-fs/src/read.at",
        "pub const READ_LIMIT int = 2000",
        "pub const READ_LIMIT int = 1000",
    ),
    (
        "wrong_img_call_title",
        "packages/fs/tool-fs/src/read_image.at",
        'v_out.set_str("title", JsVal.of_str("Read image " + fp))',
        'v_out.set_str("title", JsVal.of_str("Open image " + fp))',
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


class Plan192ToolFsReadTest(unittest.TestCase):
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
        with tempfile.TemporaryDirectory(prefix="auto-musk-192-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/fs/tool-fs", copy / "packages/fs/tool-fs")
            target = copy / "packages/fs/tool-fs/src/read_render.at"
            target.write_text(
                target.read_text(encoding="utf-8") + "\n// tamper\nuse.rs.fake\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutation_parity(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-192-{name}-") as td:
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
