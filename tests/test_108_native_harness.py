"""PLAN-108 acceptance suite for the `musk-next` native harness.

Consumes the artifacts bound by ``harness/prepare.py`` only: no case builds,
generates or links anything. Missing or stale preparation is a failure that
names the preparation command. Every case must finish within 10 seconds.

Run:  python tests/test_108_native_harness.py -v
"""

from __future__ import annotations

import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
HARNESS = REPO_ROOT / "harness"
PROVENANCE = HARNESS / "build" / "provenance.json"
EXE = HARNESS / "build" / "musk-next.exe"
LIMIT_SECONDS = 10.0
PREPARE_COMMAND = "python harness/prepare.py"

PROFILE_DEV = '''// fixture profile (PLAN-108 §5)
schema: "musk.profile/v1"
services: [
  { id: "B", provider: "test.service", requires: ["A"], settings: { label: "profile", token_env: "MUSK_FIXTURE_KEY" } },
  { id: "C", provider: "test.service", requires: ["B"], settings: { label: "third" } },
]
'''
OVERLAY_B = '''schema: "musk.profile/v1"
services: [
  { id: "B", provider: "test.service", requires: ["A"], settings: { label: "overlay" } }
]
'''
SECRET = "plan108-super-secret-7f3a"

SUCCESS_LOG = ["start:A", "start:B", "start:C", "host.ready",
               "stop:C", "stop:B", "stop:A", "host.closed"]
FAIL_B_LOG = ["start:A", "fail:B", "stop:A"]


