from __future__ import annotations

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


class Plan076HttpProxyTest(unittest.TestCase):
    def test_01_check_source_and_purity(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh076-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "076", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["plan_id"], "076")
            self.assertEqual(rep["commit"], PINNED_COMMIT)
            graph = json.loads((out_dir / "workspace-graph.json").read_text(encoding="utf-8"))
            self.assertEqual(graph["leaves"]["076"]["scc_deferred_sources"], [])

            pkg_root = REPO_ROOT / "packages" / "util" / "http-proxy"
            self.assertEqual(list(pkg_root.rglob("*.rs")), [])
            for at_file in pkg_root.rglob("*.at"):
                text = at_file.read_text(encoding="utf-8")
                self.assertNotIn("use.rs", text)
                self.assertNotIn('extern "C"', text)
                self.assertNotIn("prop_own_value", text)
                self.assertNotIn("use cosmokit.misc.", text)
                self.assertNotIn("use cordis.runtime.", text)

            # Neg 1: corrupt policy.ts blob in dsh.lock
            iso1 = make_isolated_root(pathlib.Path(td) / "n1")
            lock1 = iso1 / "upstream" / "dsh.lock"
            lock1.write_text(
                lock1.read_text(encoding="utf-8").replace(
                    "cf89f0970957f4cebd2411559dc0df41b12c75df", "0" * 40
                ),
                encoding="utf-8",
            )
            neg1 = run_cmd(
                [sys.executable, "-B", str(iso1 / "tools" / "dsh" / "verify.py"), "check-source", "076", "--repo", str(DSH_REPO)],
                cwd=iso1,
            )
            self.assertNotEqual(neg1.returncode, 0)
            self.assertIn("source blob mismatch", neg1.stderr)

            # Neg 2: barrel bypass inside packages/util/http-proxy/src/index.at
            iso2 = make_isolated_root(pathlib.Path(td) / "n2")
            idx_file = iso2 / "packages" / "util" / "http-proxy" / "src" / "index.at"
            idx_file.write_text(
                "use cordis.runtime.Context\n" + idx_file.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            neg2 = run_cmd(
                [sys.executable, "-B", str(iso2 / "tools" / "dsh" / "verify.py"), "check-source", "076", "--repo", str(DSH_REPO)],
                cwd=iso2,
            )
            self.assertNotEqual(neg2.returncode, 0)
            self.assertIn("bypassed barrel `cordis.index`", neg2.stderr)

    def test_02_compare_passes_dual_side_and_vitest(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh076-cmp-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["compare", "076", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rep = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(rep["exits"]["vitest"], 0)
            self.assertEqual(rep["vitest_total_count"], 96)
            self.assertEqual(rep["vitest_pending_count"], 0)
            self.assertEqual(len(rep["vitest_cases"]), 96)
            self.assertEqual(rep["exits"]["type_probe"], 0)
            self.assertEqual(rep["exits"]["compare"], 0)
            self.assertIsNone(rep["first_diff"])
            self.assertEqual(len(rep["auto_cases"]), 4)
            self.assertEqual(rep["trace_steps_compared"], 8)
            self.assertEqual(rep["auto_cases"], rep["ts_cases"])
            self.assertEqual(rep["proof"]["engine"], "a2r")
            self.assertEqual(rep["proof"]["legacy_dispatches"], 0)
            self.assertGreater(rep["proof"]["a2r_dispatches"], 0)
            resolved = json.loads((out_dir / "ts-resolved-imports.json").read_text(encoding="utf-8"))
            rels = {x.get("resolved_rel") for x in resolved}
            for expected_rel in (
                "packages/util/http-proxy/src/index.ts",
                "packages/util/http-proxy/src/install.ts",
                "packages/util/http-proxy/src/policy.ts",
            ):
                self.assertIn(expected_rel, rels)

    def test_03_semantic_mutations_fail_compare(self) -> None:
        mutations = (
            (
                "allow-fallback-after-refusal",
                "packages/util/http-proxy/src/policy.at",
                "    if kind == \"rejected\" {\n        return JsVal.of_undefined()\n    }",
                "    if false {\n        return JsVal.of_undefined()\n    }",
            ),
            (
                "accept-out-of-range-octet",
                "packages/util/http-proxy/src/policy.at",
                "    if acc > 255 { return -1 }",
                "    if false { return -1 }",
            ),
            (
                "skip-ipv6-mapped-hex-loopback",
                "packages/util/http-proxy/src/policy.at",
                "    if hp_is_mapped_hex_loopback(host.clone()) { return true }",
                "    if false { return true }",
            ),
            (
                "keep-node-use-env-proxy-on-socks",
                "packages/util/http-proxy/src/install.at",
                "    if bad_proxy {\n        var drop_keys = List<JsKey>.new()\n        drop_keys.push(JsKey.str(\"NODE_USE_ENV_PROXY\"))\n        overlay = omit(overlay, true, drop_keys)\n    }",
                "    if false {\n        var drop_keys = List<JsKey>.new()\n        drop_keys.push(JsKey.str(\"NODE_USE_ENV_PROXY\"))\n        overlay = omit(overlay, true, drop_keys)\n    }",
            ),
            (
                "wipe-all-proxy-during-install",
                "packages/util/http-proxy/src/install.at",
                "    var names = hi_policy_flat_names()",
                "    var names = hp_proxy_env_names()",
            ),
            (
                "skip-direct-override-displacement",
                "packages/util/http-proxy/src/install.at",
                "        st.set_str(\"active\", policy)\n        st.set_str(\"installed\", JsVal.of_undefined())",
                "        var _keep = 0",
            ),
        )
        with tempfile.TemporaryDirectory(prefix="dsh076-mut-") as td:
            for name, rel_path, target, repl in mutations:
                iso = make_isolated_root(pathlib.Path(td) / name)
                fp = iso / rel_path
                src = fp.read_text(encoding="utf-8")
                self.assertIn(target, src, msg=f"mutation anchor missing for {name}")
                fp.write_text(src.replace(target, repl, 1), encoding="utf-8")
                proc = run_cmd(
                    [sys.executable, "-B", str(iso / "tools" / "dsh" / "verify.py"), "compare", "076", "--repo", str(DSH_REPO)],
                    cwd=iso,
                )
                self.assertNotEqual(proc.returncode, 0, msg=f"mutation {name} unexpectedly passed")


if __name__ == "__main__":
    unittest.main()
