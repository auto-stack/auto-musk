from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
DSH_REPO = pathlib.Path("D:/github/deepseek-harness")
PINNED_COMMIT = "9c2670d3bce5275e0d1610272958121af87787bb"
DEFAULT_AUTO_BIN = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")

# Reuse helper utilities from tools/dsh/verify.py without modifying it.
sys.path.insert(0, str(REPO_ROOT / "tools" / "dsh"))
import verify as dsh_verify  # noqa: E402

HEADLESS_AUTO_DEPS: tuple[tuple[str, str], ...] = (
    ("cosmokit", "vendor/cosmokit"),
    ("schemastery", "vendor/schemastery"),
    ("cordis", "vendor/cordis"),
    ("brand", "packages/util/brand"),
    ("dsh_brand", "packages/util/brand"),
    ("util_values", "packages/util/values"),
    ("util_crypto", "packages/util/crypto"),
    ("dsh_timeout", "packages/util/timeout"),
    ("dsh_error", "packages/util/error"),
    ("dsh_typert_protocol", "packages/typert/protocol"),
    ("dsh_scope", "packages/core/scope"),
    ("dsh_llm", "packages/llm/llm"),
    ("dsh_session", "packages/core/session"),
    ("dsh_session_projection", "packages/session/session-projection"),
    ("dsh_agent", "packages/core/agent"),
    ("dsh_user_approval", "packages/interaction/user-approval"),
    ("cmdline", "packages/boot/cmdline"),
    ("dsh_headless", "packages/bundle/headless"),
)

EXPECTED_CASE_STEPS: tuple[tuple[str, tuple[int, ...]], ...] = (
    ("case_1_json_stream_projection_and_bounds", (1, 2, 3)),
    ("case_2_startup_cli_parsing_and_json_errors", (1, 2)),
    ("case_3_runner_lifecycle_reasoning_and_errors", (1, 2, 3)),
    ("case_4_runner_session_adoption_and_guards", (1, 2)),
)

MAP_BLOBS: tuple[tuple[str, str, str], ...] = (
    (
        "upstream/maps/packages/bundle/headless/src/runner-internals.toml",
        "packages/bundle/headless/src/runner-internals.ts",
        "1411995cd5422de14654748c43c9b49613b656d9",
    ),
    (
        "upstream/maps/packages/bundle/headless/src/startup-internals.toml",
        "packages/bundle/headless/src/startup-internals.ts",
        "9356ec9c47b7c01dca2afdbb7497b97f21eff8c0",
    ),
    (
        "upstream/maps/packages/bundle/headless/src/json-stream.toml",
        "packages/bundle/headless/src/json-stream.ts",
        "fb4b34337a198c61a9a32530f26bdcf17eb1f641",
    ),
    (
        "upstream/maps/packages/bundle/headless/src/startup.toml",
        "packages/bundle/headless/src/startup.ts",
        "1283d537fcfe99e3572951a63153ad4eb67cf1cd",
    ),
    (
        "upstream/maps/packages/bundle/headless/src/index.toml",
        "packages/bundle/headless/src/index.ts",
        "bc98d7ae6b77fd2588509daadceb75d164ad22e4",
    ),
)


