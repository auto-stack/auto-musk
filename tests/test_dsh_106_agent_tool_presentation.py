from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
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


class Plan106AgentToolPresentationTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh106-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "106", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=106", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(report.get("scc_deferred_sources", []), [])

        pkg_root = REPO_ROOT / "packages" / "core" / "agent-tool-presentation"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/core/agent-tool-presentation/src/index.at",
            "packages/core/agent-tool-presentation/tests/agent_tool_presentation.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh106-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "59d36daf7613c458e732ea478c8cf8659478668c"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "106", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh106-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            idx_path = iso / "packages" / "core" / "agent-tool-presentation" / "src" / "index.at"
            idx_path.write_text(
                "use schemastery.other.schema_object\n" + idx_path.read_text(encoding="utf-8"),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "106", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "wrong-plugin-name",
                "packages/core/agent-tool-presentation/src/index.at",
                'pub const PLUGIN_NAME Str = "tool-presentation"',
                'pub const PLUGIN_NAME Str = "wrong-presentation"',
            ),
            (
                "require-ptc-runtime-eagerly",
                "packages/core/agent-tool-presentation/src/index.at",
                'arr.arr_push(JsVal.of_str("tools"))\n    return arr',
                'arr.arr_push(JsVal.of_str("tools"))\n    arr.arr_push(JsVal.of_str("ptcRuntime"))\n    return arr',
            ),
            (
                "drop-mode-required",
                "packages/core/agent-tool-presentation/src/index.at",
                "var mode_schema = schema_union(mode_opts).required(true)",
                "var mode_schema = schema_union(mode_opts).required(false)",
            ),
            (
                "allow-extra-mode-both",
                "packages/core/agent-tool-presentation/src/index.at",
                'var s_ptc = schema_const(JsVal.of_str("ptc"))',
                'var s_ptc = schema_const(JsVal.of_str("ptc"))\n        var s_both = schema_const(JsVal.of_str("both"))\n        mode_opts.push(s_both.raw.share())',
            ),
            (
                "invert-mode-selection",
                "packages/core/agent-tool-presentation/src/index.at",
                'if mode_val.as_str() == "native" {',
                'if mode_val.as_str() == "ptc" {',
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh106-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "106", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation {label} survived compare 106:\n{out}")


if __name__ == "__main__":
    unittest.main()
