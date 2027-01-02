"""End-to-end verification tests for PLAN-233 (@deepseek-ai/dsh-client-file-upload, 7/7 — closes Stage A)."""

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


class Plan233ClientFileUploadTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        res = _run_verify(
            "check-source",
            "233",
            "--repo",
            str(UPSTREAM),
            "--commit",
            COMMIT,
            "--root",
            str(ROOT),
        )
        self.assertEqual(res.returncode, 0, f"{res.stdout}\n{res.stderr}")
        self.assertIn("check-source PASS plan=233", res.stdout)

        checked = [
            ROOT / "packages/client/file-upload/pac.at",
            ROOT / "packages/client/file-upload/src/types.at",
            ROOT / "packages/client/file-upload/src/protocol.at",
            ROOT / "packages/client/file-upload/src/http_route.at",
            ROOT / "packages/client/file-upload/src/index.at",
            ROOT / "packages/client/file-upload/src/client/contract.at",
            ROOT / "packages/client/file-upload/src/client/runtime.at",
            ROOT / "packages/client/file-upload/src/client/index.at",
            ROOT / "packages/client/file-upload/tests/dsh_client_file_upload.spec.at",
            ROOT / "tools/dsh/probes/dsh-client-file-upload.ts",
            ROOT / "tools/dsh/probes/dsh-client-file-upload-types.ts",
            ROOT / "upstream/maps/packages/client/file-upload/src/types.toml",
            ROOT / "upstream/maps/packages/client/file-upload/src/protocol.toml",
            ROOT / "upstream/maps/packages/client/file-upload/src/http-route.toml",
            ROOT / "upstream/maps/packages/client/file-upload/src/index.toml",
            ROOT / "upstream/maps/packages/client/file-upload/src/client/contract.toml",
            ROOT / "upstream/maps/packages/client/file-upload/src/client/runtime.toml",
            ROOT / "upstream/maps/packages/client/file-upload/src/client/index.toml",
        ]
        for p in checked:
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF detected in {p}")
            text = raw.decode("utf-8")
            for marker in FORBIDDEN_MARKERS:
                self.assertNotIn(marker, text, f"forbidden marker {marker!r} in {p}")
        rs_files = list((ROOT / "packages/client/file-upload").rglob("*.rs"))
        self.assertEqual(rs_files, [], f"unexpected .rs files: {rs_files}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-233-neg-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock_path = tmp_root / "upstream" / "dsh.lock"
            txt = lock_path.read_text(encoding="utf-8")
            needle = 'source_blob = "1dfefe642b305c0c5b830680a54361826878b203"'
            self.assertEqual(txt.count(needle), 1)
            lock_path.write_text(txt.replace(needle, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "233",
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
                "http_skip_405_post_check",
                "packages/client/file-upload/src/http_route.at",
                '    if method.tag() != TAG_STR || method.as_str() != "POST" {',
                "    if false {",
            ),
            (
                "http_skip_415_octet_stream_check",
                "packages/client/file-upload/src/http_route.at",
                '    if hr_media_type(ct) != "application/octet-stream" {',
                "    if false {",
            ),
            (
                "host_cmd_resolver_expose_images",
                "packages/client/file-upload/src/index.at",
                '            if tp.tag() == TAG_STR && tp.as_str() == "file" {',
                "            if true {",
            ),
            (
                "host_allow_subagent_uploads",
                "packages/client/file-upload/src/index.at",
                '    if origin.tag() == TAG_STR && origin.as_str() == "subagent" {',
                "    if false {",
            ),
            (
                "host_skip_image_limit_check",
                "packages/client/file-upload/src/index.at",
                "            if bytes.arr_len() + 1 > limit {",
                "            if false {",
            ),
            (
                "host_bind_commit_noop",
                "packages/client/file-upload/src/index.at",
                '    if op == "bind_commit" {\n        st.set_str("settled", JsVal.of_bool(true))',
                '    if op == "bind_commit" {\n        st.set_str("settled", JsVal.of_bool(false))',
            ),
            (
                "worker_always_emit_total",
                "packages/client/file-upload/src/client/runtime.at",
                "        if lc.tag() == TAG_BOOL && lc.as_bool() {",
                "        if true {",
            ),
            (
                "runtime_skip_http_200_check",
                "packages/client/file-upload/src/client/runtime.at",
                "        if status != 200 {",
                "        if false {",
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-233-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                out_dir = Path(td) / "out"
                res = _run_verify(
                    "compare",
                    "233",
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
        with tempfile.TemporaryDirectory(prefix="dsh-233-cmp-") as td:
            res = _run_verify(
                "compare",
                "233",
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
            self.assertIn("compare PASS plan=233", res.stdout)


if __name__ == "__main__":
    unittest.main()
