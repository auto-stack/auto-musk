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


class Plan107HmrTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh107-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "107", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=107", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(report.get("scc_deferred_sources", []), [])

        pkg_root = REPO_ROOT / "vendor" / "hmr"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "vendor/hmr/src/error.at",
            "vendor/hmr/src/index.at",
            "vendor/hmr/tests/hmr.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh107-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "f7a49cbffe81eab438aa7c408bf81d895b0f34d3"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "107", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh107-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            idx_path = iso / "vendor" / "hmr" / "src" / "index.at"
            idx_path.write_text(
                "use cordis.other.Service\n" + idx_path.read_text(encoding="utf-8"),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "107", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "default-debounce-zero",
                "vendor/hmr/src/index.at",
                'fields.set_str("debounce", schema_natural().default_val(JsVal.of_int(100)).raw.share())',
                'fields.set_str("debounce", schema_natural().default_val(JsVal.of_int(0)).raw.share())',
            ),
            (
                "drop-expose-internals-guard",
                "vendor/hmr/src/index.at",
                "if !hmr_is_truthy(internal) {",
                "if false && !hmr_is_truthy(internal) {",
            ),
            (
                "skip-include-refresh-warn",
                "vendor/hmr/src/index.at",
                "return promise_then(rp, JsVal.of_undefined(), hmr_mk_fn(\"warnIncErr\", \"warn_inc_err\", ctx_js))",
                "return promise_then(rp, JsVal.of_undefined(), hmr_mk_fn(\"warnIncErr\", \"noop\", ctx_js))",
            ),
            (
                "skip-hmr-reload-emit",
                "vendor/hmr/src/index.at",
                'var _er = hmr_call_2(emit_fn, ctx_js, JsVal.of_str("hmr/reload"), reloads)',
                "var _er = JsVal.of_undefined()",
            ),
            (
                "skip-build-failure-log",
                "vendor/hmr/src/error.at",
                "err_format_single(ctx_js.share(), errs.arr_get(i))",
                "var _skip_bf = i",
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh107-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "107", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation {label} survived compare 107:\n{out}")


if __name__ == "__main__":
    unittest.main()
