"""End-to-end verification tests for PLAN-229 (@deepseek-ai/dsh-api-remotes Host BFF)."""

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


class Plan229ApiRemotesTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "229",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=229", res.stdout)

        checked = [
            ROOT / "packages/api/remotes/pac.at",
            ROOT / "packages/api/remotes/src/types.at",
            ROOT / "packages/api/remotes/src/remote_events.at",
            ROOT / "packages/api/remotes/src/index.at",
            ROOT / "packages/api/remotes/tests/dsh_api_remotes.spec.at",
            ROOT / "tools/dsh/probes/dsh-api-remotes.ts",
            ROOT / "tools/dsh/probes/dsh-api-remotes-types.ts",
            ROOT / "upstream/maps/packages/api/remotes/src/types.toml",
            ROOT / "upstream/maps/packages/api/remotes/src/remote-events.toml",
            ROOT / "upstream/maps/packages/api/remotes/src/index.toml",
        ]
        for p in checked:
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF detected in {p}")
            text = raw.decode("utf-8")
            for marker in FORBIDDEN_MARKERS:
                self.assertNotIn(marker, text, f"forbidden marker {marker!r} in {p}")
        rs_files = list((ROOT / "packages/api/remotes").rglob("*.rs"))
        self.assertEqual(rs_files, [], f"unexpected .rs files: {rs_files}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-229-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "1ede5adf89ad758c9d484a8a41df118b4397c2fa"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "229",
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
                "allowlist_drop_commands_change",
                "packages/api/remotes/src/remote_events.at",
                '        arr.arr_push(re_emit("commands/change"))\n',
                "",
            ),
            (
                "allowlist_summary_reader_return_obj",
                "packages/api/remotes/src/remote_events.at",
                'return proxy_get(first.share(), JsKey.str("sessionId"), first)',
                "return first",
            ),
            (
                "emit_skip_json_validation",
                "packages/api/remotes/src/index.at",
                "        if !is_json_value(item.share()) {\n",
                "        if false {\n",
            ),
            (
                "emit_always_attach_resources_key",
                "packages/api/remotes/src/index.at",
                '        if resources.tag() != TAG_UNDEF {\n            frame.set_str("resources", resources)\n        }',
                '        frame.set_str("resources", resources)',
            ),
            (
                "waterfall_skip_unscoped_delegate",
                "packages/api/remotes/src/index.at",
                "        if carrier_agent.tag() == TAG_UNDEF {\n            return ar_call_0(next_fn, JsVal.of_undefined())\n        }",
                "        if false {\n            return JsVal.of_undefined()\n        }",
            ),
            (
                "waterfall_skip_agent_identity_check",
                "packages/api/remotes/src/index.at",
                "        if agent.tag() == TAG_UNDEF || !agent.same_ref(carrier_agent) {",
                "        if agent.tag() == TAG_UNDEF {",
            ),
            (
                "wf_resolve_always_delegate_next",
                "packages/api/remotes/src/index.at",
                '        if ar_str(ar_gp(outcome.share(), "kind")) == "result" {',
                "        if false {",
            ),
            (
                "queue_end_skip_pending_reject",
                "packages/api/remotes/src/index.at",
                '        if ar_has_own_key(dispatch.share(), "context") {',
                "        if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-229-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "229",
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
        with tempfile.TemporaryDirectory(prefix="dsh-229-cmp-") as td:
            res = _run_verify(
                "compare",
                "229",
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
            self.assertIn("compare PASS plan=229", res.stdout)


if __name__ == "__main__":
    unittest.main()
