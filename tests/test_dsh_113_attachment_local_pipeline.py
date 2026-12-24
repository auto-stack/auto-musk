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


class Plan113AttachmentLocalPipelineTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh113-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "113", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=113", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(len(report["peer_checks"]), 4)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(
                lock_data["leaves"]["113"]["scc_deferred_sources"],
                [
                    "packages/attachment/attachment-local/src/request-image.ts",
                    "packages/attachment/attachment-local/src/store.ts",
                    "packages/attachment/attachment-local/src/file-store.ts",
                    "packages/attachment/attachment-local/src/index.ts",
                ],
            )

        pkg_root = REPO_ROOT / "packages" / "attachment" / "attachment-local"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/attachment/attachment-local/pac.at",
            "packages/attachment/attachment-local/src/compression_limiter.at",
            "packages/attachment/attachment-local/src/sharp.at",
            "packages/attachment/attachment-local/src/encoding.at",
            "packages/attachment/attachment-local/src/image.at",
            "packages/attachment/attachment-local/src/normalization.at",
            "packages/attachment/attachment-local/tests/attachment_local_pipeline.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh113-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "2d3557b19a5420c0e70053c342fd2cd453a28871"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "113", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh113-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            norm_path = iso / "packages" / "attachment" / "attachment-local" / "src" / "normalization.at"
            norm_path.write_text(
                "use dsh_attachment.other.AttachmentError\n" + norm_path.read_text(encoding="utf-8"),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "113", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "invert-compression-failure-error-check",
                "packages/attachment/attachment-local/src/compression_limiter.at",
                "if cl_is_error_instance(reason.share()) {",
                "if false && cl_is_error_instance(reason.share()) {",
            ),
            (
                "skip-encode-empty-check",
                "packages/attachment/attachment-local/src/encoding.at",
                "if attempts.arr_len() == 0 {",
                "if false && attempts.arr_len() == 0 {",
            ),
            (
                "break-webp-alpha-drop-compat",
                "packages/attachment/attachment-local/src/image.at",
                'return src_a && !out_a && mt.tag() == TAG_STR && mt.as_str() == "image/webp"',
                "return false",
            ),
            (
                "allow-gif-passthrough",
                "packages/attachment/attachment-local/src/normalization.at",
                'return mt != "image/gif"',
                'return mt == mt',
            ),
            (
                "break-ushort-png-label",
                "packages/attachment/attachment-local/src/normalization.at",
                'if depth == "ushort" {',
                'if depth == "never" {',
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh113-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "113", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation `{label}` unexpectedly survived:\n{out}")


if __name__ == "__main__":
    unittest.main()
