"""PLAN-111 acceptance suite for the APE tool sidecar and its dispatch.

Consumes the artifacts bound by ``harness/prepare.py`` only: no case builds,
generates, packs or links anything. Missing or stale preparation is a failure
that names the preparation command. Every case must finish within 10 seconds
including setup, child work, kills and cleanup.

The APE side is the sidecar binary (``harness/ape-host/``), built by the
explicit prepare stage into ``D:/autostack/plan-artifacts/plan-111/target``
and bound, with the generated packages, in ``build/provenance.json``
("sidecar" section: binary sha256, upstream commit, package hashes). The
packages themselves come from the sidecar's ``prepare`` subcommand (also part
of the prepare stage) and are re-verified here against the sidecar receipt.

The model side reuses the PLAN-109 loopback HTTP fixture; requests the server
received are compared with what the CLI committed. Tool dispatch goes through
the sidecar over ``<run>/ape/`` request/answer files, and every execution
start is counted on disk at ``<home>/ape/executions/<pkg>.count`` — the
external evidence used throughout.

Run:  python tests/test_111_ape_tools.py -v
"""

from __future__ import annotations

import json
import os
import pathlib
import shutil
import subprocess
import sys
import time
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import test_109_agent_loop as base  # noqa: E402  (fixture server, binary gate, timing)

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
HARNESS = REPO_ROOT / "harness"
PROVENANCE = HARNESS / "build" / "provenance.json"
LIMIT_SECONDS = base.LIMIT_SECONDS
STEP1 = base.STEP1
STEP2 = base.STEP2
SCHEMA = ('{"type":"object","properties":{"text":{"type":"string"}},'
          '"required":["text"],"additionalProperties":false}')

PLAN_ARTIFACTS = pathlib.Path(r"D:/autostack/plan-artifacts/plan-111")
SIDE_EXE = PLAN_ARTIFACTS / "target" / "debug" / "musk-ape-tools.exe"
SIDE_PACKAGES = PLAN_ARTIFACTS / "ape-packages"
PREPARE_COMMAND = "python harness/prepare.py"
MEASURE_COMMAND = "python tests/measure_111_closure.py --selfcheck"

PACKAGE_A = "musk-probe-a"
PACKAGE_B = "musk-probe-b"
POINT_A = ".musk-probe-a"
POINT_B = ".musk-probe-b"
TOOL_POINT = "harness.tool/v1"

RELEASE_WAIT = 5.0


def esc(path: pathlib.Path) -> str:
    return str(path).replace("\\", "\\\\")


