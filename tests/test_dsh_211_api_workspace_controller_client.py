"""Verification harness for PLAN-211: @deepseek-ai/dsh-api-workspace-controller client (full 10/10)."""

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


class Plan211ApiWorkspaceControllerClientTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-211-src-") as td:
            res = _run_verify(
                "check-source",
                "211",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=211", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "workspace-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text)
            self.assertNotIn('extern "C"', text)
            self.assertNotIn("prop_own_value", text)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-211-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_p = tmp_root / "upstream" / "dsh.lock"
            lock_txt = lock_p.read_text(encoding="utf-8")
            tampered = lock_txt.replace(
                'source_blob = "3bbf4670a0d3dce459bd566d47b7b501e20f81f0"',
                'source_blob = "0000000000000000000000000000000000000000"',
                1,
            )
            self.assertNotEqual(tampered, lock_txt)
            lock_p.write_text(tampered, encoding="utf-8")
            out_dir = Path(td) / "out"
            res = _run_verify(
                "check-source",
                "211",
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
                "model_upsert_ignores_older_ts",
                "packages/api/workspace-controller/src/client/model.at",
                "if next_ms == next_ms && cur_ms == cur_ms && next_ms < cur_ms {",
                "if false {",
            ),
            (
                "model_delete_skips_tombstone",
                "packages/api/workspace-controller/src/client/model.at",
                "removed.set_str(wid.clone(), JsVal.of_bool(true))",
                "var _rm_skip = wid.clone()",
            ),
            (
                "model_archive_keeps_pin",
                "packages/api/workspace-controller/src/client/model.at",
                'cm_install_pinned(inner, cm_filter_out_str(cur_pin, cm_gp(st, "sid").as_str()))',
                "cm_install_pinned(inner, cur_pin)",
            ),
            (
                "model_order_skips_optimistic",
                "packages/api/workspace-controller/src/client/model.at",
                "cm_install_order(st.share(), cm_insert_id_before(local_order, wid.as_str(), bid.share()), false)",
                "var _ord_skip = local_order",
            ),
            (
                "service_create_wrong_error_name",
                "packages/api/workspace-controller/src/client/service.at",
                'e.set_str("name", JsVal.of_str("WorkspaceCreateError"))',
                'e.set_str("name", JsVal.of_str("Error"))',
            ),
            (
                "service_archive_wrong_msg_prefix",
                "packages/api/workspace-controller/src/client/service.at",
                'cs_failure_msg("workspace session archive failed", rpc_error.share())',
                'cs_failure_msg("workspace archive failed", rpc_error.share())',
            ),
            (
                "index_wrong_inject_service",
                "packages/api/workspace-controller/src/client/index.at",
                'arr.arr_push(JsVal.of_str("remote.workspace"))',
                'arr.arr_push(JsVal.of_str("remote.job"))',
            ),
            (
                "index_wrong_ended_error_type",
                "packages/api/workspace-controller/src/client/index.at",
                "if acc_v.tag() == TAG_BOOL && acc_v.as_bool() {",
                "if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-211-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "211",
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
        with tempfile.TemporaryDirectory(prefix="dsh-211-cmp-") as td:
            res = _run_verify(
                "compare",
                "211",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=211", res.stdout)


if __name__ == "__main__":
    unittest.main()
