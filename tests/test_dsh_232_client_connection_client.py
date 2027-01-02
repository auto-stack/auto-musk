"""End-to-end verification tests for PLAN-232 (@deepseek-ai/dsh-client-connection Batch 3, Client 6/18 — closes 18/18)."""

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


class Plan232ClientConnectionClientTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "232",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=232", res.stdout)

        checked = [
            ROOT / "packages/client/connection/src/client/random_uuid.at",
            ROOT / "packages/client/connection/src/client/api.at",
            ROOT / "packages/client/connection/src/client/socket.at",
            ROOT / "packages/client/connection/src/client/rpc.at",
            ROOT / "packages/client/connection/src/client/connection.at",
            ROOT / "packages/client/connection/src/client/index.at",
            ROOT / "packages/client/connection/tests/dsh_client_connection_client.spec.at",
            ROOT / "tools/dsh/probes/dsh-client-connection-client.ts",
            ROOT / "tools/dsh/probes/dsh-client-connection-client-types.ts",
            ROOT / "upstream/maps/packages/client/connection/src/client/random-uuid.toml",
            ROOT / "upstream/maps/packages/client/connection/src/client/api.toml",
            ROOT / "upstream/maps/packages/client/connection/src/client/socket.toml",
            ROOT / "upstream/maps/packages/client/connection/src/client/rpc.toml",
            ROOT / "upstream/maps/packages/client/connection/src/client/connection.toml",
            ROOT / "upstream/maps/packages/client/connection/src/client/index.toml",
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
        with tempfile.TemporaryDirectory(prefix="dsh-232-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "501b7280adba3e81497f5027edd3b1db575cf55b"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "232",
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
                "uuid_skip_v4_version_mask",
                "packages/client/connection/src/client/random_uuid.at",
                "        if i == 6 {\n            b = (b & 15) | 64\n        }",
                "        if false {\n            b = (b & 15) | 64\n        }",
            ),
            (
                "socket_skip_wss_upgrade",
                "packages/client/connection/src/client/socket.at",
                '    if scheme == "https" || scheme == "wss" {',
                "    if false {",
            ),
            (
                "rpc_allow_non_api_open",
                "packages/client/connection/src/client/rpc.at",
                '        if channel != "/api" {',
                "        if false {",
            ),
            (
                "rpc_skip_nonnull_placeholder_check",
                "packages/client/connection/src/client/rpc.at",
                "        if existing.tag() != TAG_NULL {",
                "        if false {",
            ),
            (
                "rpc_skip_leftover_fields_check",
                "packages/client/connection/src/client/rpc.at",
                "        if rem.len() != 0 {",
                "        if false {",
            ),
            (
                "controller_skip_backoff_jitter",
                "packages/client/connection/src/client/connection.at",
                "    return cap / 2.0d + cc_random() * (cap / 2.0d)",
                "    return cap",
            ),
            (
                "install_ignore_owns_host_loopback",
                "packages/client/connection/src/client/index.at",
                "    var is_loopback = (owns_host.tag() == TAG_BOOL && owns_host.as_bool()) || is_nullable(page_loc.share())",
                "    var is_loopback = is_nullable(page_loc.share())",
            ),
            (
                "install_skip_single_owner_guard",
                "packages/client/connection/src/client/index.at",
                '        if !is_nullable(ci_gp(st.share(), "owner")) {',
                "        if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-232-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "232",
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
        with tempfile.TemporaryDirectory(prefix="dsh-232-cmp-") as td:
            res = _run_verify(
                "compare",
                "232",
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
            self.assertIn("compare PASS plan=232", res.stdout)


if __name__ == "__main__":
    unittest.main()