def sha256_file(path: pathlib.Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def profile(services: str) -> str:
    return f'schema: "musk.profile/v1"\nservices: [ {services} ]\n'


class TimedCase(unittest.TestCase):
    """Records wall time per test (setup, body, assertions and cleanup)."""

    timings: dict[str, float] = {}

    def run(self, result=None):
        started = time.perf_counter()
        try:
            return super().run(result)
        finally:
            elapsed = time.perf_counter() - started
            type(self).timings[self.id().rsplit(".", 1)[-1]] = round(elapsed, 3)


class HarnessCase(TimedCase):
    exe = EXE

    @classmethod
    def setUpClass(cls):
        cls.preparation_error = None
        if not PROVENANCE.is_file() or not EXE.is_file():
            cls.preparation_error = (
                f"prepared harness missing ({EXE.name} or provenance.json); run: {PREPARE_COMMAND}")
            return
        cls.provenance = json.loads(PROVENANCE.read_text(encoding="utf-8"))
        prov = cls.provenance
        stale = []
        if sha256_file(EXE) != prov["binary"]["sha256"]:
            stale.append("build/musk-next.exe")
        for rel, expected in prov["sources"].items():
            path = HARNESS / rel
            if not path.is_file() or sha256_file(path) != expected:
                stale.append(rel)
        for key, probe in prov["probes"].items():
            if not pathlib.Path(probe["exe"]).is_file() or sha256_file(
                    pathlib.Path(probe["exe"])) != probe["exe_sha256"]:
                stale.append(f"probe-{key}.exe")
        if stale:
            cls.preparation_error = (
                f"stale preparation ({', '.join(stale)}); rerun: {PREPARE_COMMAND}")

    def setUp(self):
        if self.preparation_error:
            self.fail(f"preparation failure: {self.preparation_error}")
        self.tmp = pathlib.Path(tempfile.mkdtemp(prefix="plan108-"))
        self.home = self.tmp / "home"
        (self.home / "profiles").mkdir(parents=True)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    # -- helpers -----------------------------------------------------------
    def write_profile(self, name: str, text: str) -> pathlib.Path:
        path = self.home / "profiles" / f"{name}.at"
        path.write_text(text, encoding="utf-8", newline="\n")
        return path

    def run_next(self, *args: str, env_overrides: dict[str, str] | None = None,
                 ) -> subprocess.CompletedProcess:
        env = {k: v for k, v in os.environ.items()
               if not k.upper().startswith(("AUTO_", "MUSK_"))}
        if env_overrides:
            env.update(env_overrides)
        return subprocess.run([str(self.exe)] + list(args), cwd=str(self.tmp), env=env,
                              capture_output=True, text=True, encoding="utf-8",
                              errors="replace", timeout=LIMIT_SECONDS)

    def inspect(self, name: str, *extra: str, env_overrides=None):
        return self.run_next("--home", str(self.home), "--profile", name, *extra,
                             "inspect-config", env_overrides=env_overrides)

    def start(self, name: str, log: pathlib.Path, env_overrides=None):
        return self.run_next("--home", str(self.home), "--profile", name, "start", "--once",
                             env_overrides={"MUSK_FIXTURE_LOG": str(log), **(env_overrides or {})})

    def diagnostic(self, proc: subprocess.CompletedProcess) -> dict:
        lines = [line for line in proc.stderr.splitlines() if line.strip()]
        self.assertEqual(len(lines), 1, f"exactly one diagnostic line expected: {proc.stderr!r}")
        return json.loads(lines[0])


class TestNativeHarness(HarnessCase):
    @classmethod
    def tearDownClass(cls):
        evidence = os.environ.get("PLAN108_EVIDENCE")
        if evidence:
            path = pathlib.Path(evidence)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps({"timings_seconds": cls.timings}, indent=2) + "\n",
                            encoding="utf-8")

    # -- V-01 / AC-01 ------------------------------------------------------
    def test_v01_help_exits_zero(self):
        proc = self.run_next("--help")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn("inspect-config", proc.stdout)
        self.assertIn("start --once", proc.stdout)
        self.assertEqual(proc.stderr, "")

    def test_v01_two_module_probes_42_and_44(self):
        prov = self.provenance["probes"]
        self.assertEqual(prov["42"]["generation"]["proof"]["engine"], "a2r")
        self.assertEqual(prov["42"]["generation"]["proof"]["legacy_dispatches"], 0)
        seen = {}
        for value in ("42", "44"):
            exe = pathlib.Path(prov[value]["exe"])
            self.assertEqual(sha256_file(exe), prov[value]["exe_sha256"])
            proc = subprocess.run([str(exe)], cwd=str(self.tmp), capture_output=True,
                                  text=True, timeout=LIMIT_SECONDS)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            seen[value] = proc.stdout.strip()
        self.assertEqual(seen, {"42": "value:42", "44": "value:44"})

    def test_v01_standalone_outside_repo_without_external_runtime(self):
        outside = self.tmp / "outside"
        outside.mkdir()
        exe = outside / "musk-next.exe"
        shutil.copy2(self.exe, exe)
        self.assertEqual(sha256_file(exe), self.provenance["binary"]["sha256"])
        env = {k: v for k, v in os.environ.items()
               if not k.upper().startswith(("AUTO_", "MUSK_"))}
        env["PATH"] = str(pathlib.Path(env.get("SystemRoot", r"C:\Windows")) / "System32")
        self.write_profile("dev", PROFILE_DEV)
        proc = subprocess.run(
            [str(exe), "--home", str(self.home), "--profile", "dev", "inspect-config"],
            cwd=str(outside), env=env, capture_output=True, text=True, encoding="utf-8",
            timeout=LIMIT_SECONDS)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(json.loads(proc.stdout)["services"][0]["id"], "A")

    # -- V-02 / AC-02 ------------------------------------------------------
    def test_v02_overlay_replaces_whole_entry(self):
        self.write_profile("dev", PROFILE_DEV)
        overlay = self.tmp / "overlay.at"
        overlay.write_text(OVERLAY_B, encoding="utf-8", newline="\n")
        proc = self.inspect("dev", "--overlay", str(overlay))
        self.assertEqual(proc.returncode, 0, proc.stderr)
        services = {s["id"]: s for s in json.loads(proc.stdout)["services"]}
        self.assertEqual([s["id"] for s in json.loads(proc.stdout)["services"]],
                         ["A", "B", "C"])
        self.assertEqual(services["B"]["source"], "overlay")
        self.assertEqual(services["B"]["provider"], "test.service")
        self.assertEqual(services["B"]["settings"], {"label": "overlay"})
        self.assertNotIn("token_env", json.dumps(services["B"]))
        self.assertEqual(services["C"]["source"], "profile")
        self.assertEqual(services["A"]["source"], "builtin")
        again = self.inspect("dev", "--overlay", str(overlay))
        self.assertEqual(again.stdout, proc.stdout, "effective config must be deterministic")

    def test_v02_without_overlay_keeps_reference_name_but_no_secret(self):
        self.write_profile("dev", PROFILE_DEV)
        proc = self.inspect("dev", env_overrides={"MUSK_FIXTURE_KEY": SECRET})
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn('"token_env":"MUSK_FIXTURE_KEY"', proc.stdout)
        self.assertNotIn(SECRET, proc.stdout)

    def test_v02_secret_literal_is_masked(self):
        self.write_profile("leak", profile(
            '{ id: "X", provider: "test.service", requires: ["A"], '
            f'settings: {{ token_env: "MUSK_FIXTURE_KEY", note: "{SECRET}" }} }}'))
        proc = self.inspect("leak", env_overrides={"MUSK_FIXTURE_KEY": SECRET})
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertNotIn(SECRET, proc.stdout)
        self.assertIn('"note":"***"', proc.stdout)
        self.assertIn('"token_env":"MUSK_FIXTURE_KEY"', proc.stdout)

    def test_v02_refusals_exit_two_with_stable_codes(self):
        log = self.tmp / "log.txt"
        cases = {
            "bad_schema": ('schema: "other/v9"\nservices: []\n', "code"),
            "unknown_field": (profile('{ id: "X", provider: "test.service", bogus: 1 }'), "field"),
            "unknown_field_missing_id": (profile('{ provider: "test.service" }'), "field"),
            "duplicate_id": (profile('{ id: "B", provider: "test.service" }, '
                                     '{ id: "B", provider: "test.service" }'), "id"),
            "missing_dependency": (profile('{ id: "X", provider: "test.service", '
                                           'requires: ["nope"] }'), "id"),
            "dependency_cycle": (profile(
                '{ id: "C", provider: "test.service", requires: ["X"] }, '
                '{ id: "X", provider: "test.service", requires: ["C"] }'), "cycle"),
        }
        for name, (text, key) in cases.items():
            with self.subTest(case=name):
                self.write_profile("case", text)
                proc = self.inspect("case", env_overrides={"MUSK_FIXTURE_LOG": str(log)})
                self.assertEqual(proc.returncode, 2, proc.stderr)
                self.assertEqual(proc.stdout, "")
                diag = self.diagnostic(proc)
                self.assertEqual(diag["code"],
                                 "unknown_field" if name == "unknown_field_missing_id" else name)
                self.assertIn(key, diag)
        self.assertFalse(log.exists(), "inspect-config must never activate a service")

    def test_v02_missing_profile_and_bad_args_exit_two(self):
        proc = self.inspect("absent")
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(self.diagnostic(proc)["code"], "profile_not_found")
        proc = self.run_next("inspect-config")
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(self.diagnostic(proc)["code"], "bad_args")
        proc = self.run_next("--home", str(self.home), "--profile", "dev", "start", "--bogus")
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(self.diagnostic(proc)["code"], "bad_args")
        proc = self.run_next("inspect-config", "--help")
        self.assertEqual(proc.returncode, 0)
        self.assertIn("inspect-config", proc.stdout)

    def test_v02_malformed_documents_are_refused(self):
        cases = {
            "leading_zero_int": ("bad_schema", profile('{ id: "X", provider: "p", '
                                                       'settings: { port: 007 } }')),
            "unknown_escape": ("bad_schema", profile('{ id: "X", provider: "p", '
                                                          'settings: { a: "b\\qc" } }')),
            "raw_newline_in_string": ("bad_schema", 'schema: "musk.profile/v1"\nservices: [ { id: "a'),
            "duplicate_setting_key": ("bad_schema", profile('{ id: "X", provider: "p", '
                                                                'settings: { a: "1", a: "2" } }')),
            "duplicate_service_field": ("bad_schema", profile('{ id: "X", id: "Y", provider: "p" }')),
            "duplicate_top_level_key": ("bad_schema", 'schema: "musk.profile/v1"\nschema: "x"\n'
                                                           'services: []\n'),
            "duplicate_after_nested_object": ("bad_schema", 'schema: "musk.profile/v1"\n'
                                                         'services: [ { id: "X", provider: "p" } ]\n'
                                                         'schema: "musk.profile/v1"\n'),
            "duplicate_field_after_nested_object": ("bad_schema", profile(
                '{ id: "X", provider: "p", settings: { a: "1" }, id: "Y" }')),
            "negative_zero": ("bad_schema", profile('{ id: "X", provider: "p", '
                                                        'settings: { z: -0 } }')),
            "unknown_top_level_field": ("unknown_field", 'schema: "musk.profile/v1"\nservices: []\n'
                                                           'extra: 1\n'),
        }
        for name, (code, text) in cases.items():
            with self.subTest(case=name):
                self.write_profile("case", text)
                proc = self.inspect("case")
                self.assertEqual(proc.returncode, 2, proc.stderr)
                self.assertEqual(self.diagnostic(proc)["code"], code)

    def test_v02_same_key_name_at_different_nesting_levels_is_valid(self):
        # Accepted controls for the per-object duplicate check: a key of the
        # enclosing object that appears after a nested object holding a key
        # of the same name must not be mistaken for a repeat.
        cases = {
            "top_schema_after_services": 'services: [ { id: "X", provider: "test.service", '
                                         'settings: { schema: "x" } } ]\nschema: "musk.profile/v1"\n',
            "requires_after_settings": profile('{ id: "X", provider: "test.service", '
                                              'settings: { requires: "x" }, requires: ["A"] }'),
            "id_after_settings": profile('{ provider: "test.service", settings: { id: "x" }, '
                                         'id: "X" }'),
            "second_service_repeats_keys": profile('{ id: "X", provider: "p", settings: { a: "1" } }, '
                                                   '{ id: "Y", provider: "p", settings: { a: "2" } }'),
        }
        for name, text in cases.items():
            with self.subTest(case=name):
                self.write_profile("case", text)
                proc = self.inspect("case")
                self.assertEqual(proc.returncode, 0, proc.stderr)
                json.loads(proc.stdout)

    def test_v02_short_secret_keeps_identifiers_intact(self):
        self.write_profile("dev", PROFILE_DEV)
        proc = self.inspect("dev", env_overrides={"MUSK_FIXTURE_KEY": "A"})
        self.assertEqual(proc.returncode, 0, proc.stderr)
        document = json.loads(proc.stdout)
        self.assertEqual(document["services"][0]["id"], "A")
        self.assertEqual(document["services"][2]["requires"], ["B"])
        self.assertNotIn("A", document["services"][1]["settings"].values())

    def test_v02_diagnostics_mask_secrets(self):
        self.write_profile("leak", profile(
            '{ id: "X", provider: "test.service", requires: ["ZZZ"], '
            'settings: { token_env: "MUSK_FIXTURE_KEY" } }'))
        proc = self.inspect("leak", env_overrides={"MUSK_FIXTURE_KEY": "ZZZ"})
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(self.diagnostic(proc)["missing"], "***")
        self.assertNotIn("ZZZ", proc.stdout + proc.stderr)

    def test_v02_flag_after_subcommand_is_usage_error(self):
        self.write_profile("dev", PROFILE_DEV)
        proc = self.run_next("inspect-config", "--home", str(self.home), "--profile", "dev")
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(self.diagnostic(proc)["code"], "bad_args")

    # -- V-03 / AC-03 ------------------------------------------------------
    def test_v03_success_sequence_and_reverse_release(self):
        self.write_profile("dev", PROFILE_DEV)
        log = self.tmp / "log.txt"
        proc = self.start("dev", log)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(proc.stderr, "")
        self.assertEqual(log.read_text(encoding="utf-8").splitlines(), SUCCESS_LOG)

    def test_v03_failed_prepare_rolls_back_without_ready(self):
        self.write_profile("dev", PROFILE_DEV)
        log = self.tmp / "log.txt"
        proc = self.start("dev", log, env_overrides={"MUSK_FIXTURE_FAIL": "B"})
        self.assertEqual(proc.returncode, 1, proc.stderr)
        self.assertEqual(log.read_text(encoding="utf-8").splitlines(), FAIL_B_LOG)
        diag = self.diagnostic(proc)
        self.assertEqual(diag, {"code": "service_start_failed", "id": "B"})

    def test_v03_invalid_graph_is_rejected_before_any_start(self):
        log = self.tmp / "log.txt"
        for text in (profile('{ id: "X", provider: "test.service", requires: ["nope"] }'),
                     profile('{ id: "C", provider: "test.service", requires: ["X"] }, '
                             '{ id: "X", provider: "test.service", requires: ["C"] }')):
            with self.subTest(text=text[:40]):
                self.write_profile("bad", text)
                proc = self.start("bad", log)
                self.assertEqual(proc.returncode, 2, proc.stderr)
                self.assertIn(self.diagnostic(proc)["code"],
                              ("missing_dependency", "dependency_cycle"))
                self.assertFalse(log.exists(), "no event may be written before admission")

    def test_v03_no_residual_process_or_listener(self):
        self.write_profile("dev", PROFILE_DEV)
        log = self.tmp / "log.txt"
        proc = subprocess.Popen(
            [str(self.exe), "--home", str(self.home), "--profile", "dev", "start", "--once"],
            cwd=str(self.tmp), env={**os.environ, "MUSK_FIXTURE_LOG": str(log)},
            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        pid = proc.pid
        out, err = proc.communicate(timeout=LIMIT_SECONDS)
        self.assertEqual(proc.returncode, 0, err.decode("utf-8", "replace"))
        self.assertEqual(log.read_text(encoding="utf-8").splitlines(), SUCCESS_LOG)
        self.assertIsNotNone(proc.poll(), "the foreground process must have exited")
        self.assertEqual(out, b"")
        tasklist = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"],
                                  capture_output=True, text=True, timeout=LIMIT_SECONDS).stdout
        self.assertNotIn(str(pid), tasklist, f"pid {pid} still present: {tasklist}")
        netstat = subprocess.run(["netstat", "-ano", "-p", "TCP"], capture_output=True,
                                 text=True, timeout=LIMIT_SECONDS).stdout
        self.assertFalse([line for line in netstat.splitlines()
                          if line.split() and line.split()[-1] == str(pid)],
                         "the harness must not own a TCP socket")


