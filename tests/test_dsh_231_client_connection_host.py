"""End-to-end verification tests for PLAN-231 (@deepseek-ai/dsh-client-connection Batch 2, Host 3/18)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
VERIFY = ROOT / "tools" / "dsh" / "verify.py"

FORBIDDEN_MARKERS = ('extern "C"', "use.rs", "prop_own_value")


def _run_verify(*args: str, root: Path = ROOT) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=str(root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def _make_isolated_root(dest: Path) -> Path:
    def ignore(_dir: str, names: list[str]) -> set[str]:
        return {n for n in names if n in {".git", ".worktrees", ".wt", "target", "__pycache__", "node_modules"}}

    for name in ("upstream", "vendor", "packages", "tools"):
        src = ROOT / name
        if src.exists():
            shutil.copytree(src, dest / name, ignore=ignore)
    return dest


class Plan231ClientConnectionHostTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "231",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=231", res.stdout)

        checked = [
            ROOT / "packages/client/connection/src/http_bridge.at",
            ROOT / "packages/client/connection/src/rpc_host.at",
            ROOT / "packages/client/connection/src/index.at",
            ROOT / "packages/client/connection/tests/dsh_client_connection_host.spec.at",
            ROOT / "tools/dsh/probes/dsh-client-connection-host.ts",
            ROOT / "tools/dsh/probes/dsh-client-connection-host-types.ts",
            ROOT / "upstream/maps/packages/client/connection/src/http-bridge.toml",
            ROOT / "upstream/maps/packages/client/connection/src/rpc-host.toml",
            ROOT / "upstream/maps/packages/client/connection/src/index.toml",
        ]
        for p in checked:
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF detected in {p}")
            text = raw.decode("utf-8")
            for marker in FORBIDDEN_MARKERS:
                self.assertNotIn(marker, text, f"forbidden marker {marker!r} in {p}")
        rs_files = list((ROOT / "packages/client/connection").rglob("*.rs"))
        self.assertEqual(rs_files, [], f"unexpected .rs files: {rs_files}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-231-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "d563cd40e83f6048dd993f297650f821f6921d62"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "231",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
            )
            self.assertNotEqual(res.returncode, 0, "tampered source_blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "bridge_skip_declared_413",
                "packages/client/connection/src/http_bridge.at",
                "        if cl >= 0.0d && cl > max_bytes {",
                "        if false {",
            ),
            (
                "bridge_write_after_abort",
                "packages/client/connection/src/http_bridge.at",
                "        if ab.tag() == TAG_BOOL && ab.as_bool() {\n            return hb_pump_resp_next(st)\n        }",
                "        if false {\n            return hb_pump_resp_next(st)\n        }",
            ),
            (
                "rpc_host_allow_api_channel",
                "packages/client/connection/src/rpc_host.at",
                "    return channel != API_PATH",
                "    return true",
            ),
            (
                "rpc_host_skip_media_type_415",
                "packages/client/connection/src/rpc_host.at",
                '        if rh_media_type(ct) != "application/json" {',
                "        if false {",
            ),
            (
                "rpc_host_keep_attachments_on_json",
                "packages/client/connection/src/rpc_host.at",
                '        if rk != "attachments" {',
                "        if true {",
            ),
            (
                "rpc_host_allow_non_owner_exact_route",
                "packages/client/connection/src/rpc_host.at",
                '            if kind.tag() != TAG_STR || kind.as_str() != "owner" {',
                "            if false {",
            ),
            (
                "rpc_host_skip_duplicate_socket_409",
                "packages/client/connection/src/rpc_host.at",
                "        if owns.tag() == TAG_BOOL && owns.as_bool() {\n            var rej = JsVal.of_object()\n            rej.set_str(\"rejection\", JsVal.of_int(409))\n            return rej\n        }",
                "        if false {\n            var rej = JsVal.of_object()\n            rej.set_str(\"rejection\", JsVal.of_int(409))\n            return rej\n        }",
            ),
            (
                "index_skip_image_body_capacity",
                "packages/client/connection/src/index.at",
                "    if max_request_body_bytes < required {",
                "    if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-231-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "231",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(out_dir),
                )
                return name, res.returncode, f"{res.stdout}\n{res.stderr}"

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} wrong error:\n{output}")

    def test_04_compare_full_pass(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-231-cmp-") as td:
            res = _run_verify(
                "compare",
                "231",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(ROOT),
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=231", res.stdout)


if __name__ == "__main__":
    unittest.main()
