"""Verification harness for PLAN-205: @deepseek-ai/dsh-api-remote-access (full package 7/7)."""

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


class Plan205ApiRemoteAccessTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-205-src-") as td:
            res = _run_verify(
                "check-source",
                "205",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=205", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "remote-access"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-205-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "98ee668ca4eff322105ec004d48f869dc05c5dc3"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "205",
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
                "wrong_no_allow_reason",
                "packages/api/remote-access/src/index.at",
                'o.set_str("reason", JsVal.of_str("no-allow"))',
                'o.set_str("reason", JsVal.of_str("denied"))',
            ),
            (
                "wrong_policy_failed_reason",
                "packages/api/remote-access/src/index.at",
                'o.set_str("reason", JsVal.of_str("policy-failed"))',
                'o.set_str("reason", JsVal.of_str("failed"))',
            ),
            (
                "include_event_actions_in_snapshot",
                "packages/api/remote-access/src/index.at",
                'if !ra_starts_with(act.clone(), "event:") {',
                "if true {",
            ),
            (
                "skip_baseline_type_check",
                "packages/api/remote-access/src/client/state.at",
                'if tv.tag() != TAG_STR || tv.as_str() != "baseline" {',
                "if false {",
            ),
            (
                "close_owner_on_unavailable",
                "packages/api/remote-access/src/client/state.at",
                'if sk != "owner" {',
                "if true {",
            ),
            (
                "wrong_remote_access_prop_key",
                "packages/api/remote-access/src/client/mount.at",
                'var ra = mt_gp(st, "remoteAccess")',
                'var ra = mt_gp(st, "remote.remoteAccess")',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-205-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "205",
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
        with tempfile.TemporaryDirectory(prefix="dsh-205-cmp-") as td:
            res = _run_verify(
                "compare",
                "205",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=205", res.stdout)


if __name__ == "__main__":
    unittest.main()
