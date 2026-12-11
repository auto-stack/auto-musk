"""PLAN-110 acceptance suite for the `musk-next` disk session store.

Consumes the artifacts bound by ``harness/prepare.py`` only: no case builds,
generates or links anything. Missing or stale preparation is a failure that
names the preparation command. Every case must finish within 10 seconds
including setup, child work, kills and cleanup.

The model side reuses the PLAN-109 loopback HTTP fixture; requests the
server received are compared with what a resumed process rebuilt from the
journal. The journal itself is verified in this file with an independent
CRC-32C implementation.

Run:  python tests/test_110_session_store.py -v
"""

from __future__ import annotations

import json
import os
import pathlib
import subprocess
import sys
import time
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import test_109_agent_loop as base  # noqa: E402  (reuses fixture, binary gate, timing)

LIMIT_SECONDS = base.LIMIT_SECONDS
FIXTURES = base.FIXTURES
STEP1 = base.STEP1
STEP2 = base.STEP2


# ---- journal format helpers (independent CRC-32C, Castagnoli) -------------

def crc32c(data: bytes) -> int:
    crc = 0xFFFFFFFF
    for byte in data:
        crc ^= byte
        for _ in range(8):
            crc = (crc >> 1) ^ (0x82F63B78 if crc & 1 else 0)
    return crc ^ 0xFFFFFFFF


def frame_of(body: str) -> bytes:
    """The physical frame of one committed event, as the service writes it."""
    return ('{"body":' + body + ',"crc32c":"%08x"}\n' % crc32c(body.encode("utf-8"))).encode("utf-8")


def split_frames(data: bytes) -> tuple[list[bytes], bytes]:
    """Complete frame lines and the trailing bytes without a line end."""
    lines = []
    at = 0
    while True:
        nl = data.find(b"\n", at)
        if nl < 0:
            return lines, data[at:]
        lines.append(data[at:nl])
        at = nl + 1


def frame_parts(line: bytes) -> tuple[str, str]:
    """(body, stored crc hex) of one frame line."""
    marker = line.rfind(b',"crc32c":"')
    assert line.startswith(b'{"body":') and marker > 0, line[:80]
    stored = line[marker + 11:marker + 19].decode("ascii")
    return line[8:marker].decode("utf-8"), stored


def parse_frames(data: bytes) -> list[dict]:
    out = []
    for line, _tail in [split_frames(data)]:
        for one in line:
            body, stored = frame_parts(one)
            out.append({"body": body, "crc_ok": stored == "%08x" % crc32c(body.encode("utf-8"))})
    return out


def journal_events(path: pathlib.Path) -> list[dict]:
    return [json.loads(f["body"]) for f in parse_frames(path.read_bytes())]


def assert_valid_journal(test: unittest.TestCase, path: pathlib.Path) -> list[dict]:
    """CRC-checks every frame (header included) and returns the events."""
    data = path.read_bytes()
    lines, tail = split_frames(data)
    test.assertEqual(tail, b"", "journal ends with an incomplete frame")
    frames = parse_frames(data)
    for f in frames:
        test.assertTrue(f["crc_ok"], f["body"][:80])
    return [json.loads(f["body"]) for f in frames[1:]]


def body_of(line: bytes) -> str:
    return frame_parts(line)[0]


def with_body(line: bytes, mutate) -> bytes:
    return frame_of(mutate(body_of(line)))


