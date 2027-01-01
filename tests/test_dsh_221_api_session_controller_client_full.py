"""Verification harness for PLAN-221: @deepseek-ai/dsh-api-session-controller Client Manager, Service & Entry (3/40, cumulative 35/40)."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERIFY = ROOT / "tools" / "dsh" / "verify.py"
UPSTREAM = Path("D:/github/deepseek-harness")
COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")


def _make_isolated_root(dest: Path) -> Path:
    for rel in ISO_ROOT_DIRS:
        shutil.copytree(
            ROOT / rel,
            dest / rel,
            ignore=shutil.ignore_patterns("__pycache__", ".tmp-*", "target"),
        )
    return dest


def _run_verify(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY), *args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan221ApiSessionControllerClientFullTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-221-src-") as td:
            res = _run_verify(
                "check-source",
                "221",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("check-source PASS plan=221", res.stdout)

        pkg_root = ROOT / "packages" / "api" / "session-controller"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for p in pkg_root.rglob("*.at"):
            raw = p.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            for tok in ("use.rs", 'extern "C"', "prop_own_value"):
                self.assertNotIn(tok, text, f"forbidden token {tok} in {p}")
        for forbidden_dir in ("deps", ".am"):
            self.assertFalse((pkg_root / forbidden_dir).exists(), f"unexpected {forbidden_dir}")

    def test_02_compare_ts_and_auto(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-221-cmp-") as td:
            res = _run_verify(
                "compare",
                "221",
                "--repo",
                str(UPSTREAM),
                "--commit",
                COMMIT,
                "--out-dir",
                td,
            )
            self.assertEqual(res.returncode, 0, f"stdout={res.stdout}\nstderr={res.stderr}")
            self.assertIn("compare PASS plan=221", res.stdout)

    def test_03_mutations_killed_by_divergence(self) -> None:
        mutations = [
            (
                "manager_effective_blank_skip_engaged",
                "packages/api/session-controller/src/client/sessions/manager.at",
                '    return !mg_set_has(mg_gp(st, "engagedSessions"), sid)',
                '    return true',
            ),
            (
                "manager_workspace_attach_skip",
                "packages/api/session-controller/src/client/sessions/manager.at",
                '    if mg_str(mg_gp(err.share(), "code")) == "session/workspace-attach-failed" {',
                '    if false && mg_str(mg_gp(err.share(), "code")) == "session/workspace-attach-failed" {',
            ),
            (
                "manager_removed_always_delete",
                "packages/api/session-controller/src/client/sessions/manager.at",
                '        var durable_sub = has_addr || is_sub_sum',
                '        var durable_sub = false',
            ),
            (
                "manager_entry_cache_skip_reuse",
                "packages/api/session-controller/src/client/sessions/manager.at",
                '            reuse = c1 && c2 && c3 && c4 && c5 && c6 && c7 && c8 && c9 && c10',
                '            reuse = false',
            ),
            (
                "service_inc_decimal_skip_carry",
                "packages/api/session-controller/src/client/sessions/service.at",
                '        if d >= 10 {\n            d = d - 10\n            carry = 1',
                '        if d >= 10 {\n            d = d - 10\n            carry = 0',
            ),
            (
                "service_session_of_skip_identity_check",
                "packages/api/session-controller/src/client/sessions/service.at",
                '        var rec_ident = scope_identity_of(sv_gp(rec.share(), "ctx"))\n        var ctx_ident = scope_identity_of(ctx)\n        if rec_ident.same_ref(ctx_ident) {',
                '        if true {',
            ),
            (
                "service_release_skip_retire",
                "packages/api/session-controller/src/client/sessions/service.at",
                '        if count == 0 {\n            rec.set_str("retention", sv_empty_retain_info())\n            sv_retire_scope(inner, sid, rec, true)',
                '        if false && count == 0 {\n            rec.set_str("retention", sv_empty_retain_info())\n            sv_retire_scope(inner, sid, rec, true)',
            ),
            (
                "client_index_skip_connected_guard",
                "packages/api/session-controller/src/client/index.at",
                '        if cur.tag() == TAG_UNDEF {\n            return JsVal.of_undefined()\n        }',
                '        if false && cur.tag() == TAG_UNDEF {\n            return JsVal.of_undefined()\n        }',
            ),
        ]

        for name, rel, old, _new in mutations:
            text = (ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(text.count(old), 1, f"mutation anchor not unique for {name}")

        def run_one(item: tuple[str, str, str, str]) -> tuple[str, int, str, str]:
            name, rel, old, new = item
            with tempfile.TemporaryDirectory(prefix=f"dsh-221-mut-{name}-") as td:
                iso = _make_isolated_root(Path(td) / "repo")
                target = iso / rel
                content = target.read_text(encoding="utf-8")
                target.write_text(content.replace(old, new, 1), encoding="utf-8", newline="\n")
                res = subprocess.run(
                    [
                        sys.executable,
                        "-B",
                        str(iso / "tools" / "dsh" / "verify.py"),
                        "compare",
                        "221",
                        "--repo",
                        str(UPSTREAM),
                        "--commit",
                        COMMIT,
                        "--out-dir",
                        str(Path(td) / "out"),
                    ],
                    cwd=iso,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                )
                return name, res.returncode, res.stdout, res.stderr

        with ThreadPoolExecutor(max_workers=1) as pool:
            results = list(pool.map(run_one, mutations))

        failures = []
        for name, rc, out, err in results:
            combined = out + "\n" + err
            if rc == 0:
                failures.append(f"{name}: unexpectedly passed")
            elif "TS vs Auto divergence" not in combined:
                failures.append(f"{name}: died without divergence (rc={rc}): {combined[:400]}")
        self.assertEqual(failures, [], "mutation failures:\n" + "\n".join(failures))

    def test_04_lock_and_map_integrity(self) -> None:
        import tomllib

        lock = tomllib.loads((ROOT / "upstream" / "dsh.lock").read_text(encoding="utf-8"))
        leaf = lock["leaves"]["221"]
        self.assertEqual(leaf["package"], "@deepseek-ai/dsh-api-session-controller")
        self.assertEqual(leaf["source"], "packages/api/session-controller/src/client/index.ts")
        self.assertEqual(len(leaf["scc_peer_sources"]), 2)
        self.assertEqual(len(leaf["scc_deferred_sources"]), 5)
        self.assertEqual(len(leaf["extra_tests"]), 5)
        for map_rel in [
            leaf["map"],
            *(p["map"] for p in leaf["scc_peer_sources"]),
        ]:
            sym_map = tomllib.loads((ROOT / map_rel).read_text(encoding="utf-8"))
            self.assertFalse(sym_map["rust_ffi"])
            self.assertEqual(sym_map["plan_id"], "PLAN-221")
            self.assertIn("gaps", sym_map)


if __name__ == "__main__":
    unittest.main()