class TestCoexistence(HarnessCase):
    """V-04 / AC-04: the old Musk roots are read-only inputs here."""

    @classmethod
    def tearDownClass(cls):
        TestNativeHarness.tearDownClass()


    OLD_ROOT = pathlib.Path.home() / ".config" / "autoos"

    def snapshot(self) -> dict:
        """Name list + metadata digest of the old root. Directory-entry stats
        only: no file is opened, so the cost does not depend on antivirus or
        cold-cache reads of a large tree."""
        override = os.environ.get("AUTOOS_HOME")
        root = pathlib.Path(override) if override else self.OLD_ROOT
        if not root.is_dir():
            return {}
        snapshot = {}
        stack = [root]
        while stack:
            with os.scandir(stack.pop()) as entries:
                for entry in entries:
                    path = pathlib.Path(entry.path)
                    rel = str(path.relative_to(root))
                    stat = entry.stat(follow_symlinks=False)
                    if entry.is_symlink() or (hasattr(path, "is_junction") and path.is_junction()):
                        snapshot[rel] = "link"
                    elif entry.is_dir(follow_symlinks=False):
                        snapshot[rel] = "dir"
                        stack.append(path)
                    else:
                        snapshot[rel] = (stat.st_size, stat.st_mtime_ns)
        return snapshot

    def test_v04_old_roots_untouched_and_no_listener(self):
        before = self.snapshot()
        self.write_profile("dev", PROFILE_DEV)
        log = self.tmp / "log.txt"
        inspect = self.inspect("dev", env_overrides={"MUSK_FIXTURE_LOG": str(log)})
        self.assertEqual(inspect.returncode, 0, inspect.stderr)
        started = self.start("dev", log)
        self.assertEqual(started.returncode, 0, started.stderr)
        self.assertEqual(log.read_text(encoding="utf-8").splitlines(), SUCCESS_LOG)
        after = self.snapshot()
        self.assertEqual(before, after, "old Musk config/session roots must be unchanged")
        musk_next = [line for line in subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq musk-next.exe", "/NH"], capture_output=True,
            text=True, timeout=LIMIT_SECONDS).stdout.splitlines() if "musk-next" in line.lower()]
        self.assertEqual(musk_next, [], "no musk-next process may survive a foreground run")


if __name__ == "__main__":
    unittest.main(verbosity=2, argv=[sys.argv[0]] + sys.argv[1:])