class SessionCase(base.LoopCase):
    """PLAN-110 cases: each child gets its own run directory."""

    # -- child processes ----------------------------------------------------
    def run_dir_of(self, tag: str) -> pathlib.Path:
        d = self.tmp / f"run-{tag}"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def cli(self, tag: str, *args: str, cwd: pathlib.Path | None = None,
            extra_env: dict[str, str] | None = None, timeout: float = 8.0) -> subprocess.CompletedProcess:
        env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
        env["MUSK_FIXTURE_LOG"] = str(self.log)
        env["MUSK_NEXT_RUN_DIR"] = str(self.run_dir_of(tag))
        if extra_env:
            env.update(extra_env)
        cmd = [str(self.exe), "--home", str(self.home), *args]
        return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                              env=env, cwd=str(cwd) if cwd else None, timeout=timeout)

    def spawn(self, tag: str, *args: str, extra_env: dict[str, str] | None = None) -> subprocess.Popen:
        env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
        env["MUSK_FIXTURE_LOG"] = str(self.log)
        env["MUSK_NEXT_RUN_DIR"] = str(self.run_dir_of(tag))
        if extra_env:
            env.update(extra_env)
        cmd = [str(self.exe), "--home", str(self.home), *args]
        return subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                                encoding="utf-8", errors="replace", env=env)

    def kill(self, proc: subprocess.Popen) -> None:
        self.assertIsNone(proc.poll(), "the parked child exited before the kill")
        proc.kill()
        proc.wait(timeout=5)
        for pipe in (proc.stdout, proc.stderr):
            if pipe is not None:
                pipe.close()

    def wait_handshake(self, path: pathlib.Path, proc: subprocess.Popen, timeout: float) -> dict:
        deadline = time.perf_counter() + timeout
        while time.perf_counter() < deadline:
            if path.exists():
                return json.loads(path.read_text(encoding="utf-8"))
            if proc.poll() is not None:
                out = proc.stdout.read() if proc.stdout else ""
                err = proc.stderr.read() if proc.stderr else ""
                self.fail(f"child exited early (rc={proc.returncode}): {err}{out}")
            time.sleep(0.02)
        self.fail(f"handshake never appeared at {path}")

    def parked(self, tag: str, stop_point: str, *run_args: str) -> tuple[subprocess.Popen, dict]:
        handshake = self.tmp / f"handshake-{tag}.json"
        if handshake.exists():
            handshake.unlink()
        proc = self.spawn(tag, *run_args,
                          extra_env={"MUSK_TEST_STOP": stop_point, "MUSK_TEST_HANDSHAKE": str(handshake)})
        try:
            return proc, self.wait_handshake(handshake, proc, 5.0)
        except BaseException:
            # A child that missed its handshake must never survive the case:
            # it parks forever and would leak into every coexistence check.
            if proc.poll() is None:
                proc.kill()
            proc.wait(timeout=5)
            for pipe in (proc.stdout, proc.stderr):
                if pipe is not None:
                    pipe.close()
            raise

    # -- journal helpers ----------------------------------------------------
    def journal(self, session_id: str) -> pathlib.Path:
        return self.home / "sessions" / session_id / "journal.jsonl"

    def effect_count(self, session_id: str, turn: int, step: int, call_id: str) -> int:
        path = self.home / "sessions" / session_id / "effects" / f"{turn}.{step}.{call_id}"
        return int(path.read_text(encoding="utf-8").strip()) if path.exists() else 0

    def last_read(self, tag: str) -> int:
        return int((self.run_dir_of(tag) / "session" / "last_read").read_text(encoding="utf-8").strip())

    def build_session(self, tag: str, session_id: str) -> subprocess.CompletedProcess:
        """A completed tool turn of the scripted fixture, as the v1 sample."""
        self.write_profile("script", "script", {"script_dir": str(FIXTURES)})
        return self.cli(tag, "--profile", "script", "run", "--json",
                        "--session", session_id, "--new-session", "问候")

    def tool_results(self, session_id: str, call_id: str = "call-1") -> list[dict]:
        return [e for e in journal_events(self.journal(session_id))
                if e["event"] == "tool/result" and e["data"].get("call_id") == call_id]

    def assert_exit_error(self, proc: subprocess.CompletedProcess, code: str, exit_code: int,
                          session_id: str | None = None) -> None:
        self.assertEqual(proc.returncode, exit_code, proc.stdout + proc.stderr)
        note = json.loads(proc.stderr)
        self.assertEqual(note["code"], code)
        if session_id is not None:
            self.assertEqual(note.get("id"), session_id)
        self.assertEqual(proc.stdout, "")


