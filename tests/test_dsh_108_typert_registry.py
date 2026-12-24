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


class Plan108TypertRegistryTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh108-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "108", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=108", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            self.assertEqual(report.get("scc_deferred_sources", []), [])

        pkg_root = REPO_ROOT / "packages" / "typert" / "registry"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/typert/registry/src/index.at",
            "packages/typert/registry/src/types.at",
            "packages/typert/registry/src/service.at",
            "packages/typert/registry/src/client/index.at",
            "packages/typert/registry/tests/typert_registry.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh108-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "b23384563816ed721573fcb591b23aa0f9a50286"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "108", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh108-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            idx_path = iso / "packages" / "typert" / "registry" / "src" / "service.at"
            idx_path.write_text(
                "use cordis.other.Service\n" + idx_path.read_text(encoding="utf-8"),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "108", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed_by_compare(self) -> None:
        mutations = [
            (
                "skip-global-resource-reserved",
                "packages/typert/registry/src/service.at",
                "if kind == GLOBAL_RESOURCE_KIND {",
                "if false && kind == GLOBAL_RESOURCE_KIND {",
            ),
            (
                "skip-schema-memoization",
                "packages/typert/registry/src/service.at",
                "if cached.tag() == TAG_UNDEFINED {",
                "if true || cached.tag() == TAG_UNDEFINED {",
            ),
            (
                "drop-lookup-resource-on-configure",
                "packages/typert/registry/src/service.at",
                '    var res_kind = tr_gp(prov.share(), "resource")\n    if res_kind.tag() != TAG_UNDEFINED {\n        out.set_str("resource", res_kind)\n    }',
                "    var _drop_lk_res = 0",
            ),
            (
                "skip-has-seen-record",
                "packages/typert/registry/src/service.at",
                "hist.arr_push(JsVal.of_str(ep))",
                "var _skip_hist = ep",
            ),
            (
                "drop-observer-error-warn",
                "packages/typert/registry/src/service.at",
                "tr_report_observer_error(report_ctx.share(), change.share(), err)",
                "var _skip_warn = err",
            ),
        ]

        for label, rel, old, _new in mutations:
            src_text = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src_text.count(old), 1, f"mutation anchor not unique for {label}")

        def run_one(mut: tuple[str, str, str, str]) -> tuple[str, int, str]:
            label, rel, old, new = mut
            with tempfile.TemporaryDirectory(prefix=f"dsh108-mut-{label}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                txt = target.read_text(encoding="utf-8")
                target.write_text(txt.replace(old, new, 1), encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "108", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return label, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_one, mutations))

        for label, rc, out in results:
            self.assertNotEqual(rc, 0, f"mutation {label} survived compare 108:\n{out}")


if __name__ == "__main__":
    unittest.main()