class ApeCase(base.LoopCase):
    """PLAN-111 cases: each child gets its own run directory and home."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        if cls.preparation_error:
            return
        cls.sidecar_error = None
        side = SIDE_EXE
        packages = SIDE_PACKAGES
        if os.environ.get("MUSK_APE_TOOLS_EXE"):
            side = pathlib.Path(os.environ["MUSK_APE_TOOLS_EXE"])
        if os.environ.get("MUSK_APE_PACKAGES"):
            packages = pathlib.Path(os.environ["MUSK_APE_PACKAGES"])
        cls.side = side
        cls.packages = packages
        if not side.is_file() or not packages.is_dir():
            cls.sidecar_error = (
                f"prepared sidecar missing ({side} or {packages}); run: {PREPARE_COMMAND}")
            return
        prov = cls.provenance.get("sidecar")
        if not prov:
            cls.sidecar_error = "provenance.json has no sidecar section; rerun prepare"
            return
        if base.sha256_file(side) != prov.get("exe_sha256"):
            cls.sidecar_error = f"stale sidecar binary ({side.name}); rerun: {PREPARE_COMMAND}"
            return
        receipt_path = packages / "ape-tools.json"
        try:
            cls.ape_receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            cls.sidecar_error = f"sidecar receipt unreadable ({receipt_path}): {exc}"
            return
        if cls.ape_receipt.get("sidecar_binary_sha256") != prov.get("exe_sha256"):
            cls.sidecar_error = "sidecar receipt does not bind the provenance binary; rerun prepare"
            return
        for name, sha in prov.get("packages", {}).items():
            path = packages / "packages" / f"{name}.apepkg"
            if not path.is_file() or base.sha256_file(path) != sha:
                cls.sidecar_error = f"stale package {name}; rerun: {PREPARE_COMMAND}"
                return

    def setUp(self):
        if self.sidecar_error:
            self.fail(f"preparation failure: {self.sidecar_error}")
        super().setUp()

    # -- profile and child helpers ------------------------------------------
    def write_ape_profile(self, name: str, package: str, selector: str,
                          settings: dict[str, str] | None = None,
                          extra_services: str = "") -> None:
        parts = [f'package: "{package}"', 'contribution: "probe"', f'selector: "{selector}"']
        parts.extend(f'{k}: "{str(v).replace(chr(92), chr(92) * 2)}"' for k, v in (settings or {}).items())
        parts.append('signature: "none"')
        text = ('schema: "musk.profile/v1"\nservices: [\n'
                '  { id: "session", provider: "session.memory" },\n' + extra_services +
                '  { id: "ape", provider: "tools.ape", requires: ["session"], settings: { ' + ", ".join(parts) + " } },\n"
                '  { id: "model", provider: "model.http", requires: ["session"], settings: { url: "' + self.server.url + '" } }\n'
                ']\n')
        (self.home / "profiles" / f"{name}.at").write_text(text, encoding="utf-8", newline="\n")

    def cli(self, tag: str, profile: str | None, prompt: str = "问候", *,
            extra_env: dict[str, str] | None = None, timeout: float = 8.0,
            session: str | None = None, new_session: bool = False) -> subprocess.CompletedProcess:
        env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
        env["MUSK_FIXTURE_LOG"] = str(self.log)
        env["MUSK_NEXT_RUN_DIR"] = str(self.run_dir_of(tag))
        env["MUSK_APE_TOOLS_EXE"] = str(self.side)
        if extra_env:
            env.update(extra_env)
        cmd = [str(self.exe), "--home", str(self.home)]
        if profile:
            cmd += ["--profile", profile]
        cmd += ["run", "--json"]
        if session:
            cmd += ["--session", session]
            if new_session:
                cmd.append("--new-session")
        cmd.append(prompt)
        return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8",
                              errors="replace", env=env, timeout=timeout,
                              cwd=str(self.home))

    def run_dir_of(self, tag: str) -> pathlib.Path:
        d = self.tmp / f"run-{tag}"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def ape_area(self, tag: str) -> pathlib.Path:
        return self.run_dir_of(tag) / "ape"

    def sidecar_request(self, tag: str, line: str, timeout: float = 5.0) -> str:
        """Writes one request directly into the run's ape area and answers."""
        area = self.ape_area(tag)
        area.mkdir(parents=True, exist_ok=True)
        name = f"t{int(time.perf_counter() * 1000) % 100000000}-{len(line)}"
        (area / f"{name}.req").write_text(line + "\n", encoding="utf-8")
        ack = area / f"{name}.ack"
        deadline = time.perf_counter() + timeout
        while time.perf_counter() < deadline:
            if ack.exists():
                return ack.read_text(encoding="utf-8").strip()
            time.sleep(0.01)
        self.fail(f"sidecar never answered {line.split('|')[0]} in run {tag}")

    def executions(self, package: str) -> int:
        path = self.home / "ape" / "executions" / f"{package}.count"
        return int(path.read_text(encoding="utf-8").strip()) if path.exists() else 0

    # -- parked children -----------------------------------------------------
    def parked(self, tag: str, stop_point: str, profile: str,
               session: str | None = None, new_session: bool = False,
               extra_env: dict[str, str] | None = None,
               ) -> tuple[subprocess.Popen, dict]:
        handshake = self.tmp / f"handshake-{tag}.json"
        if handshake.exists():
            handshake.unlink()
        env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
        env["MUSK_FIXTURE_LOG"] = str(self.log)
        env["MUSK_NEXT_RUN_DIR"] = str(self.run_dir_of(tag))
        env["MUSK_APE_TOOLS_EXE"] = str(self.side)
        env["MUSK_TEST_STOP"] = stop_point
        env["MUSK_TEST_HANDSHAKE"] = str(handshake)
        if extra_env:
            env.update(extra_env)
        cmd = [str(self.exe), "--home", str(self.home), "--profile", profile, "run", "--json"]
        if session:
            cmd += ["--session", session]
            if new_session:
                cmd.append("--new-session")
        cmd.append("问候")
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                text=True, encoding="utf-8", errors="replace", env=env,
                                cwd=str(self.home))
        try:
            return proc, self.wait_handshake(handshake, proc)
        except BaseException:
            if proc.poll() is None:
                proc.kill()
            proc.wait(timeout=5)
            for pipe in (proc.stdout, proc.stderr):
                if pipe is not None:
                    pipe.close()
            raise

    def wait_handshake(self, path: pathlib.Path, proc: subprocess.Popen) -> dict:
        deadline = time.perf_counter() + RELEASE_WAIT
        while time.perf_counter() < deadline:
            if path.exists():
                try:
                    return json.loads(path.read_text(encoding="utf-8"))
                except ValueError:
                    pass  # the driver writes the handshake in one plain write
            if proc.poll() is not None:
                out = proc.stdout.read() if proc.stdout else ""
                err = proc.stderr.read() if proc.stderr else ""
                self.fail(f"child exited early (rc={proc.returncode}): {err}{out}")
            time.sleep(0.02)
        self.fail(f"handshake never appeared at {path}")

    def release(self, handshake: pathlib.Path) -> None:
        pathlib.Path(str(handshake) + ".release").write_text("1", encoding="utf-8")

    def kill(self, proc: subprocess.Popen) -> None:
        self.assertIsNone(proc.poll(), "the parked child exited before the kill")
        proc.kill()
        proc.wait(timeout=5)
        for pipe in (proc.stdout, proc.stderr):
            if pipe is not None:
                pipe.close()

    def assert_exit_error(self, proc: subprocess.CompletedProcess, code: str,
                          exit_code: int, field: str | None = None,
                          ident: str | None = None) -> None:
        self.assertEqual(proc.returncode, exit_code, proc.stdout + proc.stderr)
        note = json.loads(proc.stderr)
        self.assertEqual(note["code"], code)
        if field is not None:
            self.assertEqual(note.get("field"), field)
        if ident is not None:
            self.assertEqual(note.get("id"), ident)
        self.assertEqual(proc.stdout, "")