# ---- V-01 -----------------------------------------------------------------

class Resume(SessionCase):
    def test_v01_resume_rebuilds_request_and_sessions_are_independent(self):
        """AC-01: process B rebuilds the settled model input from process A's journal."""
        proc_a = self.build_session("a", "s1")
        self.assertEqual(proc_a.returncode, 0, proc_a.stderr)
        events_a = assert_valid_journal(self, self.journal("s1"))
        self.assertEqual([e["seq"] for e in events_a], list(range(1, 14)))
        self.assertEqual(events_a[0]["turn"], 1)

        self.start_server({"stream": [(STEP2, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})
        proc_b = self.cli("b", "--profile", "http", "run", "--json", "--session", "s1", "再次问候")
        self.assertEqual(proc_b.returncode, 0, proc_b.stderr)
        self.assertEqual(len(self.server.state.requests), 1)
        # The rebuilt request holds turn 1's settled messages — including its
        # final assistant — followed by the new user input.
        self.assertEqual(self.server.state.requests[0]["body"]["messages"],
                         base.EXPECTED_MESSAGES
                         + [{"role": "assistant", "content": "完成"}]
                         + [{"role": "user", "content": "再次问候"}])

        events_b = self.committed(self.events(proc_b))
        self.assertEqual([e["seq"] for e in events_b], list(range(14, 14 + len(events_b))))
        self.assertEqual(events_b[0]["event"], "turn/start")
        self.assertEqual(events_b[0]["turn"], 2)
        self.assertEqual(events_b[-1]["event"], "turn/end")
        self.assertEqual(events_b[-1]["data"]["outcome"], "completed")
        # The journal holds both turns in order.
        events = assert_valid_journal(self, self.journal("s1"))
        self.assertEqual([e["seq"] for e in events], list(range(1, 14 + len(events_b))))

        # Another session is independent: its own numbering, s1 untouched.
        sha_s1 = base.sha256_file(self.journal("s1"))
        proc_c = self.cli("c", "--profile", "script", "run", "--json",
                          "--session", "s2", "--new-session", "问候")
        self.assertEqual(proc_c.returncode, 0, proc_c.stderr)
        events_c = self.committed(self.events(proc_c))
        self.assertEqual(events_c[0]["seq"], 1)
        self.assertEqual(events_c[0]["turn"], 1)
        self.assertEqual(base.sha256_file(self.journal("s1")), sha_s1)
        listing = json.loads(self.cli("l", "list").stdout)
        self.assertEqual([entry["session_id"] for entry in listing], ["s1", "s2"])


# ---- V-02 -----------------------------------------------------------------

def make_variant(test: SessionCase, pristine: bytes, index: int, mutate):
    """Writes a mutated copy of the journal and returns its bytes."""
    lines, tail = split_frames(pristine)
    test.assertEqual(tail, b"")
    lines = list(lines)
    lines[index] = mutate(lines[index])
    data = b"".join(line + b"\n" for line in lines)
    test.journal("s1").write_bytes(data)
    return data


class Corruption(SessionCase):
    def setUp(self):
        super().setUp()
        proc = self.build_session("a", "s1")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.pristine = self.journal("s1").read_bytes()
        self.write_profile("script", "script", {"script_dir": str(FIXTURES)})

    def inspect_and_resume(self, tag: str, expected_code: str, data: bytes):
        for kind, args in (("inspect", ("inspect", "s1")), ("resume", ("--profile", "script", "run", "--json", "--session", "s1", "问候"))):
            self.journal("s1").write_bytes(data)
            before = base.sha256_file(self.journal("s1"))
            proc = self.cli(f"{tag}-{kind}", *args)
            self.assert_exit_error(proc, expected_code, 1)
            self.assertEqual(base.sha256_file(self.journal("s1")), before, f"{kind} touched the journal")

    def test_v02_future_header_format(self):
        """AC-02: a header format from the future is a version rejection."""
        data = make_variant(self, self.pristine, 0,
                            lambda line: with_body(line, lambda b: b.replace('"format":1', '"format":2', 1)))
        self.inspect_and_resume("fmt", "session_bad_version", data)

    def test_v02_future_envelope_version(self):
        """AC-02: an envelope `v` from the future is a version rejection."""
        data = make_variant(self, self.pristine, 3,
                            lambda line: with_body(line, lambda b: b.replace('{"v":1,"seq"', '{"v":2,"seq"', 1)))
        self.inspect_and_resume("env", "session_bad_version", data)

    def test_v02_bad_complete_lines(self):
        """AC-02: a complete line with a wrong checksum and a parseable but wrong line."""
        def flip_crc(line: bytes) -> bytes:
            marker = line.rfind(b',"crc32c":"')
            stored = line[marker + 11:marker + 19]
            flipped = stored[:-1] + (b"0" if stored[-1:] != b"0" else b"1")
            return line[:marker + 11] + flipped + line[marker + 19:]

        wrong_crc = make_variant(self, self.pristine, 4, flip_crc)
        self.inspect_and_resume("crc", "session_bad_frame", wrong_crc)
        wrong_json = make_variant(self, self.pristine, 4, lambda line: frame_of('{"x":1}'))
        self.inspect_and_resume("json", "session_bad_frame", wrong_json)

    def test_v02_sequence_gap(self):
        """AC-02: a removed line breaks the sequence and is rejected unchanged."""
        lines, _tail = split_frames(self.pristine)
        data = b"".join(line + b"\n" for line in lines[:5] + lines[6:])
        self.inspect_and_resume("gap", "session_bad_seq", data)

    def test_v02_tail_without_line_end(self):
        """AC-02: inspect keeps the valid prefix and the bytes; the writer truncates."""
        data = self.pristine[:-1]
        self.journal("s1").write_bytes(data)
        before = base.sha256_file(self.journal("s1"))
        proc = self.cli("tail-inspect", "inspect", "s1")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        shown = [json.loads(line) for line in proc.stdout.splitlines()]
        self.assertEqual([e["seq"] for e in shown], list(range(1, 13)))
        self.assertEqual(base.sha256_file(self.journal("s1")), before, "inspect touched the journal")

        proc = self.cli("tail-resume", "--profile", "script", "run", "--json", "--session", "s1", "问候")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        events = self.committed(self.events(proc))
        # The open turn of the truncated journal is closed as interrupted, then
        # the new turn starts at the next sequence and number.
        self.assertEqual(events[0]["seq"], 13)
        self.assertEqual(events[0]["event"], "turn/end")
        self.assertEqual(events[0]["data"], {"outcome": "failed", "code": "interrupted",
                                             "requests": 2, "dispatches": 1})
        self.assertEqual(events[1]["seq"], 14)
        self.assertEqual(events[1]["event"], "turn/start")
        self.assertEqual(events[1]["turn"], 2)
        self.assertEqual(events[-1]["data"]["outcome"], "completed")
        assert_valid_journal(self, self.journal("s1"))


# ---- V-03 -----------------------------------------------------------------

class Lease(SessionCase):
    def setUp(self):
        super().setUp()
        self.other_ws = self.tmp / "other-ws"
        self.other_ws.mkdir()
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})

    def test_v03_busy_readers_list_and_workspace(self):
        """AC-03: one writer; busy readers; list reads headers; foreign workspace refused."""
        proc_a, note = self.parked("a", "after-effect", "--profile", "http", "run", "--json",
                                   "--session", "s1", "--new-session", "问候")
        try:
            self.assertEqual(note["point"], "after-effect")
            self.assertEqual(note["count"], 1)
            self.assertEqual(note["last_seq"], 6)
            requests_before = len(self.server.state.requests)
            self.assert_exit_error(self.cli("b-run", "--profile", "http", "run", "--json",
                                            "--session", "s1", "问候"), "session_busy", 1, "s1")
            self.assert_exit_error(self.cli("b-inspect", "inspect", "s1"), "session_busy", 1, "s1")
            # Only the parked writer's own request; the busy readers made none.
            self.assertEqual(len(self.server.state.requests), requests_before)
            listing = json.loads(self.cli("l", "list").stdout)
            self.assertEqual([entry["session_id"] for entry in listing], ["s1"])
        finally:
            self.kill(proc_a)
        # The lease checks come before the content checks, so the workspace
        # rejection is observable only once the writer is gone.
        self.assert_exit_error(self.cli("w", "--profile", "http", "run", "--json",
                                        "--session", "s1", "问候", cwd=self.other_ws),
                               "session_workspace_mismatch", 1, "s1")
        proc = self.cli("i2", "inspect", "s1")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(len(proc.stdout.splitlines()), 6)

    def test_v03_new_writer_after_kill(self):
        """AC-03: a killed holder releases the lease and the journal continues."""
        proc_a, _note = self.parked("a", "after-effect", "--profile", "http", "run", "--json",
                                    "--session", "s1", "--new-session", "问候")
        self.kill(proc_a)
        proc = self.cli("d", "--profile", "http", "run", "--json", "--session", "s1", "问候")
        self.assertEqual(proc.returncode, 0, proc.stderr + proc.stdout)
        events = self.committed(self.events(proc))
        self.assertEqual(events[0]["event"], "tool/result")
        self.assertEqual(events[0]["data"]["content"], "{\"code\":\"tool_outcome_unknown\"}")
        self.assertEqual(events[1]["data"], {"outcome": "failed", "code": "interrupted"})
        self.assertEqual(events[2]["data"], {"outcome": "failed", "code": "interrupted",
                                             "requests": 1, "dispatches": 1})
        self.assertEqual(events[3]["turn"], 2)
        assert_valid_journal(self, self.journal("s1"))
        self.assertEqual(self.effect_count("s1", 1, 1, "call-1"), 1)


