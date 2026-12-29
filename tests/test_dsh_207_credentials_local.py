"""Verification harness for PLAN-207: @deepseek-ai/dsh-credentials-local (full package 1/1)."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERIFY = ROOT / "tools" / "dsh" / "verify.py"
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def _make_isolated_root(dest: Path) -> Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(
            ROOT / rel,
            dest / rel,
            ignore=shutil.ignore_patterns("__pycache__", ".tmp-*", "target"),
        )
    return dest


def _run_verify(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan207CredentialsLocalTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-207-src-") as td:
            res = _run_verify(
                "check-source",
                "207",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=207", res.stdout)

        pkg_root = ROOT / "packages" / "credentials" / "credentials-local"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-207-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "c767adea73ca15db08b6e57d6bf0d673d2e86f57"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "207",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
                "--out-dir",
                str(out_dir),
            )
            self.assertNotEqual(res.returncode, 0, "tampered blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "wrong_default_debounce_ms",
                "packages/credentials/credentials-local/src/index.at",
                'out.set_str("debounceMs", JsVal.of_int(100))',
                'out.set_str("debounceMs", JsVal.of_int(50))',
            ),
            (
                "wrong_mask_hidden_threshold",
                "packages/credentials/credentials-local/src/index.at",
                "if hidden < 8 {",
                "if hidden < 20 {",
            ),
            (
                "env_beats_file_precedence",
                "packages/credentials/credentials-local/src/index.at",
                '        if cl_has_own(r_vals.share(), ref_s.clone()) {\n            var stored = cl_gp(r_vals, ref_s.clone())\n            if stored.tag() == TAG_STR {\n                var r = JsVal.of_object()\n                r.set_str("value", stored)\n                r.set_str("source", JsVal.of_str("file"))\n                return promise_resolve(r)\n            }\n        }',
                "        if false {\n        }",
            ),
            (
                "wrong_migration_indent",
                "packages/credentials/credentials-local/src/index.at",
                'body = body + "  " + ol',
                'body = body + "    " + ol',
            ),
            (
                "allow_empty_set_value",
                "packages/credentials/credentials-local/src/index.at",
                'if val_v.tag() != TAG_STR || val_v.as_str().len() == 0 {',
                "if val_v.tag() != TAG_STR {",
            ),
            (
                "skip_grant_non_finite_check",
                "packages/credentials/credentials-local/src/index.at",
                "if value.is_finite_number() {",
                "if true {",
            ),
            (
                "skip_absent_unset_guard",
                "packages/credentials/credentials-local/src/index.at",
                "if val_v.tag() == TAG_UNDEF && !has_existing {",
                "if false {",
            ),
            (
                "skip_inline_flow_map_set",
                "packages/credentials/credentials-local/src/index.at",
                "fobj.set_str(key, value)",
                "var _noop_f = 0",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-207-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "207",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(out_dir),
                )
                return (name, res.returncode, res.stdout + "\n" + res.stderr)

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, combined in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!")
            self.assertIn("TS vs Auto divergence", combined, f"mutation {name} failed wrong way:\n{combined}")

    def test_04_compare_full(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-207-cmp-") as td:
            res = _run_verify(
                "compare",
                "207",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=207", res.stdout)


if __name__ == "__main__":
    unittest.main()