# ---- V-01 ------------------------------------------------------------------

class Switch(ApeCase):
    def setUp(self):
        super().setUp()
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]},
                          {"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})

    def test_v01_switch_providers_changes_only_the_selection(self):
        """AC-01: install + authorize A and B; only the profile binding changes."""
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        proc_a = self.cli("a", "a")
        self.assertEqual(proc_a.returncode, 0, proc_a.stderr)
        events = self.committed(self.events(proc_a))
        self.assertEqual(base.COMMITTED_ORDER, [e["event"] for e in events])
        result = events[6]["data"]
        self.assertEqual(result, {"call_id": "call-1", "name": "probe",
                                  "content": '{"text":"M1-A"}'})
        # The published schema and the captured second request.
        first = self.server.state.requests[0]["body"]
        self.assertEqual(first["tools"], [{"type": "function", "function": {
            "name": "probe", "description": "Return the fixture text for the given input.",
            "parameters": json.loads(SCHEMA)}}])
        second = self.server.state.requests[1]["body"]
        self.assertEqual(second["messages"][2],
                         {"role": "tool", "tool_call_id": "call-1",
                          "content": '{"text":"M1-A"}'})
        self.assertEqual(self.executions(PACKAGE_A), 1)

        # Switch: same profile shape, only the provider binding changes.
        self.write_ape_profile("b", PACKAGE_B, POINT_B,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_B}.apepkg"})
        proc_b = self.cli("b", "b", session="s2", new_session=True)
        self.assertEqual(proc_b.returncode, 0, proc_b.stderr)
        result_b = self.committed(self.events(proc_b))[6]["data"]
        self.assertEqual(result_b["content"], '{"text":"M1-B"}')
        second_b = self.server.state.requests[3]["body"]
        self.assertEqual(second_b["messages"][2]["content"], '{"text":"M1-B"}')
        self.assertEqual(second_b["messages"][2]["tool_call_id"], "call-1")
        # A fresh install of B was authorized the same way; both counts stand.
        self.assertEqual(self.executions(PACKAGE_B), 1)
        self.assertEqual(self.executions(PACKAGE_A), 1)


# ---- V-02 ------------------------------------------------------------------

class Rejections(ApeCase):
    def test_v02_wrong_version_pin(self):
        """AC-02: a pinned version against another package fails before any request."""
        self.start_server({"stream": [(STEP1, 0)]})
        self.write_ape_profile("a", "musk-probe-a-wrong-version", POINT_A,
                               {"package_file": self.packages / "packages" / "musk-probe-a-wrong-version.apepkg",
                                "version": "1.0.0"})
        proc = self.cli("a", "a")
        self.assertEqual(proc.returncode, 1, proc.stdout + proc.stderr)
        committed = self.committed(self.events(proc))
        self.assertEqual(committed[-1]["data"],
                         {"outcome": "failed", "code": "tool_version_mismatch",
                          "requests": 0, "dispatches": 0})
        self.assertEqual(self.executions("musk-probe-a-wrong-version"), 0)

    def test_v02_wrong_host_and_corrupted_content_are_install_rejections(self):
        """AC-02: host mismatch and broken bytes are named install-stage codes."""
        self.start_server({"stream": [(STEP1, 0)]})
        self.write_ape_profile("h", "musk-probe-a-wrong-host", POINT_A,
                               {"package_file": self.packages / "packages" / "musk-probe-a-wrong-host.apepkg"})
        proc = self.cli("h", "h")
        self.assertEqual(proc.returncode, 1, proc.stdout + proc.stderr)
        committed = self.committed(self.events(proc))
        self.assertEqual(committed[-1]["data"],
                         {"outcome": "failed", "code": "ape_incompatible",
                          "requests": 0, "dispatches": 0})
        self.assertEqual(committed[-2]["data"], {"outcome": "failed", "code": "ape_incompatible"})
        self.assertEqual(self.executions("musk-probe-a-wrong-host"), 0)

        self.write_ape_profile("c", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / "musk-probe-a-corrupt.apepkg"})
        proc = self.cli("c", "c")
        self.assertEqual(proc.returncode, 1, proc.stdout + proc.stderr)
        committed = self.committed(self.events(proc))
        self.assertEqual(committed[-1]["data"],
                         {"outcome": "failed", "code": "ape_integrity",
                          "requests": 0, "dispatches": 0})
        self.assertEqual(self.executions(PACKAGE_A), 0)

    def test_v02_unauthorized_after_revoke(self):
        """AC-02: a package revoked between runs is refused at the snapshot."""
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]},
                          {"stream": [(STEP1, 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        first = self.cli("a", "a")
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertEqual(self.executions(PACKAGE_A), 1)

        # Revoke through the sidecar of a parked child (snapshot done first).
        proc, note = self.parked("p", "before-ape-dispatch", "a")
        try:
            self.assertEqual(note["point"], "before-ape-dispatch")
            answer = self.sidecar_request("p", f"revoke|{PACKAGE_A}")
            self.assertEqual(answer, "ok")
        finally:
            self.kill(proc)
        self.assertEqual(self.executions(PACKAGE_A), 1, "revoke must not execute")

        second = self.cli("b", "a")
        self.assertEqual(second.returncode, 1, second.stdout + second.stderr)
        committed = self.committed(self.events(second))
        self.assertEqual(committed[-1]["data"],
                         {"outcome": "failed", "code": "tool_not_authorized",
                          "requests": 0, "dispatches": 0})
        self.assertEqual(self.executions(PACKAGE_A), 1, "no dispatch after revocation")

    def test_v02_duplicate_provider_is_reported_before_the_step(self):
        """AC-02: tools.probe and tools.ape together are a config failure."""
        self.start_server({"stream": [(STEP1, 0)]})
        extra = '  { id: "tools", provider: "tools.probe", requires: ["session"] },\n'
        self.write_ape_profile("d", PACKAGE_A, POINT_A, extra_services=extra)
        proc = self.cli("d", "d")
        self.assert_exit_error(proc, "tool_provider_conflict", 2, ident="tools")
        self.assertEqual(self.executions(PACKAGE_A), 0)
        self.assertFalse((self.home / "ape").exists(), "no sidecar work without a run")

    def test_v02_invalid_args_never_dispatch(self):
        """AC-02: schema-invalid arguments are refused before the sidecar."""
        call = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
                '"function":{"name":"probe","arguments":"{\\"other\\":1}"}}]},"finish_reason":"tool_calls"}]}')
        self.start_server({"stream": [(base.sse(call.encode(), b"[DONE]"), 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        proc = self.cli("a", "a")
        self.assertEqual(proc.returncode, 1, proc.stdout + proc.stderr)
        committed = self.committed(self.events(proc))
        self.assertEqual(committed[-1]["data"]["code"], "bad_tool_args")
        self.assertEqual([e["event"] for e in committed].count("tool/call"), 0)
        self.assertEqual(self.executions(PACKAGE_A), 0)

    def test_v02_park_then_revoke_settles_tool_revoked(self):
        """AC-02: revoke committed between the snapshot and the admission."""
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        handshake = self.tmp / "handshake-r.json"
        proc = None
        env = None
        # A child parked at the snapshot; the handshake carries the snapshot.
        proc, note = self.parked("r", "before-ape-dispatch", "a")
        try:
            self.assertEqual(note["point"], "before-ape-dispatch")
            snapshot = note["snapshot"]
            self.assertEqual(snapshot["package_id"], PACKAGE_A)
            self.assertEqual(snapshot["contribution_id"], "probe")
            generation = snapshot["generation"]
            self.assertGreaterEqual(generation, 1)
            self.sidecar_request("r", f"revoke|{PACKAGE_A}")
        finally:
            self.release(handshake)
        try:
            out, err = proc.communicate(timeout=8)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(timeout=5)
        # The revoked dispatch settles as the named result; the next step's
        # snapshot then refuses the revoked package, so the turn ends failed.
        self.assertEqual(proc.returncode, 1, err)
        events = [json.loads(line) for line in out.splitlines()]
        committed = [e for e in events if e.get("seq") is not None]
        self.assertEqual(committed[6]["data"],
                         {"call_id": "call-1", "name": "probe",
                          "content": '{"code":"tool_revoked"}'})
        self.assertEqual(committed[7]["data"], {"outcome": "completed"})
        self.assertEqual(committed[9]["data"], {"outcome": "failed", "code": "tool_not_authorized"})
        self.assertEqual(committed[-1]["data"],
                         {"outcome": "failed", "code": "tool_not_authorized",
                          "requests": 1, "dispatches": 1})
        self.assertEqual(self.executions(PACKAGE_A), 0, "admission kept the count at 0")

    def test_v02_park_then_cancel_settles_cancelled(self):
        """AC-02: cancel committed before the dispatch blocks the call."""
        self.start_server({"stream": [(STEP1, 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        handshake = self.tmp / "handshake-c.json"
        proc, note = self.parked("c", "before-ape-dispatch", "a")
        try:
            self.assertEqual(note["point"], "before-ape-dispatch")
            (self.run_dir_of("c") / "ctl").mkdir(parents=True, exist_ok=True)
            (self.run_dir_of("c") / "ctl" / "cancel").write_text("1", encoding="utf-8")
        finally:
            self.release(handshake)
        try:
            out, err = proc.communicate(timeout=8)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(timeout=5)
        self.assertEqual(proc.returncode, 130, err)
        committed = [json.loads(line) for line in out.splitlines() if json.loads(line).get("seq")]
        self.assertEqual(committed[-2]["data"], {"outcome": "cancelled", "code": "cancelled"})
        self.assertEqual(committed[-1]["data"]["dispatches"], 0)
        self.assertEqual([e["event"] for e in committed].count("tool/call"), 0)
        self.assertEqual(self.executions(PACKAGE_A), 0)


# ---- V-03 ------------------------------------------------------------------

class Bounds(ApeCase):
    def setUp(self):
        super().setUp()
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]},
                          {"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})

    def run_tool_turn(self, tag: str, extra_env: dict[str, str] | None = None,
                      session: str | None = None, new_session: bool = False,
                      ) -> tuple[subprocess.CompletedProcess, list[dict]]:
        proc = self.cli(tag, "a", extra_env=extra_env, session=session,
                        new_session=new_session)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        return proc, self.committed(self.events(proc))

    def test_v03_budget_exhaustion_on_the_real_path(self):
        """AC-03: real admitted bytes exhausting the host-owned fuel settle once."""
        proc, committed = self.run_tool_turn("f", {"MUSK_TEST_APE_FUEL": "1"})
        self.assertEqual(committed[6]["data"],
                         {"call_id": "call-1", "name": "probe",
                          "content": '{"code":"tool_budget_exhausted"}'})
        self.assertEqual(committed[-1]["data"], {"outcome": "completed", "requests": 2,
                                                 "dispatches": 1})
        self.assertEqual(self.executions(PACKAGE_A), 1, "the module really ran")

    def test_v03_oversized_and_nonconforming_results(self):
        """AC-03: the real output over the cap or without `text` never reaches the model."""
        proc, committed = self.run_tool_turn("o", {"MUSK_TEST_APE_RESULT": "oversized"})
        self.assertEqual(committed[6]["data"]["content"], '{"code":"bad_tool_result"}')
        tool_messages = [m for m in self.server.state.requests[1]["body"]["messages"]
                         if m["role"] == "tool"]
        self.assertEqual(tool_messages, [{"role": "tool", "tool_call_id": "call-1",
                                          "content": '{"code":"bad_tool_result"}'}])
        self.assertEqual(self.executions(PACKAGE_A), 1)
        proc, committed = self.run_tool_turn("j", {"MUSK_TEST_APE_RESULT": "badjson"})
        self.assertEqual(committed[6]["data"]["content"], '{"code":"bad_tool_result"}')
        self.assertEqual(self.executions(PACKAGE_A), 2)

    def test_v03_repeated_call_ids_execute_again(self):
        """AC-03: two turns with the same call id are two real executions."""
        proc = self.cli("t", "a", session="s1", new_session=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        proc = self.cli("t2", "a", session="s1")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        results = [e for e in self.committed(self.events(proc))
                   if e["event"] == "tool/result"]
        self.assertEqual(results[0]["data"]["call_id"], "call-1")
        self.assertEqual(results[0]["data"]["content"], '{"text":"M1-A"}')
        self.assertEqual(self.executions(PACKAGE_A), 2, "no cached or substituted result")

    def test_v03_generation_changed_between_snapshot_and_dispatch(self):
        """AC-03: revoke+authorize bumps the generation; the frozen snapshot refuses."""
        handshake = self.tmp / "handshake-g.json"
        proc, note = self.parked("g", "before-ape-dispatch", "a")
        try:
            snapshot = note["snapshot"]
            self.assertEqual(self.sidecar_request("g", f"revoke|{PACKAGE_A}"), "ok")
            self.assertEqual(self.sidecar_request("g", f"authorize|{PACKAGE_A}"), "ok")
        finally:
            self.release(handshake)
        try:
            out, err = proc.communicate(timeout=8)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(timeout=5)
        self.assertEqual(proc.returncode, 0, err)
        committed = [json.loads(line) for line in out.splitlines()
                     if json.loads(line).get("seq")]
        self.assertEqual(committed[6]["data"]["content"], '{"code":"tool_generation_changed"}')
        self.assertEqual(self.executions(PACKAGE_A), 0)
        _ = snapshot


# ---- V-04 ------------------------------------------------------------------

class Resume(ApeCase):
    def journal(self, session_id: str) -> pathlib.Path:
        return self.home / "sessions" / session_id / "journal.jsonl"

    def test_v04_next_process_resumes_and_completed_tools_stand(self):
        """AC-03/04: two model requests, exit, resume; settled tools never re-run."""
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]},
                          {"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        p1 = self.cli("p1", "a", session="s1", new_session=True)
        self.assertEqual(p1.returncode, 0, p1.stderr)
        self.assertEqual(self.executions(PACKAGE_A), 1)

        p2 = self.cli("p2", "a", session="s1")
        self.assertEqual(p2.returncode, 0, p2.stderr)
        events2 = self.committed(self.events(p2))
        self.assertEqual(events2[0]["event"], "turn/start")
        self.assertEqual(events2[0]["turn"], 2)
        results = [e for e in events2 if e["event"] == "tool/result"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["data"]["content"], '{"text":"M1-A"}')
        # The resumed request carries turn 1's settled history, not a re-run.
        request = self.server.state.requests[3]["body"]
        self.assertEqual([m["role"] for m in request["messages"]][:3],
                         ["user", "assistant", "tool"])
        self.assertEqual(request["messages"][2]["content"], '{"text":"M1-A"}')
        self.assertEqual(self.executions(PACKAGE_A), 2, "one execution per real dispatch")

    def test_v04_kill_after_commit_closes_the_call_without_rerunning(self):
        """AC-03/04: a killed dispatch closes the committed call, never re-runs it."""
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP1, 0)]},
                          {"stream": [(STEP2, 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        proc, note = self.parked("k", "after-ape-commit", "a", session="s1", new_session=True)
        try:
            self.assertEqual(note["point"], "after-ape-commit")
        finally:
            self.kill(proc)
        self.assertEqual(self.executions(PACKAGE_A), 0, "killed before the sidecar ran")

        p2 = self.cli("p2", "a", session="s1")
        self.assertEqual(p2.returncode, 0, p2.stderr)
        events = self.committed(self.events(p2))
        self.assertEqual(events[0]["event"], "tool/result")
        self.assertEqual(events[0]["data"],
                         {"call_id": "call-1", "name": "probe",
                          "content": '{"code":"tool_outcome_unknown"}'})
        self.assertEqual(events[1]["data"], {"outcome": "failed", "code": "interrupted"})
        self.assertEqual(events[3]["turn"], 2)
        self.assertEqual(self.executions(PACKAGE_A), 1,
                         "only the new turn's call executes; the old one stands closed")

    def test_v04_kill_at_snapshot_closes_the_turn_without_a_call(self):
        """AC-04: killed at the snapshot, the turn closes interrupted with no dispatch."""
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_ape_profile("a", PACKAGE_A, POINT_A,
                               {"package_file": self.packages / "packages" / f"{PACKAGE_A}.apepkg"})
        proc, note = self.parked("s", "before-ape-dispatch", "a", session="s1", new_session=True)
        try:
            self.assertEqual(note["point"], "before-ape-dispatch")
        finally:
            self.kill(proc)
        p2 = self.cli("p2", "a", session="s1")
        self.assertEqual(p2.returncode, 0, p2.stderr)
        events = self.committed(self.events(p2))
        self.assertEqual([e["event"] for e in events][:3],
                         ["step/end", "turn/end", "turn/start"])
        self.assertEqual(events[0]["data"], {"outcome": "failed", "code": "interrupted"})
        self.assertEqual(events[1]["data"],
                         {"outcome": "failed", "code": "interrupted",
                          "requests": 0, "dispatches": 0})
        # Turn 1 closed without any tool event; turn 2 is a fresh, real turn.
        self.assertEqual([e for e in events if e["event"] == "tool/call"
                          and e["turn"] == 1], [])
        self.assertEqual([e for e in events if e["event"] == "tool/result"
                          and e["turn"] == 2][0]["data"]["content"], '{"text":"M1-A"}')
        self.assertEqual(self.executions(PACKAGE_A), 1, "turn 2's own call ran once")


# ---- V-05 (daily part: fixture well-formed, measurement entry runs) --------

class MeasurementEntry(ApeCase):
    def test_v05_fixture_and_measurement_entry_selfcheck(self):
        """AC-04: the measurement fixture is well-formed and the entry self-checks."""
        started = time.perf_counter()
        proc = subprocess.run([sys.executable, "-I", str(REPO_ROOT / "tests" / "measure_111_closure.py"),
                               "--selfcheck"], capture_output=True, text=True,
                              encoding="utf-8", errors="replace", timeout=8)
        elapsed = time.perf_counter() - started
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        note = json.loads(proc.stdout.strip().splitlines()[-1])
        self.assertEqual(note["turns"], 150)
        self.assertEqual(note["events"], 1050)
        self.assertTrue(note["crc_ok"])
        self.assertLess(elapsed, 10.0)


def report_timings() -> None:
    rows = sorted(base.TimedCase.timings.items(), key=lambda kv: -kv[1])
    print()
    print("case                                    seconds  gate")
    for name, seconds in rows:
        print(f"{name:<40}{seconds:>7.3f}  {'OK' if seconds <= LIMIT_SECONDS else 'OVER 10s'}")


if __name__ == "__main__":
    program = unittest.main(verbosity=2, exit=False)
    report_timings()
    sys.exit(0 if program.result.wasSuccessful() else 1)
