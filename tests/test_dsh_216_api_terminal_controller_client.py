"""Verification harness for PLAN-216: @deepseek-ai/dsh-api-terminal-controller Client (16/16 closure)."""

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


class Plan216ApiTerminalControllerClientTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-216-src-") as td:
            res = _run_verify(
                "check-source",
                "216",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=216", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "terminal-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-216-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "e9fa8af7305d796bf1da82fafa243d824702a60b"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "216",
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
                "bindings_skip_id_validation",
                "packages/api/terminal-controller/src/client/bindings.at",
                "if tc_client_valid_id(id_s.clone()) {",
                "if true {",
            ),
            (
                "close_requests_skip_key_match",
                "packages/api/terminal-controller/src/client/close_requests.at",
                'if !cr_is_request(parsed.share()) || key != CLOSE_PREFIX + cr_str(cr_gp(parsed.share(), "id")) {',
                "if !cr_is_request(parsed.share()) {",
            ),
            (
                "retention_skip_failed_check",
                "packages/api/terminal-controller/src/client/retention.at",
                "if fail.tag() != TAG_UNDEF {",
                "if false {",
            ),
            (
                "inventory_skip_roster_prune",
                "packages/api/terminal-controller/src/client/inventory.at",
                "if !inv_has_own(roster.share(), kid.clone()) && !inv_has_own(ud.share(), kid.clone()) {",
                "if false {",
            ),
            (
                "roster_skip_latest_replay",
                "packages/api/terminal-controller/src/client/roster.at",
                "if latest.tag() != TAG_UNDEF {",
                "if false {",
            ),
            (
                "model_skip_input_byte_limit",
                "packages/api/terminal-controller/src/client/model.at",
                'if tv_i32(tv_gp(att.share(), "bytes")) + bytes > max_in {',
                "if false {",
            ),
            (
                "model_skip_ack_refusal_readonly",
                "packages/api/terminal-controller/src/client/model.at",
                'if tv_gp(frame, "refusal").tag() != TAG_UNDEF {',
                "if false {",
            ),
            (
                "index_skip_session_not_found_swallow",
                "packages/api/terminal-controller/src/client/index.at",
                'if re.tag() != TAG_UNDEF && ct_str(ct_gp(re, "code")) == "session/not-found" {',
                "if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-216-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "216",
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

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, combined in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!")
            self.assertIn("TS vs Auto divergence", combined, f"mutation {name} failed wrong way:\n{combined}")

    def test_04_compare_full(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-216-cmp-") as td:
            res = _run_verify(
                "compare",
                "216",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=216", res.stdout)


if __name__ == "__main__":
    unittest.main()
