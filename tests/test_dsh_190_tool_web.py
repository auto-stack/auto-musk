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

PLAN_ID = "190"
AUTO_SPEC_FILES = [
    "packages/web/tool-web/src/search.at",
    "packages/web/tool-web/src/index.at",
]

MUTATIONS = [
    (
        "wrong_plugin_name",
        "packages/web/tool-web/src/index.at",
        'pub const PLUGIN_NAME Str = "tool-web"',
        'pub const PLUGIN_NAME Str = "web-tool"',
    ),
    (
        "wrong_default_timeout",
        "packages/web/tool-web/src/index.at",
        "pub const DEFAULT_WEB_TOOL_TIMEOUT_MS int = 30000",
        "pub const DEFAULT_WEB_TOOL_TIMEOUT_MS int = 15000",
    ),
    (
        "wrong_max_results",
        "packages/web/tool-web/src/search.at",
        "pub const WEB_SEARCH_MAX_RESULTS int = 10",
        "pub const WEB_SEARCH_MAX_RESULTS int = 5",
    ),
    (
        "wrong_no_results_msg",
        "packages/web/tool-web/src/search.at",
        'parts.push("No results found.")',
        'parts.push("Empty.")',
    ),
    (
        "wrong_present_call_kind",
        "packages/web/tool-web/src/search.at",
        'out.set_str("kind", JsVal.of_str("search"))\n    out.set_str("rawInput", JsVal.of_str(title))',
        'out.set_str("kind", JsVal.of_str("fetch"))\n    out.set_str("rawInput", JsVal.of_str(title))',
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


class Plan190ToolWebTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/web/tool-web").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-190-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/web/tool-web", copy / "packages/web/tool-web")
            target = copy / "packages/web/tool-web/src/search.at"
            target.write_text(
                target.read_text(encoding="utf-8") + "\n// tamper\nuse.rs.fake\n",
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0)

    def test_03_mutation_parity(self) -> None:
        for name, rel, old, new in MUTATIONS:
            with self.subTest(mutation=name):
                with tempfile.TemporaryDirectory(prefix=f"auto-musk-190-{name}-") as td:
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
