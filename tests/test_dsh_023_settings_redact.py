import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import tomllib
import unittest


REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
VERIFY_PY = REPO_ROOT / "tools" / "dsh" / "verify.py"
DSH_REPO = pathlib.Path(r"D:\github\deepseek-harness")
AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"

EXPECTED_REDACT_VITEST_FULL_NAMES = [
    "redactSecrets strips secrets from object, dict, and array containers and records each position",
    "redactSecrets enumerates unset object-property slots without inventing containers",
    "redactSecrets never mutates the input and preserves keys outside the schema",
    "redactSecrets passes malformed container values through untouched",
    "redactSecrets treats a secret-role container as one opaque secret leaf",
    "redactSecrets drops a dict entry whose entire value is the secret",
    "redactSecrets tolerates structural nodes missing their relation maps",
    "redactSecrets removes secrets declared by any union branch, intersection, or transform",
    "preserves values when an unspecified union declares no secret alternatives",
]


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
    shutil.copytree(REPO_ROOT / "packages", root / "packages")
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


class Plan023SettingsRedactTest(unittest.TestCase):
    def test_v01_check_source_positive_and_negative(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh023-src-") as td:
            out_dir = pathlib.Path(td) / "out"
            proc = run_verify(["check-source", "023", "--repo", str(DSH_REPO), "--out-dir", str(out_dir)])
            self.assertEqual(proc.returncode, 0, msg=f"{proc.stdout}\n{proc.stderr}")
            check = json.loads((out_dir / "source-check.json").read_text(encoding="utf-8"))
            self.assertEqual(check["total_manifests"], 397)
            self.assertEqual(check["vendor_manifests"], 9)
            self.assertEqual(check["source_blob"], "981e6731940b259c90125abca69b0cd262f3842b")
            self.assertEqual(check["test_blob"], "60e732adf56b03f0ce88427498f85c683eb6a946")
            self.assertEqual(len(check["checked_symbols"]), 6)

        with tempfile.TemporaryDirectory(prefix="dsh023-neg-commit-") as td:
            proc = run_verify(
                ["check-source", "023", "--repo", str(DSH_REPO), "--commit", "HEAD", "--out-dir", str(pathlib.Path(td) / "out")]
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("wrong upstream commit", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh023-neg-sym-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            redact_path = root / "packages" / "settings" / "settings" / "src" / "redact.at"
            src = redact_path.read_text(encoding="utf-8")
            self.assertIn("pub fn redact_secrets(", src)
            redact_path.write_text(
                src.replace("pub fn redact_secrets(", "pub fn redact_secrets_removed(", 1),
                encoding="utf-8",
            )
            proc = run_verify(["check-source", "023", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("redact_secrets", proc.stderr)

        with tempfile.TemporaryDirectory(prefix="dsh023-neg-barrel-") as td:
            tmp = pathlib.Path(td)
            root = make_isolated_root(tmp)
            redact_path = root / "packages" / "settings" / "settings" / "src" / "redact.at"
            src = redact_path.read_text(encoding="utf-8")
            self.assertIn("use schemastery.index.Schema", src)
            redact_path.write_text(src.replace("use schemastery.index.Schema", "use schemastery.core.Schema", 1), encoding="utf-8")
            proc = run_verify(["check-source", "023", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("bypassed barrel", proc.stderr)

    def test_v02_compare_parity_9_and_17_separate_vitest_reports(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh023-cmp-") as td:
            td_path = pathlib.Path(td)
            out_023 = td_path / "out-023"
            proc_023 = run_verify(["compare", "023", "--repo", str(DSH_REPO), "--out-dir", str(out_023)])
            self.assertEqual(proc_023.returncode, 0, msg=f"{proc_023.stdout}\n{proc_023.stderr}")
            r023 = json.loads((out_023 / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertIsNone(r023["first_diff"])
            self.assertEqual(r023["exits"]["compare"], 0)
            self.assertEqual(r023["exits"]["type_probe"], 0)
            self.assertEqual(r023["exits"]["vitest"], 0)
            self.assertEqual(r023["vitest_pending_count"], 0)
            self.assertEqual(r023["vitest_total_count"], 9)
            vc_9 = r023["vitest_cases"]
            self.assertEqual(len(vc_9), 9)
            self.assertTrue(all(c["status"] == "passed" for c in vc_9))
            names_9 = [c["fullName"] for c in vc_9]
            self.assertEqual(names_9, EXPECTED_REDACT_VITEST_FULL_NAMES)
            self.assertEqual(r023["auto_cases"], r023["ts_cases"])
            self.assertEqual(len(r023["auto_cases"]), 4)
            self.assertEqual(r023["trace_steps_compared"], 5)
            prov = r023["proof"]
            self.assertEqual(prov["engine"], "a2r")
            self.assertEqual(prov["legacy_dispatches"], 0)
            self.assertEqual(prov["a2r_dispatches"], 1)
            self.assertGreaterEqual(len(r023["generated_files"]), 1)

            consumed_paths = {(e["package"], e["path"]) for e in r023["auto_consumed_files"]}
            self.assertIn(("cosmokit", "vendor/cosmokit/src/index.at"), consumed_paths)
            self.assertIn(("schemastery", "vendor/schemastery/src/index.at"), consumed_paths)
            self.assertIn(("settings", "packages/settings/settings/src/redact.at"), consumed_paths)
            self.assertIn(("settings", "packages/settings/settings/src/index.at"), consumed_paths)

            ts_resolved = r023["ts_resolved_imports"]
            self.assertTrue(
                any(
                    entry.get("package") == "@deepseek-ai/dsh-settings"
                    and entry.get("resolved_rel") == "packages/settings/settings/src/index.ts"
                    for entry in ts_resolved
                ),
                msg=f"missing barrel resolution in {ts_resolved}",
            )
            self.assertTrue(
                any(entry.get("resolved_rel") == "packages/settings/settings/src/redact.ts" for entry in ts_resolved),
                msg=f"missing direct redact.ts resolution in {ts_resolved}",
            )

            # Separate upstream Vitest report for scripts/volatile-config.spec.ts (17/17, zero dedup overlap).
            out_022 = td_path / "out-022"
            proc_022 = run_verify(["compare", "022", "--repo", str(DSH_REPO), "--out-dir", str(out_022)])
            self.assertEqual(proc_022.returncode, 0, msg=f"{proc_022.stdout}\n{proc_022.stderr}")
            r022 = json.loads((out_022 / "compare-receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(r022["vitest_total_count"], 17)
            self.assertEqual(len(r022["vitest_cases"]), 17)
            names_17 = [c["fullName"] for c in r022["vitest_cases"]]
            self.assertEqual(len(set(names_9)), 9)
            self.assertEqual(len(set(names_17)), 17)
            self.assertEqual(set(names_9) & set(names_17), set())
            self.assertIn("volatile schemas retains ordinary fields and secret traversal in serialized schemas", names_17)

            types_toml = tomllib.loads((REPO_ROOT / "upstream" / "maps" / "vendor" / "cosmokit" / "src" / "types.toml").read_text(encoding="utf-8"))
            va = types_toml["vitest_attribution"]
            self.assertEqual(va["total_tests"], 17)
            self.assertEqual(sum(len(v) for k, v in va.items() if k.startswith("plan_") and k.endswith("_tests")), 17)
            self.assertEqual(va["remaining_upstream_tests"], 0)
            vol_toml = tomllib.loads((REPO_ROOT / "upstream" / "maps" / "vendor" / "cosmokit" / "src" / "volatile.toml").read_text(encoding="utf-8"))
            disps = {d["line"]: d for d in vol_toml["upstream_spec_disposition"]}
            self.assertEqual(disps[67]["scope"], "ported-in-R2-022-and-023")

    def test_v03_compile_positive_and_negative_ts_and_auto(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh023-types-") as td:
            work = pathlib.Path(td)
            rc = work / "rc"
            rc.mkdir()
            sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
            import verify

            verify.extract_git_archive(DSH_REPO, PINNED_COMMIT, rc)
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
                    "@deepseek-ai/schemastery...",
                    "--filter",
                    "@deepseek-ai/dsh-settings...",
                ],
                cwd=rc,
                env=pnpm_env,
            )
            self.assertEqual(inst.returncode, 0, msg=inst.stderr)
            tsconfig = verify.loads_jsonc((rc / "tsconfig.base.json").read_text(encoding="utf-8"))
            raw_paths = (tsconfig.get("compilerOptions") or {}).get("paths") or {}
            mapped_paths: dict[str, list[str]] = {}
            for a, targets in raw_paths.items():
                if isinstance(targets, list):
                    rts = []
                    for t in targets:
                        ct = str(t).removeprefix("./")
                        cd = rc / ct
                        if "*" not in a and cd.is_dir() and (cd / "index.ts").is_file():
                            rts.append(f"./rc/{ct}/index.ts")
                        else:
                            rts.append(f"./rc/{ct}")
                    mapped_paths[a] = rts
            tsc_js = rc / "node_modules" / "typescript" / "bin" / "tsc"

            def run_tsc(name: str, body: str) -> subprocess.CompletedProcess[str]:
                p = work / name
                p.write_text(
                    'declare global { interface Buffer extends Uint8Array { toString(enc?: string): string } var Buffer: { from(x: any, e?: string): Buffer } }\n'
                    + body,
                    encoding="utf-8",
                )
                cfg_p = work / f"tsconfig-{name}.json"
                cfg_p.write_text(
                    json.dumps(
                        {
                            "extends": "./rc/tsconfig.base.json",
                            "compilerOptions": {
                                "noEmit": True,
                                "strict": True,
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
                            "files": [f"./{name}"],
                        },
                        indent=2,
                    ),
                    encoding="utf-8",
                )
                return run_cmd(["node", str(tsc_js), "-p", str(cfg_p)], cwd=work)

            pos_ts = run_tsc(
                "pos.ts",
                """import Schema from '@deepseek-ai/schemastery'
import { redactSecrets, type RedactedSecret, type RedactedValue } from './rc/packages/settings/settings/src/redact.ts'
const S = Schema.object({ k: Schema.string().role('secret'), n: Schema.number() })
const out: RedactedValue = redactSecrets(S as Schema<never>, { k: 'v', n: 1 })
const secs: RedactedSecret[] = out.secrets
const p0: string[] | undefined = secs[0]?.path
const s0: boolean | undefined = secs[0]?.set
void [out.value, p0, s0]
""",
            )
            self.assertEqual(pos_ts.returncode, 0, msg=f"{pos_ts.stdout}\n{pos_ts.stderr}")

            neg_ts_cases = [
                (
                    "neg-schema-arg.ts",
                    "import { redactSecrets } from './rc/packages/settings/settings/src/redact.ts'\nredactSecrets('not-schema', { k: 'v' })\n",
                ),
                (
                    "neg-path-number.ts",
                    "import Schema from '@deepseek-ai/schemastery'\nimport { redactSecrets } from './rc/packages/settings/settings/src/redact.ts'\nconst r = redactSecrets(Schema.object({ k: Schema.string().role('secret') }) as Schema<never>, { k: 'x' })\nconst bad: number[] = r.secrets[0]!.path\nvoid bad\n",
                ),
                (
                    "neg-set-string.ts",
                    "import Schema from '@deepseek-ai/schemastery'\nimport { redactSecrets } from './rc/packages/settings/settings/src/redact.ts'\nconst r = redactSecrets(Schema.object({ k: Schema.string().role('secret') }) as Schema<never>, { k: 'x' })\nconst bad: string = r.secrets[0]!.set\nvoid bad\n",
                ),
            ]
            for name, src in neg_ts_cases:
                with self.subTest(ts_neg=name):
                    proc = run_tsc(name, src)
                    self.assertNotEqual(proc.returncode, 0, msg=f"TS neg `{name}` unexpectedly passed")

        # Auto cross-package consumer compile positive (both direct & barrel) + 3 negatives
        def build_auto_consumer(main_src: str, expect_marker: str | None = None) -> subprocess.CompletedProcess[str]:
            with tempfile.TemporaryDirectory(prefix="dsh023-autoc-") as td:
                work = pathlib.Path(td)
                shutil.copytree(REPO_ROOT / "vendor" / "cosmokit", work / "pkgs" / "vendor" / "cosmokit")
                shutil.copytree(REPO_ROOT / "vendor" / "schemastery", work / "pkgs" / "vendor" / "schemastery")
                shutil.copytree(REPO_ROOT / "packages" / "settings" / "settings", work / "pkgs" / "packages" / "settings" / "settings")
                app = work / "app"
                (app / "src").mkdir(parents=True, exist_ok=True)
                (app / "pac.at").write_text(
                    'name: "cons023"\nversion: "0.1.0"\napi: "rust"\n\n'
                    'dep "cosmokit" {\n    path: "../pkgs/vendor/cosmokit"\n}\n\n'
                    'dep "schemastery" {\n    path: "../pkgs/vendor/schemastery"\n}\n\n'
                    'dep "settings" {\n    path: "../pkgs/packages/settings/settings"\n}\n',
                    encoding="utf-8",
                )
                (app / "src" / "main.at").write_text(main_src, encoding="utf-8")
                proof_file = work / "proof.json"
                build_env = dict(os.environ, AUTO_ACE_RUST="ace", AUTO_ACE_RUST_PROOF=str(proof_file))
                bp = run_cmd([str(AUTO_BIN), "rust", "src/main.at"], cwd=app, env=build_env)
                if bp.returncode != 0 or expect_marker is None:
                    return bp
                proof = json.loads(proof_file.read_text(encoding="utf-8"))
                self.assertEqual(proof.get("engine"), "a2r")
                self.assertEqual(proof.get("legacy_dispatches"), 0)
                rc2 = run_cmd(["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(app / "cons023.exe")], cwd=app)
                self.assertEqual(rc2.returncode, 0, msg=rc2.stderr)
                rp = run_cmd([str(app / "cons023.exe")], cwd=app)
                self.assertEqual(rp.returncode, 0, msg=f"{rp.stdout}\n{rp.stderr}")
                self.assertIn(expect_marker, rp.stdout)
                return rp

        pos_auto = """use cosmokit.index.JsVal
use schemastery.index.js_json_stringify
use schemastery.index.schema_from_json_str
use schemastery.index.schema_object
use schemastery.index.schema_string
use schemastery.index.schema_to_json_str
use settings.index.RedactedValue
use settings.index.redact_secrets as redact_idx
use settings.redact.is_record
use settings.redact.redact_secrets as redact_dir

fn main() int {
    var inner = JsVal.of_object()
    inner.set_str("apiKey", schema_string().role_only("secret").raw.share())
    inner.set_str("title", schema_string().raw.share())
    var outer = JsVal.of_object()
    outer.set_str("block", schema_object(inner).volatile().raw.share())
    var s = schema_from_json_str(schema_to_json_str(schema_object(outer)))
    var blk = JsVal.of_object()
    blk.set_str("apiKey", JsVal.of_str("secret"))
    blk.set_str("title", JsVal.of_str("public"))
    var data = JsVal.of_object()
    data.set_str("block", blk)
    var r1 RedactedValue = redact_idx(s, data.share())
    var r2 RedactedValue = redact_dir(schema_from_json_str(schema_to_json_str(schema_object(outer))), data)
    if is_record(r1.value.share()) && js_json_stringify(r1.to_js()) == js_json_stringify(r2.to_js()) {
        print("v03-023-pos:ok|" + js_json_stringify(r1.to_js()))
    }
    return 0
}
"""
        pos_proc = build_auto_consumer(pos_auto, expect_marker="v03-023-pos:ok")
        self.assertEqual(pos_proc.returncode, 0, msg=f"{pos_proc.stdout}\n{pos_proc.stderr}")

        neg_auto_cases = [
            (
                "wrong-schema-arg",
                """use cosmokit.index.JsVal
use settings.index.redact_secrets

fn main() int {
    var r = redact_secrets("bad", JsVal.of_object())
    return r.secrets.len()
}
""",
            ),
            (
                "wrong-is-record-arg",
                """use settings.index.is_record

fn main() int {
    if is_record("bad") { return 1 }
    return 0
}
""",
            ),
            (
                "wrong-secret-path-type",
                """use cosmokit.index.JsVal
use schemastery.index.schema_string
use settings.index.redact_secrets

fn main() int {
    var r = redact_secrets(schema_string().role_only("secret"), JsVal.of_str("v"))
    var bad int = r.secrets.get(0).path
    return bad
}
""",
            ),
        ]
        for label, src in neg_auto_cases:
            with self.subTest(auto_neg=label):
                proc = build_auto_consumer(src)
                self.assertNotEqual(proc.returncode, 0, msg=f"Auto neg `{label}` unexpectedly compiled")

    def test_v03_four_mandatory_mutation_negative_controls(self) -> None:
        mutations = [
            (
                "union-first-branch-only",
                """            while li < ln {
                current = walk(lst.arr_get(li), current, clone_str_list(path), secrets)
                li = li + 1
            }""",
                """            while li < ln {
                current = walk(lst.arr_get(li), current, clone_str_list(path), secrets)
                break
            }""",
            ),
            (
                "truthy-falsy-set-check",
                """    if role_v.tag() == JsVal.of_str("").tag() && role_v.as_str() == "secret" {
        var is_set = value.tag() != undef_tag
        secrets.push(RedactedSecret {""",
                """    if role_v.tag() == JsVal.of_str("").tag() && role_v.as_str() == "secret" {
        var is_set = !value.is_falsy()
        secrets.push(RedactedSecret {""",
            ),
            (
                "drop-unknown-object-keys",
                """        if has_source {
            var vkeys = value.own_enumerable_string_keys()""",
                """        if false {
            var vkeys = value.own_enumerable_string_keys()""",
            ),
            (
                "mutate-input-in-place",
                """                var stripped = walk(child, entry_val, clone_str_list_push(path, k.clone()), secrets)
                if stripped.tag() != undef_tag {
                    rebuilt.set_str(k, stripped)
                }""",
                """                var stripped = walk(child, entry_val, clone_str_list_push(path, k.clone()), secrets)
                if stripped.tag() != undef_tag {
                    rebuilt.set_str(k, stripped)
                } else if has_source {
                    value.delete_own(JsKey.str(k))
                }""",
            ),
        ]
        for label, needle, repl in mutations:
            with self.subTest(mutation=label):
                with tempfile.TemporaryDirectory(prefix=f"dsh023-mut-{label}-") as td:
                    tmp = pathlib.Path(td)
                    root = make_isolated_root(tmp)
                    redact_path = root / "packages" / "settings" / "settings" / "src" / "redact.at"
                    src = redact_path.read_text(encoding="utf-8")
                    self.assertIn(needle, src, msg=f"missing needle for `{label}`")
                    redact_path.write_text(src.replace(needle, repl, 1), encoding="utf-8")
                    proc = run_verify(["compare", "023", "--repo", str(DSH_REPO), "--root", str(root), "--out-dir", str(tmp / "out")])
                    self.assertNotEqual(proc.returncode, 0, msg=f"Mutation `{label}` unexpectedly passed compare 023")


if __name__ == "__main__":
    unittest.main()