class SyncFailure(SessionCase):
    def test_v03_sync_failure_stops_requests_and_dispatches(self):
        """AC-03: a failed append exits 1 without a further request or dispatch."""
        self.write_profile("script", "script", {"script_dir": str(FIXTURES)})
        proc = self.cli("f4", "--profile", "script", "run", "--json",
                        "--session", "s1", "--new-session", "问候",
                        extra_env={"MUSK_TEST_FAIL_SYNC": "4"})
        self.assertEqual(proc.returncode, 1, proc.stdout + proc.stderr)
        self.assertEqual(json.loads(proc.stderr)["code"], "session_sync_failed")
        self.assertEqual(json.loads(proc.stderr)["id"], "s1")
        events = self.committed(self.events(proc))
        self.assertEqual([e["event"] for e in events],
                         ["turn/start", "user/message", "step/start"])

        proc = self.cli("f6", "--profile", "script", "run", "--json",
                        "--session", "s2", "--new-session", "问候",
                        extra_env={"MUSK_TEST_FAIL_SYNC": "6"})
        self.assertEqual(proc.returncode, 1, proc.stdout + proc.stderr)
        self.assertEqual(json.loads(proc.stderr)["code"], "session_sync_failed")
        events = self.committed(self.events(proc))
        self.assertEqual([e["event"] for e in events],
                         ["turn/start", "user/message", "step/start", "request/prepared", "assistant/message"])
        # The unconfirmed line may be on disk; the effect never ran.
        self.assertEqual(self.effect_count("s2", 1, 1, "call-1"), 0)