def _run(cmd: list[str], cwd: pathlib.Path, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    resolved = list(cmd)
    if resolved:
        found = shutil.which(resolved[0])
        if found:
            resolved[0] = found
    return subprocess.run(
        resolved,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def _build_and_run_auto(root: pathlib.Path, work_tmp: pathlib.Path) -> tuple[list[dict], list[str]]:
    auto_pkg = work_tmp / "auto-pkg"
    (auto_pkg / "src").mkdir(parents=True, exist_ok=True)
    dep_lines: list[str] = []
    seen_pkgs: set[str] = set()
    for pkg_name, pkg_rel in HEADLESS_AUTO_DEPS:
        if pkg_name in seen_pkgs:
            continue
        seen_pkgs.add(pkg_name)
        pkg_src_dir = root / pkg_rel
        pkg_dst_dir = work_tmp / "pkgs" / pkg_rel
        if not pkg_dst_dir.exists():
            (pkg_dst_dir / "src").mkdir(parents=True, exist_ok=True)
            for fn_path in [pkg_src_dir / "pac.at", *sorted((pkg_src_dir / "src").rglob("*.at"))]:
                if not fn_path.is_file():
                    continue
                rel_in = fn_path.relative_to(pkg_src_dir)
                dst_f = pkg_dst_dir / rel_in
                dst_f.parent.mkdir(parents=True, exist_ok=True)
                dst_f.write_bytes(fn_path.read_bytes())
        dep_lines.append(f'dep "{pkg_name}" {{\n    path: "../pkgs/{pkg_rel}"\n}}')

    pac_body = 'name: "dsh-headless-verify"\nversion: "0.1.0"\napi: "rust"\n\n' + "\n\n".join(dep_lines) + "\n"
    (auto_pkg / "pac.at").write_text(pac_body, encoding="utf-8", newline="\n")
    test_src = root / "packages" / "bundle" / "headless" / "tests" / "dsh_headless.spec.at"
    (auto_pkg / "src" / "main.at").write_bytes(test_src.read_bytes())

    proof_path = work_tmp / "a2r-proof.json"
    auto_env = dict(os.environ)
    auto_env["AUTO_ACE_RUST"] = "ace"
    auto_env["AUTO_ACE_RUST_PROOF"] = str(proof_path)
    auto_env.pop("AUTO_ACE_CANDIDATE", None)
    auto_env.pop("AUTO_ACE_SCRIPT_SYS", None)

    auto_proc = _run([str(DEFAULT_AUTO_BIN), "rust", "src/main.at"], cwd=auto_pkg, env=auto_env)
    if auto_proc.returncode != 0 or not proof_path.is_file():
        raise AssertionError(f"Auto codegen failed ({auto_proc.returncode}):\n{auto_proc.stdout}\n{auto_proc.stderr}")

    exe_name = "headless-verify.exe" if os.name == "nt" else "headless-verify"
    exe_path = auto_pkg / exe_name
    rustc_proc = _run(
        ["rustc", "--edition", "2021", "-A", "warnings", "rust/src/main.rs", "-o", str(exe_path)],
        cwd=auto_pkg,
    )
    if rustc_proc.returncode != 0 or not exe_path.is_file():
        raise AssertionError(f"rustc failed ({rustc_proc.returncode}):\n{rustc_proc.stdout}\n{rustc_proc.stderr}")

    run_env = dict(os.environ)
    run_env["A2X_RT_BUDGET"] = "268435456"
    run_proc = _run([str(exe_path)], cwd=auto_pkg, env=run_env)
    auto_ret = None
    for raw_line in run_proc.stdout.splitlines():
        m = re.match(r"^value:(-?\d+)$", raw_line.strip())
        if m:
            auto_ret = int(m.group(1))
    if run_proc.returncode != 0 or (auto_ret is not None and auto_ret != 0):
        raise AssertionError(
            f"Auto binary failed (exit={run_proc.returncode}, value={auto_ret}):\n{run_proc.stdout}\n{run_proc.stderr}"
        )
    return dsh_verify.parse_trace_output(
        run_proc.stdout,
        4,
        expected_case_names=[n for n, _ in EXPECTED_CASE_STEPS],
        expected_case_steps=EXPECTED_CASE_STEPS,
    )


def _run_ts_probe(work_tmp: pathlib.Path, rc_dir: pathlib.Path) -> tuple[list[dict], list[str]]:
    work_tmp.mkdir(parents=True, exist_ok=True)
    tsconfig = dsh_verify.loads_jsonc((rc_dir / "tsconfig.base.json").read_text(encoding="utf-8"))
    imports_log = work_tmp / "ts-resolved-imports.json"
    register_file = dsh_verify._write_rc_ts_loader(work_tmp, rc_dir, tsconfig, imports_log)
    ts_driver = work_tmp / "ts-driver.ts"
    ts_driver.write_bytes((REPO_ROOT / "tools" / "dsh" / "probes" / "dsh-headless.ts").read_bytes())
    ts_proc = _run(
        ["node", f"--import={register_file.as_uri()}", "--experimental-transform-types", str(ts_driver)],
        cwd=work_tmp,
    )
    if ts_proc.returncode != 0:
        raise AssertionError(f"TS probe failed ({ts_proc.returncode}):\n{ts_proc.stdout}\n{ts_proc.stderr}")
    return dsh_verify.parse_trace_output(
        ts_proc.stdout,
        4,
        expected_case_names=[n for n, _ in EXPECTED_CASE_STEPS],
        expected_case_steps=EXPECTED_CASE_STEPS,
    )


def _compare_pair(root: pathlib.Path, rc_dir: pathlib.Path, work_tmp: pathlib.Path, ts_result: tuple[list[dict], list[str]]) -> None:
    ts_traces, ts_cases = ts_result
    auto_traces, auto_cases = _build_and_run_auto(root, work_tmp)
    if auto_cases != ts_cases:
        raise AssertionError(f"TS vs Auto divergence in cases: ts={ts_cases} auto={auto_cases}")
    diff = dsh_verify.first_trace_diff(ts_traces, auto_traces)
    if diff is not None:
        raise AssertionError(f"TS vs Auto divergence: {diff}")


class CliC1HeadlessTest(unittest.TestCase):
    _rc_tmpdir: tempfile.TemporaryDirectory[str]
    _rc_dir: pathlib.Path
    _pnpm_env: dict[str, str]
    _ts_result: tuple[list[dict], list[str]]

    @classmethod
    def setUpClass(cls) -> None:
        cls._rc_tmpdir = tempfile.TemporaryDirectory(prefix="cli-c1-rc-")
        rc_root = pathlib.Path(cls._rc_tmpdir.name)
        cls._rc_dir = rc_root / "rc"
        dsh_verify.extract_git_archive(DSH_REPO, PINNED_COMMIT, cls._rc_dir)
        cls._pnpm_env = dict(os.environ)
        cls._pnpm_env["pnpm_config_manage_package_manager_versions"] = "false"
        install_proc = _run(
            [
                "pnpm",
                "install",
                "--frozen-lockfile",
                "--ignore-scripts",
                "--filter",
                "@deepseek-ai/dsh-headless...",
            ],
            cwd=cls._rc_dir,
            env=cls._pnpm_env,
        )
        if install_proc.returncode != 0:
            raise AssertionError(
                f"pnpm install failed ({install_proc.returncode}):\n{install_proc.stdout}\n{install_proc.stderr}"
            )
        cls._ts_result = _run_ts_probe(rc_root, cls._rc_dir)

    @classmethod
    def tearDownClass(cls) -> None:
        cls._rc_tmpdir.cleanup()

    def test_01_maps_blobs_and_purity(self) -> None:
        pkg_root = REPO_ROOT / "packages" / "bundle" / "headless"
        self.assertEqual(list(pkg_root.rglob("*.rs")), [])
        for map_rel, src_rel, expected_blob in MAP_BLOBS:
            data = tomllib.loads((REPO_ROOT / map_rel).read_text(encoding="utf-8"))
            self.assertEqual(data["upstream_commit"], PINNED_COMMIT)
            self.assertEqual(data["source_path"], src_rel)
            self.assertEqual(data["source_blob"], expected_blob)
            self.assertIs(data["rust_ffi"], False)
            self.assertEqual(data["status"], "ported")
            actual_blob = subprocess.check_output(
                ["git", "-C", str(DSH_REPO), "rev-parse", f"{PINNED_COMMIT}:{src_rel}"],
                text=True,
            ).strip()
            self.assertEqual(actual_blob, expected_blob, f"blob mismatch for {src_rel}")

        for p in sorted(pkg_root.rglob("*.at")):
            raw = p.read_bytes()
            self.assertNotIn(b"\r", raw, f"CRLF in {p}")
            text = raw.decode("utf-8")
            self.assertNotIn("use.rs", text, str(p))
            self.assertNotIn('extern "C"', text, str(p))
            self.assertNotIn("prop_own_value", text, str(p))

    def test_02_dual_end_compare_passes(self) -> None:
        with tempfile.TemporaryDirectory(prefix="cli-c1-cmp-") as td:
            _compare_pair(REPO_ROOT, self._rc_dir, pathlib.Path(td), self._ts_result)

    def test_03_upstream_vitest_all_pass(self) -> None:
        with tempfile.TemporaryDirectory(prefix="cli-c1-vt-") as td:
            report_json = pathlib.Path(td) / "vitest.json"
            proc = _run(
                [
                    "pnpm",
                    "exec",
                    "vitest",
                    "run",
                    "packages/bundle/headless/tests/json-stream.spec.ts",
                    "packages/bundle/headless/tests/startup.spec.ts",
                    "packages/bundle/headless/tests/terminal-failures.spec.ts",
                    "packages/bundle/headless/tests/headless.spec.ts",
                    "--reporter=json",
                    f"--outputFile={report_json}",
                ],
                cwd=self._rc_dir,
                env=self._pnpm_env,
            )
            self.assertEqual(proc.returncode, 0, proc.stdout + "\n" + proc.stderr)
            rep = json.loads(report_json.read_text(encoding="utf-8"))
            self.assertTrue(rep.get("success"))
            self.assertEqual(rep.get("numFailedTests"), 0)
            self.assertEqual(rep.get("numTotalTests"), 135)
            self.assertEqual(rep.get("numPassedTests"), 135)

    def test_04_mutations_killed(self) -> None:
        mutations = (
            (
                "line_cap_disabled",
                "packages/bundle/headless/src/json_stream.at",
                "if utf8_byte_length(line) <= limit {",
                "if true {",
                "whole_line_fallback",
            ),
            (
                "compaction_replace_emitted",
                "packages/bundle/headless/src/json_stream.at",
                'if op_v.tag() != TAG_STR || op_v.as_str() != "append" {',
                "if false {",
                "case_1_json_stream_projection_and_bounds",
            ),
            (
                "json_scan_ignores_separator",
                "packages/bundle/headless/src/startup.at",
                'if a == "--" {',
                "if false {",
                "r13Out",
            ),
            (
                "adoption_skips_cwd_mismatch",
                "packages/bundle/headless/src/index.at",
                "if hcwd.tag() != TAG_STR || hcwd.as_str() != cwd {",
                "if false {",
                "wrongCwd",
            ),
        )
        for name, rel, old, _new, _marker in mutations:
            src = (REPO_ROOT / rel).read_text(encoding="utf-8")
            self.assertEqual(src.count(old), 1, f"anchor not unique for {name}: {old}")

        def run_mut(item: tuple[str, str, str, str, str]) -> tuple[str, str, str]:
            name, rel, old, new, marker = item
            with tempfile.TemporaryDirectory(prefix=f"cli-c1-mut-{name}-") as td:
                td_p = pathlib.Path(td)
                iso = td_p / "repo"
                for d in ("vendor", "packages", "upstream", "tools"):
                    shutil.copytree(REPO_ROOT / d, iso / d)
                target = iso / rel
                target.write_text(target.read_text(encoding="utf-8").replace(old, new, 1), encoding="utf-8", newline="\n")
                try:
                    _compare_pair(iso, self._rc_dir, td_p / "work", self._ts_result)
                except AssertionError as exc:
                    return name, marker, str(exc)
                return name, marker, "SURVIVED"

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(run_mut, mutations))
        for name, marker, msg in results:
            self.assertIn("TS vs Auto divergence", msg, f"mutation {name} not killed by divergence: {msg}")
            self.assertIn(marker, msg, f"mutation {name} killed at unexpected location (wanted {marker}): {msg}")


if __name__ == "__main__":
    unittest.main()
