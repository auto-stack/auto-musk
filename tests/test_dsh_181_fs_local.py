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

PLAN_ID = "181"
AUTO_SPEC_FILES = [
    "packages/fs/fs-local/src/index.at",
]

MUTATIONS = [
    (
        "wrong_default_diff_basis",
        "packages/fs/fs-local/src/index.at",
        "pub const DEFAULT_DIFF_BASIS_MAX_BYTES int = 10485760",
        "pub const DEFAULT_DIFF_BASIS_MAX_BYTES int = 1024",
    ),
    (
        "wrong_same_target_code",
        "packages/fs/fs-local/src/index.at",
        'return promise_reject(fs_error_create("cannot move \\"" + disp + "\\" to itself", "FS_SAME_TARGET", JsVal.of_undefined()))',
        'return promise_reject(fs_error_create("cannot move \\"" + disp + "\\" to itself", "FS_IO_ERROR", JsVal.of_undefined()))',
    ),
    (
        "wrong_patch_mismatch_code",
        "packages/fs/fs-local/src/index.at",
        'throw_js_val(fs_error_create("cannot patch \\"" + disp + "\\": hunk at patch line " + line + " (" + stage + ") does not match", "FS_PATCH_MISMATCH", JsVal.of_undefined()))',
        'throw_js_val(fs_error_create("cannot patch \\"" + disp + "\\": hunk at patch line " + line + " (" + stage + ") does not match", "FS_IO_ERROR", JsVal.of_undefined()))',
    ),
    (
        "wrong_empty_lstat_code",
        "packages/fs/fs-local/src/index.at",
        'return promise_reject(fs_error_create("file_path must be a non-empty string", "FS_NOT_FOUND", JsVal.of_undefined()))',
        'return promise_reject(fs_error_create("file_path must be a non-empty string", "FS_IO_ERROR", JsVal.of_undefined()))',
    ),
    (
        "wrong_max_diff_basis_bytes",
        "packages/fs/fs-local/src/index.at",
        "pub const MAX_DIFF_BASIS_BYTES f64 = 536870888.0d",
        "pub const MAX_DIFF_BASIS_BYTES f64 = 999999999.0d",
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


class Plan181FsLocalTest(unittest.TestCase):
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

        pkg_rs = list((ROOT / "packages/fs/fs-local").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-181-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/fs/fs-local", copy / "packages/fs/fs-local")
            target = copy / "packages/fs/fs-local/src/index.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace("pub fn create_local_file_system(", "pub fn _tampered_create(", 1),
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
