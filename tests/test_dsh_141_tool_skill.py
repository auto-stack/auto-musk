from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import tomllib
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DSH_REPO = pathlib.Path("D:/github/deepseek-harness")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"

ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def run_cmd(cmd: list[str], cwd: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        cwd=str(cwd or REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def run_verify(args: list[str], root: pathlib.Path | None = None) -> subprocess.CompletedProcess[str]:
    base = root or REPO_ROOT
    return run_cmd([sys.executable, "-B", str(base / "tools" / "dsh" / "verify.py"), *args], cwd=base)


def make_isolated_root(dest: pathlib.Path) -> pathlib.Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(REPO_ROOT / rel, dest / rel)
    return dest


class Plan141ToolSkillTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh141-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "141", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=141", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(lock_data["leaves"]["141"]["scc_deferred_sources"], [])

        pkg_root = REPO_ROOT / "packages" / "skill" / "tool-skill"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/skill/tool-skill/pac.at",
            "packages/skill/tool-skill/src/index.at",
            "packages/skill/tool-skill/tests/dsh_tool_skill.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh141-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "f08fb8206433bb40ec415c65e9a50382386a3bd0"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "141", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh141-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            target_path = iso / "packages" / "skill" / "tool-skill" / "src" / "index.at"
            text = target_path.read_text(encoding="utf-8")
            old_imp = "use dsh_skill.index.render_skill_content"
            self.assertEqual(text.count(old_imp), 1)
            target_path.write_text(
                text.replace(old_imp, "use dsh_skill.other.render_skill_content", 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "141", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        mutations = (
            (
                "skip_min_config_check",
                "packages/skill/tool-skill/src/index.at",
                'assert_positive_integer("catalogDescriptionMaxLength", max_v.share(), 3)',
                'assert_positive_integer("catalogDescriptionMaxLength", max_v.share(), 1)',
            ),
            (
                "skip_gesture_dedup",
                "packages/skill/tool-skill/src/index.at",
                "if !dup {",
                "if true {",
            ),
            (
                "skip_incomplete_digest_prefix",
                "packages/skill/tool-skill/src/index.at",
                'prefix = "incomplete\\n"',
                'prefix = ""',
            ),
            (
                "ignore_tool_shadow_identity",
                "packages/skill/tool-skill/src/index.at",
                "var tool_visible = got_tool.same_ref(skill_tool)",
                "var tool_visible = !is_nullable(got_tool)",
            ),
            (
                "swap_pre_step_listener_order",
                "packages/skill/tool-skill/src/index.at",
                '    var _on1 = call_2(gp(ctx.share(), "on"), ctx.share(), JsVal.of_str("agent/pre-step"), mk_cb("on_gesture", ctx.share()))\n\n    // Register visibility-matched durable catalog listener second.\n    var cst = JsVal.of_object()\n    cst.set_str("ctx", ctx.share())\n    cst.set_str("skillTool", skill_tool)\n    cst.set_str("maxLen", JsVal.of_int(max_len))\n    var _on2 = call_2(gp(ctx.share(), "on"), ctx, JsVal.of_str("agent/pre-step"), mk_cb("on_catalog", cst))',
                '    var cst = JsVal.of_object()\n    cst.set_str("ctx", ctx.share())\n    cst.set_str("skillTool", skill_tool)\n    cst.set_str("maxLen", JsVal.of_int(max_len))\n    var _on2 = call_2(gp(ctx.share(), "on"), ctx.share(), JsVal.of_str("agent/pre-step"), mk_cb("on_catalog", cst))\n    var _on1 = call_2(gp(ctx.share(), "on"), ctx, JsVal.of_str("agent/pre-step"), mk_cb("on_gesture", ctx.share()))',
            ),
        )

        for name, rel, old, _new in mutations:
            src = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src.count(old), 1, f"anchor not unique for {name}: {old}")

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh141-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                target.write_text(src.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "141", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return name, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} unexpectedly survived:\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} failed for non-divergence reason:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh141-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "141", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("compare PASS plan=141", proc.stdout)


if __name__ == "__main__":
    unittest.main()
