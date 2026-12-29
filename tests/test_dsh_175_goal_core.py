from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DSH_REPO = Path("D:/github/deepseek-harness")
sys.path.insert(0, str(ROOT / "tools" / "dsh"))

import verify  # noqa: E402

PLAN_ID = "175"
AUTO_SPEC_FILES = [
    "packages/goal/goal/src/types.at",
    "packages/goal/goal/src/domain.at",
    "packages/goal/goal/src/client.at",
    "packages/goal/goal/src/runtime.at",
    "packages/goal/goal/src/fold.at",
]

MUTATIONS = [
    (
        "wrong_goal_error_name",
        "packages/goal/goal/src/runtime.at",
        'err.set_str("name", JsVal.of_str("GoalError"))',
        'err.set_str("name", JsVal.of_str("WrongError"))',
    ),
    (
        "skip_kebab_case_check",
        "packages/goal/goal/src/fold.at",
        "if code_v.tag() != TAG_STR || !fd_is_lower_kebab_case(code_v.as_str()) {",
        "if code_v.tag() != TAG_STR {",
    ),
    (
        "skip_updated_at_precedes_check",
        "packages/goal/goal/src/fold.at",
        "if fd_num_f64(updated_at.share()) < fd_num_f64(created_at.share()) {",
        "if false {",
    ),
    (
        "skip_round_sequence_check",
        "packages/goal/goal/src/fold.at",
        'if ph != "active" || fd_gp(src.share(), "goalId").as_str() != gid || fd_num_f64(fd_gp(src, "revision")) != rev || rnd != cur_rnd + 1.0d || rnd > max_r {',
        'if ph != "active" || fd_gp(src.share(), "goalId").as_str() != gid || fd_num_f64(fd_gp(src, "revision")) != rev {',
    ),
    (
        "skip_seen_goal_id_reuse_guard",
        "packages/goal/goal/src/fold.at",
        "if fd_num_f64(fd_gp(g.share(), \"revision\")) != 1.0d || fd_gp(g.share(), \"phase\").as_str() != \"active\" || fd_num_f64(fd_gp(change.share(), \"roundsStarted\")) != 0.0d || bad_cur || fd_set_has(seen.share(), gid.clone()) {",
        "if fd_num_f64(fd_gp(g.share(), \"revision\")) != 1.0d || fd_gp(g.share(), \"phase\").as_str() != \"active\" || fd_num_f64(fd_gp(change.share(), \"roundsStarted\")) != 0.0d || bad_cur {",
    ),
]


def _run_verify(cmd: str, repo_root: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            sys.executable,
            "-B",
            str(repo_root / "tools" / "dsh" / "verify.py"),
            cmd,
            PLAN_ID,
            "--repo",
            str(DSH_REPO),
        ],
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


class Plan175GoalCoreTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify("check-source", ROOT)
        self.assertEqual(res.returncode, 0, msg=res.stdout + res.stderr)
        self.assertIn(f"check-source PASS plan={PLAN_ID}", res.stdout)

        for rel in AUTO_SPEC_FILES:
            raw = (ROOT / rel).read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF detected in {rel}")
            text = raw.decode("utf-8")
            for tok in ("use.rs", 'extern "C"', "prop_own_value"):
                self.assertNotIn(tok, text, f"forbidden token {tok!r} in {rel}")

        pkg_rs = list((ROOT / "packages/goal/goal").rglob("*.rs"))
        self.assertEqual(pkg_rs, [], f"unexpected .rs files: {pkg_rs}")

        for name, rel, anchor, _ in MUTATIONS:
            content = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(content.count(anchor), 1, f"mutation anchor {name} not unique in {rel}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="auto-musk-175-neg-") as td:
            copy = Path(td) / "repo"
            shutil.copytree(ROOT / "upstream", copy / "upstream")
            shutil.copytree(ROOT / "tools", copy / "tools")
            shutil.copytree(ROOT / "packages/goal/goal", copy / "packages/goal/goal")
            target = copy / "packages/goal/goal/src/runtime.at"
            target.write_text(
                target.read_text(encoding="utf-8").replace("pub const GOAL_CHANGE_VERSION int = 1", "pub const _TAMPERED int = 1", 1),
                encoding="utf-8",
            )
            res = _run_verify("check-source", copy)
            self.assertNotEqual(res.returncode, 0, "tampered symbol must fail check-source")

    def test_03_mutations_killed(self) -> None:
        for name, rel, anchor, replacement in MUTATIONS:
            with self.subTest(mutation=name):
                path = ROOT / rel
                original = path.read_bytes()
                try:
                    src = original.decode("utf-8")
                    self.assertEqual(src.count(anchor), 1, f"anchor {name} not unique")
                    path.write_bytes(src.replace(anchor, replacement, 1).encode("utf-8"))
                    res = _run_verify("compare", ROOT)
                    combined = res.stdout + res.stderr
                    self.assertNotEqual(res.returncode, 0, f"mutation {name} survived!\n{combined}")
                    self.assertIn("TS vs Auto divergence", combined, f"mutation {name} failed for wrong reason:\n{combined}")
                finally:
                    path.write_bytes(original)

    def test_04_compare_parity(self) -> None:
        res = _run_verify("compare", ROOT)
        self.assertEqual(res.returncode, 0, msg=res.stdout + res.stderr)
        self.assertIn(f"compare PASS plan={PLAN_ID}", res.stdout)
        self.assertIn("traces=6", res.stdout)


if __name__ == "__main__":
    unittest.main()