# ---- V-04 -----------------------------------------------------------------

class StopPoints(SessionCase):
    def setUp(self):
        super().setUp()
        # A parks inside its tool step; B and C only need a final answer.
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})

    def run_point(self, tag: str, point: str, count: int, last_seq: int, tool_content: str):
        proc_a, note = self.parked(tag, point, "--profile", "http", "run", "--json",
                                   "--session", "s1", "--new-session", "问候")
        try:
            self.assertEqual(note["point"], point)
            self.assertEqual(note["count"], count)
            self.assertEqual(note["last_seq"], last_seq)
            events = assert_valid_journal(self, self.journal("s1"))
            self.assertEqual(len(events), last_seq)
        finally:
            self.kill(proc_a)

        before = self.effect_count("s1", 1, 1, "call-1")
        proc_b = self.cli(f"{tag}-b", "--profile", "http", "run", "--json", "--session", "s1", "继续")
        self.assertEqual(proc_b.returncode, 0, proc_b.stderr)
        self.assertEqual(self.effect_count("s1", 1, 1, "call-1"), before)

        recovered = self.committed(self.events(proc_b))[:2 if point == "after-result-sync" else 3]
        self.assertEqual(recovered[0]["seq"], last_seq + 1)
        if point == "after-result-sync":
            self.assertEqual([e["event"] for e in recovered], ["step/end", "turn/end"])
        else:
            self.assertEqual([e["event"] for e in recovered], ["tool/result", "step/end", "turn/end"])
            self.assertEqual(recovered[0]["data"],
                             {"call_id": "call-1", "name": "probe", "content": tool_content})
        self.assertEqual(recovered[-1]["data"], {"outcome": "failed", "code": "interrupted",
                                                 "requests": 1, "dispatches": 1})

        request = self.server.state.requests[1]["body"]
        expected_tool = {"role": "tool", "tool_call_id": "call-1", "content": tool_content}
        self.assertEqual(request["messages"],
                         [base.EXPECTED_MESSAGES[0], base.EXPECTED_MESSAGES[1], expected_tool,
                          {"role": "user", "content": "继续"}])

        proc_c = self.cli(f"{tag}-c", "--profile", "http", "run", "--json", "--session", "s1", "再看")
        self.assertEqual(proc_c.returncode, 0, proc_c.stderr + proc_c.stdout)
        events = assert_valid_journal(self, self.journal("s1"))
        results = [e for e in events if e["event"] == "tool/result" and e["data"]["call_id"] == "call-1"]
        self.assertEqual(len(results), 1, "recovery must not duplicate the result")
        self.assertEqual(len([e for e in events if e["event"] == "step/end"
                              and e["data"].get("code") == "interrupted"]), 1)
        self.assertEqual(self.effect_count("s1", 1, 1, "call-1"), before)

    def test_v04_stop_before_dispatch(self):
        """AC-04: killed before the effect: outcome unknown, count stays 0."""
        self.run_point("bd", "before-dispatch", 0, 6, "{\"code\":\"tool_outcome_unknown\"}")

    def test_v04_stop_after_effect(self):
        """AC-04: killed after the synced effect: outcome unknown, count stays 1."""
        self.run_point("ae", "after-effect", 1, 6, "{\"code\":\"tool_outcome_unknown\"}")

    def test_v04_stop_after_result_sync(self):
        """AC-04: killed after the synced result: the committed result stands."""
        self.run_point("rs", "after-result-sync", 1, 7, "{\"text\":\"M1-A\"}")


