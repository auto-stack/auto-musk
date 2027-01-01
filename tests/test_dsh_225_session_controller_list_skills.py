"""End-to-end verification tests for PLAN-225 (@deepseek-ai/dsh-api-session-controller Batch 6)."""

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

FORBIDDEN_MARKERS = ("extern \"C\"", "use.rs", "prop_own_value")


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


class Plan225SessionControllerListSkillsTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "225",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=225", res.stdout)

        checked = [
            ROOT / "packages/api/session-controller/src/skill_catalog.at",
            ROOT / "packages/api/session-controller/src/list.at",
            ROOT / "packages/api/session-controller/tests/dsh_session_controller_list_skills.spec.at",
            ROOT / "tools/dsh/probes/dsh-session-controller-list-skills.ts",
            ROOT / "tools/dsh/probes/dsh-session-controller-list-skills-types.ts",
            ROOT / "upstream/maps/packages/api/session-controller/src/skill-catalog.toml",
            ROOT / "upstream/maps/packages/api/session-controller/src/list.toml",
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
        with tempfile.TemporaryDirectory(prefix="dsh-225-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "830ebe21a9f8371648f137a9ba621ab58b73dd50"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "225",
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
                "skill_catalog_skip_user_invocable_filter",
                "packages/api/session-controller/src/skill_catalog.at",
                "if is_user_invocable(skill.share()) {",
                "if true {",
            ),
            (
                "skill_catalog_skip_not_found_map",
                "packages/api/session-controller/src/skill_catalog.at",
                'if js_instanceof(err.share(), js_session_query_error_ctor()) && skc_str(skc_gp(err.share(), "code")) == "SESSION_QUERY_SESSION_NOT_FOUND" {',
                "if false {",
            ),
            (
                "skill_catalog_skip_async_dispose",
                "packages/api/session-controller/src/skill_catalog.at",
                '        rst.set_str("val", formatted)\n        var dp = skc_dispose_async(lease)',
                '        rst.set_str("val", formatted)\n        var dp = promise_resolve(JsVal.of_undefined())',
            ),
            (
                "list_metadata_always_new_object",
                "packages/api/session-controller/src/list.at",
                "if blank == old_blank && !lpa_changed {",
                "if false {",
            ),
            (
                "list_truncate_ignore_surrogate_pair",
                "packages/api/session-controller/src/list.at",
                "if u >= 0xD800 && u <= 0xDBFF && end_i + 1 < n {",
                "if false {",
            ),
            (
                "list_invert_summary_sort_order",
                "packages/api/session-controller/src/list.at",
                'while j >= 0 && ls_to_f64(ls_gp(items.arr_get(j), "updatedAt")) < cur_u {',
                'while j >= 0 && ls_to_f64(ls_gp(items.arr_get(j), "updatedAt")) > cur_u {',
            ),
            (
                "list_search_skip_invalid_limit_halve",
                "packages/api/session-controller/src/list.at",
                'if req_cursor.tag() == TAG_UNDEFINED && is_sqe && code == "SESSION_QUERY_INVALID_LIMIT" && req_limit > 1 {',
                "if false {",
            ),
            (
                "list_search_skip_surface_current_check",
                "packages/api/session-controller/src/list.at",
                'bm_surf == "current"',
                'true',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-225-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "225",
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
        with tempfile.TemporaryDirectory(prefix="dsh-225-cmp-") as td:
            res = _run_verify(
                "compare",
                "225",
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
            self.assertIn("compare PASS plan=225", res.stdout)


if __name__ == "__main__":
    unittest.main()
