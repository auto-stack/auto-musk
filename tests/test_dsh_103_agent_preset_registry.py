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


class Plan103AgentPresetRegistryTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh103-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "103", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=103", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(report.get("scc_deferred_sources", []), [])

        pkg_root = REPO_ROOT / "packages" / "preset" / "agent-preset-registry"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/preset/agent-preset-registry/src/mount.at",
            "packages/preset/agent-preset-registry/src/index.at",
            "packages/preset/agent-preset-registry/tests/agent_preset_registry.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh103-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "5205a582281bcaaf4643b747e35721ba142e752a"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "103", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0, "expected lock blob tamper to fail check-source")

        with tempfile.TemporaryDirectory(prefix="dsh103-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            idx_path = iso / "packages" / "preset" / "agent-preset-registry" / "src" / "index.at"
            idx_text = idx_path.read_text(encoding="utf-8")
            idx_path.write_text(
                "use cordis.runtime.proxy_get\n" + idx_text,
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "103", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0, "expected barrel bypass to fail check-source")

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "mount-skip-leaked-check",
                "packages/preset/agent-preset-registry/src/mount.at",
                "if leaked.arr_len() > 0 {",
                "if false && leaked.arr_len() > 0 {",
            ),
            (
                "mount-skip-within-fiber",
                "packages/preset/agent-preset-registry/src/mount.at",
                "if cur.same_ref(root.share()) {",
                "if false && cur.same_ref(root.share()) {",
            ),
            (
                "registry-skip-duplicate-check",
                "packages/preset/agent-preset-registry/src/index.at",
                "if apr_def_has(st.share(), id.clone()) {",
                "if false && apr_def_has(st.share(), id.clone()) {",
            ),
            (
                "registry-wrong-default-fallback",
                "packages/preset/agent-preset-registry/src/index.at",
                "if sel_v.tag() == TAG_STR {",
                "if false && sel_v.tag() == TAG_STR {",
            ),
            (
                "registry-skip-turn-lock",
                "packages/preset/agent-preset-registry/src/index.at",
                "if open_seq.tag() != TAG_NULL || last_turn.as_int() > 0 {",
                "if false && (open_seq.tag() != TAG_NULL || last_turn.as_int() > 0) {",
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh103-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "103", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation {label} survived compare 103:\n{out}")


if __name__ == "__main__":
    unittest.main()