# ---- V-05 -----------------------------------------------------------------

class ReadOnly(SessionCase):
    def test_v05_list_reads_only_the_first_frame(self):
        """AC-02: list reads headers; inspect reads everything and reports damage."""
        proc = self.build_session("a", "s1")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        # A fixed long session: the completed turn plus synthetic events.
        path = self.journal("s1")
        pristine = path.read_bytes()
        extra = b"".join(frame_of(json.dumps({"v": 1, "seq": n, "event": "note", "turn": 1,
                                              "step": None, "data": {}}))
                         for n in range(14, 214))
        path.write_bytes(pristine + extra)
        size = len(pristine) + len(extra)

        listing = json.loads(self.cli("l", "list").stdout)
        self.assertEqual([entry["session_id"] for entry in listing], ["s1"])
        self.assertTrue(listing[0]["workspace_id"])
        # The read accounting of `list` is the header line only; `inspect`
        # read the whole journal.
        self.assertEqual(self.last_read("l"), len(split_frames(pristine)[0][0]) + 1)

        proc = self.cli("i", "inspect", "s1")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        shown = [json.loads(line) for line in proc.stdout.splitlines()]
        self.assertEqual([e["seq"] for e in shown], list(range(1, 214)))
        self.assertEqual(self.last_read("i"), size)

        # A session whose later line is corrupt is still listed, but a full
        # read must report the damage. The header is copied from s1's journal
        # with its own id, so no second CLI run is needed.
        header = body_of(split_frames(pristine)[0][0]).replace('"session_id":"s1"', '"session_id":"s2"')
        lines = [frame_of(header)] + [frame_of(json.dumps({"v": 1, "seq": n, "event": "note", "turn": 1,
                                                           "step": None, "data": {}}))
                                      for n in range(1, 6)]
        marker = lines[3].rfind(b',"crc32c":"')
        lines[3] = lines[3][:marker + 11] + b"00000000" + lines[3][marker + 19:]
        (self.home / "sessions" / "s2").mkdir(parents=True, exist_ok=True)
        (self.home / "sessions" / "s2" / "journal.jsonl").write_bytes(b"".join(lines))
        listing = json.loads(self.cli("l2", "list").stdout)
        self.assertEqual([entry["session_id"] for entry in listing], ["s1", "s2"])
        self.assert_exit_error(self.cli("i2", "inspect", "s2"), "session_bad_frame", 1, "s2")


