import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest


REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
VERIFY_PY = REPO_ROOT / "tools" / "dsh" / "verify.py"
DSH_REPO = pathlib.Path(r"D:\github\deepseek-harness")
AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"


def run_verify(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", str(VERIFY_PY), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def make_isolated_root(tmp: pathlib.Path) -> pathlib.Path:
    root = tmp / "root"
    shutil.copytree(REPO_ROOT / "upstream", root / "upstream")
    shutil.copytree(REPO_ROOT / "vendor", root / "vendor")
    shutil.copytree(REPO_ROOT / "tools", root / "tools")
    return root


def run_cmd(cmd: list[str], cwd: pathlib.Path, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    exe = cmd[0]
    if os.name == "nt" and not pathlib.Path(exe).exists():
        resolved = shutil.which(exe)
        if resolved:
            cmd = [resolved, *cmd[1:]]
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


class Plan024CordisUtilsTest(unittest.TestCase):
    def test_v01_check_source_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh024-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "024", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "07f52e6477b2ecd7cc402c3025468c959cad7271")
            self.assertEqual(len(check["checked_symbols"]), 12)

        with tempfile.TemporaryDirectory(prefix="dsh024-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "024", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh024-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            utils_path = root / "vendor" / "cordis" / "src" / "utils.at"
            src = utils_path.read_text(encoding="utf-8")
            self.assertIn("pub fn is_constructor(", src)
            utils_path.write_text(src.replace("pub fn is_constructor(", "pub fn is_constructor_removed(", 1), encoding="utf-8")
            proc = run_verify(["check-source", "024", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("is_constructor", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh024-neg-barrel-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            utils_path = root / "vendor" / "cordis" / "src" / "utils.at"
            src = utils_path.read_text(encoding="utf-8")
            self.assertIn("use cosmokit.index.JsVal", src)
            utils_path.write_text(src.replace("use cosmokit.index.JsVal", "use cosmokit.misc.JsVal", 1), encoding="utf-8")
            proc = run_verify(["check-source", "024", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("bypassed barrel", proc.stderr)

    def test_v02_compare_parity_and_rc_loader(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh024-cmp-") as td:
            out_dir = pathlib.Path(td) / "out-024"
            proc = run_verify(["compare", "024", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            rec = json.loads((out_dir / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertIsNone(rec["first_diff"])
            self.assertEqual(rec["exits"]["compare"], 0)
            self.assertEqual(rec["exits"]["type_probe"], 0)
            self.assertEqual(rec["auto_cases"], rec["ts_cases"])
            self.assertEqual(len(rec["auto_cases"]), 4)
            self.assertEqual(rec["trace_steps_compared"], 8)
            prov = rec["proof"]
            self.assertEqual(prov["engine"], "a2r")
            self.assertEqual(prov["legacy_dispatches"], 0)
            self.assertEqual(prov["a2r_dispatches"], 1)
            self.assertGreaterEqual(len(rec["generated_files"]), 1)

            consumed = {(e["package"], e["path"]) for e in rec["auto_consumed_files"]}
            self.assertIn(("cosmokit", "vendor/cosmokit/src/misc.at"), consumed)
            self.assertIn(("cosmokit", "vendor/cosmokit/src/index.at"), consumed)
            self.assertIn(("cordis", "vendor/cordis/src/utils.at"), consumed)
            self.assertIn(("app", "vendor/cordis/tests/utils.spec.at"), consumed)

            ts_resolved = {e.get("resolved_rel") for e in rec["ts_resolved_imports"]}
            self.assertIn("vendor/cordis/src/utils.ts", ts_resolved)

    def test_v03_ts_and_auto_cross_package_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh024-ts-types-") as td:
            work = pathlib.Path(td)
            rc_dir = work / "rc"
            rc_dir.mkdir(parents=True, exist_ok=True)
            sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
            import verify

            verify.extract_git_archive(DSH_REPO, PINNED_COMMIT, rc_dir)
            pnpm_env = dict(os.environ, pnpm_config_manage_package_manager_versions="false")
            inst = run_cmd(
                [
                    "pnpm",
                    "install",
                    "--frozen-lockfile",
                    "--ignore-scripts",
                    "--filter",
                    "@deepseek-ai/cosmokit...",
                    "--filter",
                    "@deepseek-ai/cordis...",
                ],
                cwd=rc_dir,
                env=pnpm_env,
            )
            self.assertEqual(inst.returncode, 0, msg=inst.stderr)
            tsconfig_base = verify.loads_jsonc((rc_dir / "tsconfig.base.json").read_text(encoding="utf-8"))
            raw_paths = (tsconfig_base.get("compilerOptions") or {}).get("paths") or {}
            mapped_paths: dict[str, list[str]] = {}
            for a, targets in raw_paths.items():
                if isinstance(targets, list):
                    rts = []
                    for t in targets:
                        ct = str(t).removeprefix("./")
                        cd = rc_dir / ct
                        if "*" not in a and cd.is_dir() and (cd / "index.ts").is_file():
                            rts.append(f"./rc/{ct}/index.ts")
                        else:
                            rts.append(f"./rc/{ct}")
                    mapped_paths[a] = rts
            tsc_js = rc_dir / "node_modules" / "typescript" / "bin" / "tsc"

            probe_txt = (REPO_ROOT / "tools" / "dsh" / "probes" / "cordis-utils-types.ts").read_text(encoding="utf-8")
            (work / "probe.ts").write_text(probe_txt, encoding="utf-8")
            cfg_path = work / "tsconfig.json"
            cfg_path.write_text(
                json.dumps(
                    {
                        "extends": "./rc/tsconfig.base.json",
                        "compilerOptions": {
                            "noEmit": True,
                            "strict": True,
                            "noImplicitAny": False,
                            "noImplicitThis": False,
                            "strictFunctionTypes": False,
                            "composite": False,
                            "incremental": False,
                            "noUncheckedIndexedAccess": False,
                            "exactOptionalPropertyTypes": False,
                            "noImplicitOverride": False,
                            "noUnusedLocals": False,
                            "noUnusedParameters": False,
                            "types": [],
                            "paths": mapped_paths,
                        },
                        "files": ["./probe.ts"],
                    },
                    indent=2,
                ),
                encoding="utf-8",
            )
            pos = run_cmd(["node", str(tsc_js), "-p", str(cfg_path)], cwd=work)
            self.assertEqual(pos.returncode, 0, msg=f"{pos.stdout}\n{pos.stderr}")

            neg_snippets = [
                ("non-weakkey-push", "list.push(123 as number)"),
                ("wrong-tracker-field", "const badT: Tracker = { nope: 1 }"),
                ("wrong-symbol-type", "const badSym: string = symbols.shadow"),
            ]
            for label, line in neg_snippets:
                with self.subTest(ts_neg=label):
                    (work / "probe.ts").write_text(probe_txt + "\n" + line + "\n", encoding="utf-8")
                    neg = run_cmd(["node", str(tsc_js), "-p", str(cfg_path)], cwd=work)
                    self.assertNotEqual(neg.returncode, 0, msg=f"TS neg `{label}` unexpectedly passed")

        def build_auto_consumer(main_src: str, expect_marker: str | None = None) -> subprocess.CompletedProcess[str]:
            with tempfile.TemporaryDirectory(prefix="dsh024-autoc-") as td:
                td_path = pathlib.Path(td)
                pkgs = td_path / "pkgs"
                shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", pkgs / "cosmokit")
                shutil.copytree(REPO_ROOT / "vendor" / "cordis", pkgs / "cordis")
                app = td_path / "consumer"
                (app / "src").mkdir(parents=True, exist_ok=True)
                (app / "pac.at").write_text(
                    'name: "cons024"\nversion: "0.1.0"\napi: "rust"\n\n'
                    'dep "cosmokit" {\n    path: "../pkgs/cosmokit"\n}\n\n'
                    'dep "cordis" {\n    path: "../pkgs/cordis"\n}\n',
                    encoding="utf-8",
                )
                (app / "src" / "main.at").write_text(main_src, encoding="utf-8")
                proof_path = td_path / "a2r-proof.json"
                env = dict(os.environ)
                env["AUTO_ACE_RUST"] = "ace"
                env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
                rc = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=env)
                if rc.returncode != 0:
                    return rc
                proof = json.loads(proof_path.read_text(encoding="utf-8"))
                self.assertEqual(proof.get("engine"), "a2r")
                self.assertEqual(proof.get("legacy_dispatches"), 0)
                rc2 = run_cmd(
                    ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "cons024.exe")],
                    cwd=app,
                )
                self.assertEqual(rc2.returncode, 0, msg=f"{rc2.stdout}\n{rc2.stderr}")
                rp = run_cmd([str(app / "cons024.exe")], cwd=app)
                self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
                if expect_marker:
                    self.assertIn(expect_marker, rp.stdout)
                return rp

        pos_auto = """use cosmokit.index.JsVal
use cordis.utils.DisposableList
use cordis.utils.is_constructor
use cordis.utils.symbols
use cordis.utils.with_props
use cordis.utils.Tracker

fn main() int {
    var dl = DisposableList.new()
    var obj = JsVal.of_object()
    var _sn = dl.push_raw(obj.share())
    var syms = symbols()
    var fn_v = JsVal.of_func_kind(0, "C", 5, true, JsVal.of_object())
    var _tr = Tracker.make(true, "svc", true, "ctx", false)
    var wp = with_props(obj.share(), JsVal.of_undefined())
    if dl.length() == 1 && is_constructor(fn_v) && syms.shadow.global_key == "cordis.shadow" && wp.same_ref(obj) {
        print("V03_024_POS_OK")
    }
    return 0
}
"""
        pos_proc = build_auto_consumer(pos_auto, expect_marker="V03_024_POS_OK")
        self.assertEqual(pos_proc.returncode, 0)

        neg_auto_cases = [
            (
                "wrong-arg-push-raw",
                """use cordis.utils.DisposableList
fn main() int {
    var dl = DisposableList.new()
    var _x = dl.push_raw(123)
    return 0
}
""",
            ),
            (
                "wrong-tracker-type",
                """use cordis.utils.Tracker
fn main() int {
    var tr int = Tracker.make(false, "", false, "", false)
    return 0
}
""",
            ),
            (
                "missing-cordis-export",
                """use cordis.utils.nonexistent_helper
fn main() int {
    var _x = nonexistent_helper()
    return 0
}
""",
            ),
        ]
        for label, src in neg_auto_cases:
            with self.subTest(auto_neg=label):
                proc = build_auto_consumer(src)
                self.assertNotEqual(proc.returncode, 0, msg=f"Auto neg `{label}` unexpectedly compiled")

    def test_v04_four_mandatory_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "clear-forward-instead-of-reverse",
                """    mut fn clear() List<JsVal> {
        var out = List<JsVal>.new()
        var i = .slot_sns.len() - 1
        var d_nil dynamic = nil
        while i >= 0 {
            if .slot_live.get(i) {
                var rv dynamic = .slot_vals.get(i)
                out.push(JsVal { raw: rv })
                .slot_live.set(i, false)
                .slot_vals.set(i, d_nil)
            }
            i = i - 1
        }""",
                """    mut fn clear() List<JsVal> {
        var out = List<JsVal>.new()
        var i = 0
        var n = .slot_sns.len()
        var d_nil dynamic = nil
        while i < n {
            if .slot_live.get(i) {
                var rv dynamic = .slot_vals.get(i)
                out.push(JsVal { raw: rv })
                .slot_live.set(i, false)
                .slot_vals.set(i, d_nil)
            }
            i = i + 1
        }""",
            ),
            (
                "generator-treated-as-constructor",
                """    var fk = unwrapped.func_kind()
    if fk == FN_KIND_GENERATOR || fk == FN_KIND_ASYNC_GENERATOR {
        return false
    }""",
                """    var fk = unwrapped.func_kind()
    if fk == FN_KIND_ASYNC_GENERATOR {
        return false
    }""",
            ),
            (
                "with-props-intercepts-constructor",
                """    if kind == PROXY_WITH_PROPS {
        var pr_raw dynamic = rec.props
        var props = JsVal { raw: pr_raw }
        if !(prop.is_str() && prop.str_key == "constructor") && proxy_has(props.share(), prop) {
            return proxy_get(props, prop, receiver)
        }""",
                """    if kind == PROXY_WITH_PROPS {
        var pr_raw dynamic = rec.props
        var props = JsVal { raw: pr_raw }
        if proxy_has(props.share(), prop) {
            return proxy_get(props, prop, receiver)
        }""",
            ),
            (
                "handle-error-skips-anonymous-collapse",
                """    idx = idx - info.offset
    while idx > 0 {
        var prev_line = lines.get(idx - 1).clone()
        if !prev_line.ends_with(" (<anonymous>)") {
            break
        }
        idx = idx - 1
    }""",
                """    idx = idx - info.offset
    while false {
        var prev_line = lines.get(idx - 1).clone()
        if !prev_line.ends_with(" (<anonymous>)") {
            break
        }
        idx = idx - 1
    }""",
            ),
        ]
        for label, needle, repl in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh024-mut-{label}-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    utils_path = root / "vendor" / "cordis" / "src" / "utils.at"
                    src = utils_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src, msg=f"missing needle for `{label}`")
                    utils_path.write_text(src.replace(needle, repl, 1), encoding="utf-8")
                    proc = run_verify(["compare", "024", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"Mutation `{label}` unexpectedly passed compare 024")


if __name__ == "__main__":
    unittest.main()
