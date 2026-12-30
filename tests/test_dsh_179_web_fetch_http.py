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

PLAN_ID = "179"
AUTO_SPEC_FILES = [
    "packages/web/web-fetch-http/src/policy.at",
    "packages/web/web-fetch-http/src/provider.at",
    "packages/web/web-fetch-http/src/index.at",
]

MUTATIONS = [
    (
        "wrong_max_url_length",
        "packages/web/web-fetch-http/src/policy.at",
        "pub const WEB_FETCH_MAX_URL_LENGTH int = 2048",
        "pub const WEB_FETCH_MAX_URL_LENGTH int = 1024",
    ),
    (
        "wrong_local_provider_id",
        "packages/web/web-fetch-http/src/provider.at",
        'pub const LOCAL_FETCH_PROVIDER_ID Str = "http"',
        'pub const LOCAL_FETCH_PROVIDER_ID Str = "http-bad"',
    ),
    (
        "skip_exact_at_cap_flag",
        "packages/web/web-fetch-http/src/provider.at",
        "if val_len.to(f64) > remaining_f {",
        "if val_len.to(f64) >= remaining_f {",
    ),
    (
        "wrong_plugin_name",
        "packages/web/web-fetch-http/src/index.at",
        'pub const name Str = "web-fetch-http"',
        'pub const name Str = "web-fetch-http-wrong"',
    ),
    (
        "wrong_default_timeout",
        "packages/web/web-fetch-http/src/index.at",
        'dict.set_str("timeoutMs", schema_number().default_val(JsVal.of_int(30000)).raw)',
        'dict.set_str("timeoutMs", schema_number().default_val(JsVal.of_int(15000)).raw)',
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


class Plan179WebFetchHttpTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/web/web-fetch-http").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-179-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/web/web-fetch-http", copy / "packages/web/web-fetch-http")
            target = copy / "packages/web/web-fetch-http/src/index.at"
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