# ---- CLI surface ----------------------------------------------------------

class Surface(SessionCase):
    def test_v00_usage_and_id_rules(self):
        """bad_args for malformed ids and missing arguments; storage rejections exit 1."""
        self.write_profile("script", "script", {"script_dir": str(FIXTURES)})
        cases = [
            (("--profile", "script", "run", "--json", "--session", "bad/id", "x"), "--session"),
            (("--profile", "script", "run", "--json", "--session", "", "x"), "--session"),
            (("--profile", "script", "run", "--json", "--session", "x" * 65, "x"), "--session"),
            (("--profile", "script", "run", "--json", "--new-session", "x"), "--new-session"),
            (("--profile", "script", "run", "--json", "--session", "s1"), "prompt"),
        ]
        for args, field in cases:
            with self.subTest(args=args):
                proc = self.cli("u", *args)
                self.assertEqual(proc.returncode, 2, proc.stdout + proc.stderr)
                self.assertEqual(json.loads(proc.stderr), {"code": "bad_args", "field": field})
                self.assertEqual(proc.stdout, "")
        proc = self.cli("u2", "inspect", "bad!")
        self.assertEqual(json.loads(proc.stderr), {"code": "bad_args", "field": "session"})

        self.assert_exit_error(self.cli("nf", "--profile", "script", "run", "--json",
                                        "--session", "ghost", "x"), "session_not_found", 1, "ghost")
        self.assert_exit_error(self.cli("nfi", "inspect", "ghost"), "session_not_found", 1, "ghost")
        self.assertEqual(json.loads(self.cli("le", "list").stdout), [])

        proc = self.build_session("a", "s1")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assert_exit_error(self.cli("ex", "--profile", "script", "run", "--json",
                                        "--session", "s1", "--new-session", "x"),
                               "session_exists", 1, "s1")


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
