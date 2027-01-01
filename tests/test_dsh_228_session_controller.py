"""End-to-end verification tests for PLAN-228 (@deepseek-ai/dsh-api-session-controller Batch 8, 40/40 closure)."""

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


class Plan228SessionControllerTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "228",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=228", res.stdout)

        checked = [
            ROOT / "packages/api/session-controller/pac.at",
            ROOT / "packages/api/session-controller/src/index.at",
            ROOT / "packages/api/session-controller/tests/dsh_session_controller.spec.at",
            ROOT / "tools/dsh/probes/dsh-session-controller.ts",
            ROOT / "tools/dsh/probes/dsh-session-controller-types.ts",
            ROOT / "upstream/maps/packages/api/session-controller/src/index.toml",
        ]
        for p in checked:
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF detected in {p}")
            text = raw.decode("utf-8")
            for marker in FORBIDDEN_MARKERS:
                self.assertNotIn(marker, text, f"forbidden marker {marker!r} in {p}")
        rs_files = list((ROOT / "packages/api/session-controller").rglob("*.rs"))
        self.assertEqual(rs_files, [], f"unexpected .rs files: {rs_files}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-228-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "6303340cd817c56724cda0cd13f62abafb0cd78c"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "228",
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
                "resolve_resource_allow_both_sid_and_address",
                "packages/api/session-controller/src/index.at",
                '            if req_sid.tag() != TAG_UNDEF && address.tag() != TAG_UNDEF {\n                throw_js_val(sc_make_err("Session resource request must not contain both sessionId and address"))\n            }',
                "            if false {\n                var _x = 0\n            }",
            ),
            (
                "list_skip_remote_access_filter",
                "packages/api/session-controller/src/index.at",
                "        if sc_allows_session(ctx_js.share(), sid) {\n            out.arr_push(item)\n        }",
                "        if true {\n            out.arr_push(item)\n        }",
            ),
            (
                "verify_desktop_path_allow_empty",
                "packages/api/session-controller/src/index.at",
                '    if path.len() == 0 {\n        return promise_reject(remote_error_create("gateway/bad-request", "A non-empty file path is required", JsVal.of_object(), JsVal.of_undefined()))\n    }',
                "    if false {\n        var _x = 0\n    }",
            ),
            (
                "map_desktop_err_skip_aborted",
                "packages/api/session-controller/src/index.at",
                '    if sc_is_aborted(signal) {\n        return remote_error_create("gateway/cancelled", cancel_msg, JsVal.of_object(), JsVal.of_undefined())\n    }',
                "    if false {\n        var _x = 0\n    }",
            ),
            (
                "fork_skip_migration_required_gate",
                "packages/api/session-controller/src/index.at",
                '        if !is_nullable(stored.share()) && sc_str(sc_gp(stored, "formatStatus")) == "migration-required" {',
                "        if false {",
            ),
            (
                "prompt_allow_whitespace_only",
                "packages/api/session-controller/src/index.at",
                '        if clen > 0 && !has_prompt_content(content) {',
                "        if false {",
            ),
            (
                "prompt_skip_canonical_tz_validation",
                "packages/api/session-controller/src/index.at",
                '            canon_tz = canonical_client_time_zone(sc_str(raw_tz.share()))\n            if canon_tz.tag() == TAG_UNDEF {',
                '            canon_tz = raw_tz.share()\n            if false {',
            ),
            (
                "control_skip_projection_access_filter",
                "packages/api/session-controller/src/index.at",
                "            if sc_allows_session(ctx_js.share(), sc_gp(frame.share(), \"sessionId\")) {",
                "            if true {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-228-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "228",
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
        with tempfile.TemporaryDirectory(prefix="dsh-228-cmp-") as td:
            res = _run_verify(
                "compare",
                "228",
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
            self.assertIn("compare PASS plan=228", res.stdout)


if __name__ == "__main__":
    unittest.main()
