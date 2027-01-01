"""End-to-end verification tests for PLAN-226 (@deepseek-ai/dsh-api-session-controller Batch 7)."""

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


class Plan226SessionControllerAgentCommandsTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "226",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=226", res.stdout)

        checked = [
            ROOT / "packages/api/session-controller/src/agent.at",
            ROOT / "packages/api/session-controller/src/commands.at",
            ROOT / "packages/api/session-controller/tests/dsh_session_controller_agent_commands.spec.at",
            ROOT / "tools/dsh/probes/dsh-session-controller-agent-commands.ts",
            ROOT / "tools/dsh/probes/dsh-session-controller-agent-commands-types.ts",
            ROOT / "upstream/maps/packages/api/session-controller/src/agent.toml",
            ROOT / "upstream/maps/packages/api/session-controller/src/commands.toml",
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
        with tempfile.TemporaryDirectory(prefix="dsh-226-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "921d71cd239421e446fe3e900013cdc52dce7291"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "226",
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
                "agent_subagent_owner_always_false",
                "packages/api/session-controller/src/agent.at",
                'return ag_str(ag_gp(ag_gp(session, "header"), "origin")) == "subagent"',
                "return false",
            ),
            (
                "agent_skip_resume_dedup",
                "packages/api/session-controller/src/agent.at",
                "var resume_p = ag_map_get_str(resumes.share(), session_id.clone())",
                "var resume_p = JsVal.of_undefined()",
            ),
            (
                "agent_skip_cwd_conflict_check",
                "packages/api/session-controller/src/agent.at",
                "if lcwd.tag() != TAG_STR || lcwd.as_str() != rcwd {",
                "if false {",
            ),
            (
                "agent_skip_image_serialization",
                "packages/api/session-controller/src/agent.at",
                '    if idx >= 0 {\n        prev = ag_gp(chains.arr_get(idx), "v")\n    }\n    var result = promise_then(prev, op_fn, JsVal.of_undefined())',
                '    if idx >= 0 {\n        prev = ag_gp(chains.arr_get(idx), "v")\n    }\n    var result = promise_then(promise_resolve(JsVal.of_undefined()), op_fn, JsVal.of_undefined())',
            ),
            (
                "commands_has_prompt_content_accept_ws",
                "packages/api/session-controller/src/commands.at",
                'if pt != "text" || cm_has_non_ws(cm_str(cm_gp(part, "text"))) {',
                "if true {",
            ),
            (
                "commands_create_allow_both_ws_and_cwd",
                "packages/api/session-controller/src/commands.at",
                "if ws_id.tag() != TAG_UNDEFINED && req_cwd.tag() != TAG_UNDEFINED {",
                "if false {",
            ),
            (
                "commands_fork_skip_negative_at_seq",
                "packages/api/session-controller/src/commands.at",
                'return promise_reject(remote_error_create("gateway/bad-request", "atSeq must be a non-negative safe integer", JsVal.of_object(), JsVal.of_undefined()))',
                "at_seq = raw_seq",
            ),
            (
                "commands_update_queue_allow_non_text_edit",
                "packages/api/session-controller/src/commands.at",
                'if cm_str(cm_gp(content.arr_get(i), "type")) != "text" {',
                "if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-226-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "226",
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
        with tempfile.TemporaryDirectory(prefix="dsh-226-cmp-") as td:
            res = _run_verify(
                "compare",
                "226",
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
            self.assertIn("compare PASS plan=226", res.stdout)


if __name__ == "__main__":
    unittest.main()
