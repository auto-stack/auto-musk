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


class Plan111Win32ProcessAbiTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh111-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "111", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=111", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 4)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(
                lock_data["leaves"]["111"]["scc_deferred_sources"],
                [
                    "packages/subprocess/win32-process/src/process.ts",
                    "packages/subprocess/win32-process/src/index.ts",
                ],
            )

        pkg_root = REPO_ROOT / "packages" / "subprocess" / "win32-process"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/subprocess/win32-process/pac.at",
            "packages/subprocess/win32-process/src/abi.at",
            "packages/subprocess/win32-process/src/errors.at",
            "packages/subprocess/win32-process/src/koffi.at",
            "packages/subprocess/win32-process/src/ffi.at",
            "packages/subprocess/win32-process/src/control_stdio.at",
            "packages/subprocess/win32-process/tests/win32_process_abi.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh111-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "b785016023e941a2006f8d62e0c51ac11d9d42a8"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "111", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh111-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            err_path = iso / "packages" / "subprocess" / "win32-process" / "src" / "errors.at"
            err_path.write_text(
                "use dsh_error.other.HarnessError\n" + err_path.read_text(encoding="utf-8"),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "111", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "corrupt-startupinfo-size-const",
                "packages/subprocess/win32-process/src/abi.at",
                "pub const STARTUPINFOW_SIZE int = 104",
                "pub const STARTUPINFOW_SIZE int = 96",
            ),
            (
                "drop-win32-error-detail-colon",
                "packages/subprocess/win32-process/src/errors.at",
                'return base + ": " + w32_detail_to_str(detail)',
                'return base + " " + w32_detail_to_str(detail)',
            ),
            (
                "invert-is-null-ptr-zero-check",
                "packages/subprocess/win32-process/src/ffi.at",
                'return koffi_ptr_to_dec(value) == "0"',
                'return koffi_ptr_to_dec(value) != "0"',
            ),
            (
                "skip-error-text-trim",
                "packages/subprocess/win32-process/src/ffi.at",
                "return ffi_trim_str(decoded.as_str())",
                "return decoded.as_str()",
            ),
            (
                "skip-control-stdio-pipe-check",
                "packages/subprocess/win32-process/src/control_stdio.at",
                "if fd == ctrl_fd && kind != FILE_TYPE_PIPE {",
                "if false && fd == ctrl_fd && kind != FILE_TYPE_PIPE {",
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh111-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "111", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation `{label}` unexpectedly survived:\n{out}")


if __name__ == "__main__":
    unittest.main()
