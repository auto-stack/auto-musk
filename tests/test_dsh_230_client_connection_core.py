"""End-to-end verification tests for PLAN-230 (@deepseek-ai/dsh-client-connection Batch 1)."""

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


class Plan230ClientConnectionCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "230",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=230", res.stdout)

        checked = [
            ROOT / "packages/client/connection/pac.at",
            ROOT / "packages/client/connection/src/api_path.at",
            ROOT / "packages/client/connection/src/connect_protocol.at",
            ROOT / "packages/client/connection/src/loopback_hostname.at",
            ROOT / "packages/client/connection/src/rpc.at",
            ROOT / "packages/client/connection/src/recovery_config.at",
            ROOT / "packages/client/connection/src/rpc_schema.at",
            ROOT / "packages/client/connection/src/peer.at",
            ROOT / "packages/client/connection/src/api_request_trust.at",
            ROOT / "packages/client/connection/src/browser_auth.at",
            ROOT / "packages/client/connection/tests/dsh_client_connection_core.spec.at",
            ROOT / "tools/dsh/probes/dsh-client-connection-core.ts",
            ROOT / "tools/dsh/probes/dsh-client-connection-core-types.ts",
            ROOT / "upstream/maps/packages/client/connection/src/api-path.toml",
            ROOT / "upstream/maps/packages/client/connection/src/connect-protocol.toml",
            ROOT / "upstream/maps/packages/client/connection/src/loopback-hostname.toml",
            ROOT / "upstream/maps/packages/client/connection/src/rpc.toml",
            ROOT / "upstream/maps/packages/client/connection/src/recovery-config.toml",
            ROOT / "upstream/maps/packages/client/connection/src/rpc-schema.toml",
            ROOT / "upstream/maps/packages/client/connection/src/peer.toml",
            ROOT / "upstream/maps/packages/client/connection/src/api-request-trust.toml",
            ROOT / "upstream/maps/packages/client/connection/src/browser-auth.toml",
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
        with tempfile.TemporaryDirectory(prefix="dsh-230-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "5c8594df6f6c8269dfef5db1faebe4da3f9e9f26"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "230",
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
                "loopback_accept_128",
                "packages/client/connection/src/loopback_hostname.at",
                '    if parts.get(0) != "127" {',
                '    if parts.get(0) != "127" && parts.get(0) != "128" {',
            ),
            (
                "recovery_allow_non_finite",
                "packages/client/connection/src/recovery_config.at",
                "    if !rc_is_finite_number(factor) {",
                "    if false {",
            ),
            (
                "rpc_schema_allow_array_details",
                "packages/client/connection/src/rpc_schema.at",
                "    if !rs_is_plain_record(details.share()) {",
                "    if details.tag() != TAG_OBJECT && details.tag() != TAG_ARRAY {",
            ),
            (
                "peer_skip_abort_on_dispose",
                "packages/client/connection/src/peer.at",
                '        var _r = pr_call_1(pr_gp(life.share(), "abort"), life, err)',
                "        var _r = JsVal.of_undefined()",
            ),
            (
                "trust_skip_cross_site_reject",
                "packages/client/connection/src/api_request_trust.at",
                '    if sfs.tag() == TAG_STR && sfs.as_str() == "cross-site" {',
                "    if false {",
            ),
            (
                "trust_skip_canonical_port_check",
                "packages/client/connection/src/api_request_trust.at",
                "        if art_canonical_authority(entry.clone(), entry_url) == art_to_lower(entry.clone()) {",
                "        if true {",
            ),
            (
                "browser_auth_skip_version_check",
                "packages/client/connection/src/browser_auth.at",
                '        return JsVal.of_bool(p.tag() != TAG_UNDEF && ba_gp(p, "version").as_int() == COOKIE_PAYLOAD_VERSION)',
                "        return JsVal.of_bool(p.tag() != TAG_UNDEF)",
            ),
            (
                "browser_auth_allow_bad_interactions",
                "packages/client/connection/src/browser_auth.at",
                '        if decls.len() > 1 || (interactions != "answer" && interactions != "none") {',
                "        if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-230-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "230",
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
        with tempfile.TemporaryDirectory(prefix="dsh-230-cmp-") as td:
            res = _run_verify(
                "compare",
                "230",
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
            self.assertIn("compare PASS plan=230", res.stdout)


if __name__ == "__main__":
    unittest.main()
