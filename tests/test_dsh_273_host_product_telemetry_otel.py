"""Verification test suite for PLAN-273 (`@deepseek-ai/dsh-host-product-telemetry-otel`)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
VERIFY = ROOT / "tools" / "dsh" / "verify.py"

FORBIDDEN_TOKENS = ("use.rs", 'extern "C"', "prop_own_value")


def _run_verify(*args: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=str(cwd or ROOT),
        text=True,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
    )


def _make_isolated_root(dst: Path) -> Path:
    def ignore(_dir: str, names: list[str]) -> set[str]:
        return {n for n in names if n in {".git", ".worktrees", ".wt", "target", "__pycache__", "node_modules"}}

    for name in ("upstream", "vendor", "packages", "tools"):
        src = ROOT / name
        if src.exists():
            shutil.copytree(src, dst / name, ignore=ignore)
    return dst


class Plan273HostProductTelemetryOtelTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-273-src-") as td:
            res = _run_verify(
                "check-source",
                "273",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"check-source failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("check-source PASS plan=273", res.stdout)

        pkg_dir = ROOT / "packages" / "host" / "product-telemetry-otel"
        self.assertEqual(list(pkg_dir.rglob("*.rs")), [])
        for f in sorted(pkg_dir.rglob("*")):
            if not f.is_file():
                continue
            raw = f.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF found in {f}")
            txt = raw.decode("utf-8")
            for tok in FORBIDDEN_TOKENS:
                self.assertNotIn(tok, txt, f"forbidden token {tok!r} in {f}")

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-273-tamper-") as td:
            tmp_root = _make_isolated_root(Path(td) / "repo")
            lock = tmp_root / "upstream" / "dsh.lock"
            txt = lock.read_text(encoding="utf-8")
            old = 'source_blob = "6a43deb8e8d44847034a1245a52982d47d47e0e9"'
            self.assertEqual(txt.count(old), 1)
            lock.write_text(txt.replace(old, 'source_blob = "0000000000000000000000000000000000000000"', 1), encoding="utf-8")
            res = _run_verify(
                "check-source",
                "273",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--root",
                str(tmp_root),
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertNotEqual(res.returncode, 0, "tampered source_blob must be rejected")

    def test_03_mutations_killed(self) -> None:
        mutations = [
            (
                "wrong_scope_name",
                "packages/host/product-telemetry-otel/src/index.at",
                'pub const SCOPE_NAME Str = "@deepseek-ai/dsh-host-product-telemetry-otel"',
                'pub const SCOPE_NAME Str = "@deepseek-ai/dsh-host-product-telemetry"',
            ),
            (
                "wrong_service_key",
                "packages/host/product-telemetry-otel/src/index.at",
                'pub const SERVICE_KEY Str = "productTelemetry"',
                'pub const SERVICE_KEY Str = "productTel"',
            ),
            (
                "wrong_gzip_mapping",
                "packages/host/product-telemetry-otel/src/index.at",
                'exporter.set_str("compression", JsVal.of_str(COMPRESSION_GZIP))',
                'exporter.set_str("compression", JsVal.of_str(COMPRESSION_NONE))',
            ),
            (
                "wrong_batch_error_message",
                "packages/host/product-telemetry-otel/src/index.at",
                'pt_throw_error("product-telemetry-otel: maxExportBatchSize must not exceed maxQueueSize")',
                'pt_throw_error("product-telemetry-otel: batch size too large")',
            ),
            (
                "drop_non_idempotent_dispose",
                "packages/host/product-telemetry-otel/src/index.at",
                'st.set_str("unloaded", JsVal.of_bool(true))',
                'st.set_str("unloaded", JsVal.of_bool(false))',
            ),
        ]

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            name, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh-273-mut-{name}-") as td:
                tmp_root = _make_isolated_root(Path(td) / "repo")
                target = tmp_root / rel
                txt = target.read_text(encoding="utf-8")
                self.assertEqual(txt.count(old), 1, f"anchor for {name} must be unique")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8")
                res = _run_verify(
                    "compare",
                    "273",
                    "--repo",
                    str(UPSTREAM),
                    "--commit",
                    COMMIT,
                    "--root",
                    str(tmp_root),
                    "--out-dir",
                    str(Path(td) / "out"),
                )
                return name, res.returncode, f"{res.stdout}\n{res.stderr}"

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} survived!\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} wrong error:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-273-cmp-") as td:
            res = _run_verify(
                "compare",
                "273",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                str(Path(td) / "out"),
            )
            self.assertEqual(res.returncode, 0, f"compare failed:\n{res.stdout}\n{res.stderr}")
            self.assertIn("compare PASS plan=273", res.stdout)


if __name__ == "__main__":
    unittest.main()
