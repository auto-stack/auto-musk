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


class Plan124DeepSeekAccountTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh124-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "124", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("check-source PASS plan=124", proc.stdout)
            report = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(report["commit"], PINNED_COMMIT)
            lock_data = tomllib.loads((REPO_ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
            self.assertEqual(lock_data["leaves"]["124"]["scc_deferred_sources"], [])

        pkg_root = REPO_ROOT / "packages" / "credentials" / "deepseek-account"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for rel in (
            "packages/credentials/deepseek-account/pac.at",
            "packages/credentials/deepseek-account/src/index.at",
            "packages/credentials/deepseek-account/tests/dsh_deepseek_account.spec.at",
        ):
            data = (REPO_ROOT / rel).read_bytes()
            self.assertNotIn(b"\r", data, f"CRLF detected in {rel}")
            text = data.decode("utf-8")
            self.assertNotIn("use.rs", text, rel)
            self.assertNotIn('extern "C"', text, rel)
            self.assertNotIn("prop_own_value", text, rel)

    def test_02_negative_tamper_rejected(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh124-neg-lock-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            lock_path = iso / "upstream" / "dsh.lock"
            lock_text = lock_path.read_text(encoding="utf-8")
            old_blob = 'source_blob = "8dddec9074f3de43e61bf1025a3cfe54ff48c353"'
            self.assertEqual(lock_text.count(old_blob), 1)
            lock_path.write_text(
                lock_text.replace(old_blob, 'source_blob = "0000000000000000000000000000000000000000"', 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "124", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

        with tempfile.TemporaryDirectory(prefix="dsh124-neg-barrel-") as td:
            iso = make_isolated_root(pathlib.Path(td))
            target_path = iso / "packages" / "credentials" / "deepseek-account" / "src" / "index.at"
            text = target_path.read_text(encoding="utf-8")
            old_imp = "use dsh_credentials.index.credential_key"
            self.assertEqual(text.count(old_imp), 1)
            target_path.write_text(
                text.replace(old_imp, "use dsh_credentials.other.credential_key", 1),
                encoding="utf-8",
                newline="\n",
            )
            proc = run_verify(
                ["check-source", "124", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                root=iso,
            )
            self.assertNotEqual(proc.returncode, 0)

    def test_03_mutations_killed(self) -> None:
        mutations: tuple[tuple[str, str, tuple[tuple[str, str], ...]], ...] = (
            (
                "resolve_token_mock_prefix_accepted",
                "packages/credentials/deepseek-account/src/index.at",
                (('if da_starts_with(tok.clone(), "dsh_mock_") {', "if false {"),),
            ),
            (
                "resolve_token_loopback_prod_accepted",
                "packages/credentials/deepseek-account/src/index.at",
                (('if da_is_loopback_hostname(da_gp(iss_url, "hostname").as_str()) {', "if false {"),),
            ),
            (
                "profile_stale_cache_cross_grant",
                "packages/credentials/deepseek-account/src/index.at",
                (
                    (
                        'var lp = da_gp(st, "lastProfile")\n                if !is_nullable(lp.share()) && da_gp(lp.share(), "token").as_str() == tok {',
                        'var lp = da_gp(st, "lastProfile")\n                if !is_nullable(lp.share()) {',
                    ),
                ),
            ),
            (
                "expire_credential_wrong_token_deleted",
                "packages/credentials/deepseek-account/src/index.at",
                (
                    (
                        'if is_nullable(stored.share()) || da_gp(stored, "token").as_str() != tok || !da_same_ref(da_gp(st.share(), "detailsLifetime"), lt.share()) {',
                        'if is_nullable(stored.share()) || !da_same_ref(da_gp(st.share(), "detailsLifetime"), lt.share()) {',
                    ),
                    (
                        'if da_gp(cur.share(), "token").as_str() != tok || da_gp(cur, "issuer").as_str() != da_gp(st.share(), "origin").as_str() {',
                        'if da_gp(cur, "issuer").as_str() != da_gp(st.share(), "origin").as_str() {',
                    ),
                ),
            ),
            (
                "init_mismatched_issuer_kept",
                "packages/credentials/deepseek-account/src/index.at",
                (('if da_gp(parsed, "issuer").as_str() == da_gp(state.share(), "origin").as_str() {', "if true {"),),
            ),
        )

        for name, rel, pairs in mutations:
            src = (REPO_ROOT / rel).read_text(encoding="utf-8")
            for old, _new in pairs:
                self.assertEqual(src.count(old), 1, f"anchor not unique for {name}: {old}")

        def run_one(item: tuple[str, str, tuple[tuple[str, str], ...]]) -> tuple[str, int, str]:
            name, rel, pairs = item
            with tempfile.TemporaryDirectory(prefix=f"dsh124-mut-{name}-") as td:
                iso = make_isolated_root(pathlib.Path(td))
                target = iso / rel
                src = target.read_text(encoding="utf-8")
                for old, new in pairs:
                    src = src.replace(old, new, 1)
                target.write_text(src, encoding="utf-8", newline="\n")
                proc = run_verify(
                    ["compare", "124", "--repo", str(DSH_REPO), "--out-dir", str(iso / "out")],
                    root=iso,
                )
                return name, proc.returncode, proc.stdout + "\n" + proc.stderr

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))
        for name, rc, output in results:
            self.assertNotEqual(rc, 0, f"mutation {name} unexpectedly survived:\n{output}")
            self.assertIn("TS vs Auto divergence", output, f"mutation {name} failed for non-divergence reason:\n{output}")

    def test_04_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh124-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "124", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            self.assertIn("compare PASS plan=124", proc.stdout)


if __name__ == "__main__":
    unittest.main()
