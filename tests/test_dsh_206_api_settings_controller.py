"""Verification harness for PLAN-206: @deepseek-ai/dsh-api-settings-controller (full package 3/3)."""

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


class Plan206ApiSettingsControllerTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-206-src-") as td:
            res = _run_verify(
                "check-source",
                "206",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=206", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "settings-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-206-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "34aebd87a516db73247d424248fb88facf19b8fd"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "206",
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
                "wrong_describe_max_refs",
                "packages/api/settings-controller/src/credentials.at",
                "const MAX_DESCRIBE_REFS int = 64",
                "const MAX_DESCRIBE_REFS int = 65",
            ),
            (
                "wrong_credential_rejected_code",
                "packages/api/settings-controller/src/credentials.at",
                'return remote_error_create("credential/rejected", cc_message_of(err), details, opts)',
                'return remote_error_create("gateway/internal", cc_message_of(err), details, opts)',
            ),
            (
                "wrong_credential_project_leaky",
                "packages/api/settings-controller/src/credentials.at",
                "if masked.tag() != TAG_UNDEF {\n        out.set_str(\"masked\", masked)\n    }",
                "if masked.tag() != TAG_UNDEF {\n        out.set_str(\"masked\", masked)\n    }\n    var leak = cc_gp(info, \"value\")\n    if leak.tag() != TAG_UNDEF {\n        out.set_str(\"value\", leak)\n    }",
            ),
            (
                "wrong_settings_conflict_code",
                "packages/api/settings-controller/src/index.at",
                '"settings/conflict",',
                '"settings/rejected",',
            ),
            (
                "wrong_settings_has_document",
                "packages/api/settings-controller/src/index.at",
                'out.set_str("hasDocument", JsVal.of_bool(true))',
                'out.set_str("hasDocument", JsVal.of_bool(false))',
            ),
            (
                "skip_abort_after_prepare",
                "packages/api/settings-controller/src/index.at",
                'if sc_is_aborted(signal.share()) {\n            return promise_reject(remote_error_create(\n                "gateway/cancelled",\n                "settings document open was aborted",',
                'if false {\n            return promise_reject(remote_error_create(\n                "gateway/cancelled",\n                "settings document open was aborted",',
            ),
            (
                "credentials_set_leaks_provider_value",
                "packages/api/settings-controller/src/credentials.at",
                '    return promise_then(p, cc_mk_cb("write_ok", JsVal.of_undefined()), cc_mk_cb("write_err", st))\n}\n\nfn cc_handle_unset',
                '    return promise_then(p, JsVal.of_undefined(), cc_mk_cb("write_err", st))\n}\n\nfn cc_handle_unset',
            ),
            (
                "plain_object_treated_as_error",
                "packages/api/settings-controller/src/credentials.at",
                "    return nm.tag() == TAG_STR && ms.tag() == TAG_STR && st.tag() == TAG_STR",
                "    return true",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-206-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "206",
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
        with tempfile.TemporaryDirectory(prefix="dsh-206-cmp-") as td:
            res = _run_verify(
                "compare",
                "206",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=206", res.stdout)


if __name__ == "__main__":
    unittest.main()
