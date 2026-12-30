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

PLAN_ID = "177"
AUTO_SPEC_FILES = [
    "packages/host/directory-picker-browse/src/index.at",
]

MUTATIONS = [
    (
        "accept_driveless_win_path",
        "packages/host/directory-picker-browse/src/index.at",
        "if n >= 3 && bd_is_alpha(path.char_at(0).to_codepoint()) && path.char_at(1).to_codepoint() == 58 && bd_is_slash(path.char_at(2).to_codepoint()) {",
        "if (n >= 3 && bd_is_alpha(path.char_at(0).to_codepoint()) && path.char_at(1).to_codepoint() == 58 && bd_is_slash(path.char_at(2).to_codepoint())) || (n >= 1 && bd_is_slash(path.char_at(0).to_codepoint())) {",
    ),
    (
        "wrong_bounded_insert_eviction",
        "packages/host/directory-picker-browse/src/index.at",
        "        window.arr_set(lo, candidate)\n        return true",
        "        window.arr_set(lo, candidate)\n        return false",
    ),
    (
        "wrong_hidden_flag",
        "packages/host/directory-picker-browse/src/index.at",
        'row.set_str("hidden", JsVal.of_bool(bd_starts_with(name, ".")))',
        'row.set_str("hidden", JsVal.of_bool(false))',
    ),
    (
        "wrong_eexist_error_code",
        "packages/host/directory-picker-browse/src/index.at",
        'return promise_reject(directory_picker_error_create("directory-exists", target.clone(), target + " already exists"))',
        'return promise_reject(directory_picker_error_create("directory-create-failed", target.clone(), target + " already exists"))',
    ),
    (
        "wrong_truncated_flag",
        "packages/host/directory-picker-browse/src/index.at",
        'st.set_str("truncated", bd_gp(st.share(), "evicted"))',
        'st.set_str("truncated", JsVal.of_bool(false))',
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


class Plan177DirectoryPickerBrowseTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/host/directory-picker-browse").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-177-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/host/directory-picker-browse", copy / "packages/host/directory-picker-browse")
            target = copy / "packages/host/directory-picker-browse/src/index.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace("pub fn fully_qualified", "pub fn _tampered_fq", 1),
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
