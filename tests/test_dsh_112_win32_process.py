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


class Plan112Win32ProcessTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh112-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "112", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=112", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 1)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(lock_data["leaves"]["112"]["scc_deferred_sources"], [])

        pkg_root = REPO_ROOT / "packages" / "subprocess" / "win32-process"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/subprocess/win32-process/src/koffi.at",
            "packages/subprocess/win32-process/src/ffi.at",
            "packages/subprocess/win32-process/src/process.at",
            "packages/subprocess/win32-process/src/index.at",
            "packages/subprocess/win32-process/tests/win32_process.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh112-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "5fc6de85ce0305a9c6a16a734ed73ddadb0f418b"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "112", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh112-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            proc_path = iso / "packages" / "subprocess" / "win32-process" / "src" / "process.at"
            proc_path.write_text(
                "use cordis.other.Context\n" + proc_path.read_text(encoding="utf-8"),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "112", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "corrupt-quote-arg-backslash-doubling",
                "packages/subprocess/win32-process/src/process.at",
                "quoted = quoted + pr_repeat_backslash(backslashes * 2 + 1) + \"\\\"\"",
                "quoted = quoted + pr_repeat_backslash(backslashes) + \"\\\"\"",
            ),
            (
                "drop-env-double-null-terminator",
                "packages/subprocess/win32-process/src/process.at",
                "block = block + \"\\u{0000}\\u{0000}\"",
                "block = block + \"\\u{0000}\"",
            ),
            (
                "skip-piped-error-cleanup",
                "packages/subprocess/win32-process/src/process.at",
                "pr_owned_close_all(api, owned_keys, owned_vals)",
                "var _skip_cleanup = 0",
            ),
            (
                "skip-invalid-fd-check",
                "packages/subprocess/win32-process/src/process.at",
                "if is_nul || dec == UV_INVALID_OS_FILE_HANDLE_DEC || dec == UV_INVALID_FILE_DESCRIPTOR_DEC {",
                "if is_nul || dec == UV_INVALID_OS_FILE_HANDLE_DEC {",
            ),
            (
                "skip-poll-wait-timeout",
                "packages/subprocess/win32-process/src/process.at",
                "if wait_res.tag() == TAG_INT && wait_res.as_int() == WAIT_TIMEOUT {",
                "if false && wait_res.tag() == TAG_INT && wait_res.as_int() == WAIT_TIMEOUT {",
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh112-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "112", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation `{label}` unexpectedly survived:\n{out}")


if __name__ == "__main__":
    unittest.main()
