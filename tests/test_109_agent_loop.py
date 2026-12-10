"""PLAN-109 acceptance suite for the `musk-next` agent loop.

Consumes the artifacts bound by ``harness/prepare.py`` only: no case builds,
generates or links anything. Missing or stale preparation is a failure that
names the preparation command. Every case must finish within 10 seconds.

The model side is a loopback fixture served by a real HTTP server in this
process; the product reaches it through its own HTTP transport. Requests the
server received are compared with what the CLI committed.

Run:  python tests/test_109_agent_loop.py -v
"""

from __future__ import annotations

import hashlib
import http.server
import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
HARNESS = REPO_ROOT / "harness"
PROVENANCE = HARNESS / "build" / "provenance.json"
EXE = HARNESS / "build" / "musk-next.exe"
FIXTURES = HARNESS / "fixtures" / "plan109"
LIMIT_SECONDS = 10.0
PREPARE_COMMAND = "python harness/prepare.py"

STEP1 = (FIXTURES / "step-1.sse").read_bytes()
STEP2 = (FIXTURES / "step-2.sse").read_bytes()

CALL_FRAME = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
              '"function":{"name":"probe","arguments":"{\\"text\\":\\"你"}}]},"finish_reason":null}]}')
CALL_TAIL = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"好\\"}"}}]},'
             '"finish_reason":"tool_calls"}]}')
FINAL_FRAME = '{"choices":[{"index":0,"delta":{"content":"完成"},"finish_reason":"stop"}]}'

EXPECTED_MESSAGES = [
    {"role": "user", "content": "问候"},
    {"role": "assistant", "content": None,
     "tool_calls": [{"id": "call-1", "type": "function",
                     "function": {"name": "probe", "arguments": "{\"text\":\"你好\"}"}}]},
    {"role": "tool", "tool_call_id": "call-1", "content": "{\"text\":\"M1-A\"}"},
]

COMMITTED_ORDER = [
    "turn/start", "user/message", "step/start", "request/prepared", "assistant/message",
    "tool/call", "tool/result", "step/end",
    "step/start", "request/prepared", "assistant/message", "step/end", "turn/end",
]


def sha256_file(path: pathlib.Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sse(*data: bytes) -> bytes:
    """One event per item; `None` is a comment line, anything else a data line."""
    return b"".join(b": keep-alive\n\n" if d is None else b"data: " + d + b"\n\n" for d in data)


def frame(delta: str, finish="null") -> bytes:
    return ('{"choices":[{"index":0,"delta":' + delta + ',"finish_reason":' + finish + '}]}').encode()


class ServerState:
    def __init__(self) -> None:
        self.scripts: list[dict] = []
        self.requests: list[dict] = []
        self.lock = threading.Lock()
        self.first_delta_sent = threading.Event()
        self.peer_released_at: float | None = None
        self.late_frame_error: str | None = None
        self.late_frame_delivered = False


def _hold_until_released(handler, state: ServerState) -> None:
    """V-04 control point: the stream stays open until the client goes away."""
    state.first_delta_sent.set()
    deadline = time.perf_counter() + 3.0
    while time.perf_counter() < deadline:
        try:
            if handler.connection.recv(1, socket.MSG_PEEK) == b"":
                state.peer_released_at = time.perf_counter()
                break
            time.sleep(0.01)
        except OSError:
            state.peer_released_at = time.perf_counter()
            break
    try:
        handler.wfile.write(sse(frame('{"content":"late"}', '"stop"'), b"[DONE]"))
        handler.wfile.flush()
        state.late_frame_delivered = True
    except OSError as exc:
        state.late_frame_error = type(exc).__name__


class FixtureHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, fmt, *args):  # silence the default stderr logging
        pass

    def do_POST(self):
        state: ServerState = self.server.state
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        with state.lock:
            index = len(state.requests)
            state.requests.append({
                "path": self.path,
                "body": json.loads(raw.decode("utf-8")),
                "content_type": self.headers.get("Content-Type"),
                "accept": self.headers.get("Accept"),
            })
            script = state.scripts[index] if index < len(state.scripts) else {"status": 500}
        status = script.get("status", 200)
        if status != 200:
            payload = script.get("payload", b'{"error":"fixture"}')
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        chunked = bool(script.get("chunked"))
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        if chunked:
            self.send_header("Transfer-Encoding", "chunked")
        else:
            self.send_header("Connection", "close")
        self.end_headers()

        def emit(piece: bytes) -> None:
            if chunked:
                self.wfile.write(b"%x\r\n" % len(piece) + piece + b"\r\n")
            else:
                self.wfile.write(piece)
            self.wfile.flush()

        try:
            for step in script.get("stream", []):
                if callable(step):
                    step(self, state)
                    continue
                piece, delay = step
                if delay:
                    time.sleep(delay)
                emit(piece)
            if chunked:
                self.wfile.write(b"0\r\n\r\n")
                self.wfile.flush()
        except OSError:
            pass


class FixtureServer:
    def __init__(self) -> None:
        self.state = ServerState()
        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler)
        self.httpd.daemon_threads = True
        self.httpd.state = self.state
        self.thread = threading.Thread(target=self.httpd.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        self.thread.start()

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.httpd.server_address[1]}/v1/chat/completions"

    def close(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()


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


class LoopCase(TimedCase):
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
        if stale:
            cls.preparation_error = f"stale preparation ({', '.join(stale)}); rerun: {PREPARE_COMMAND}"

    def setUp(self):
        if self.preparation_error:
            self.fail(f"preparation failure: {self.preparation_error}")
        self.tmp = pathlib.Path(tempfile.mkdtemp(prefix="plan109-"))
        self.home = self.tmp / "home"
        (self.home / "profiles").mkdir(parents=True)
        self.log = self.tmp / "fixture.log"
        self.run_dir = self.tmp / "run"
        (self.run_dir / "ctl").mkdir(parents=True)
        self.server = None

    def tearDown(self):
        if self.server:
            self.server.close()
        shutil.rmtree(self.tmp, ignore_errors=True)

    # -- helpers -----------------------------------------------------------
    def start_server(self, *scripts: dict) -> FixtureServer:
        self.server = FixtureServer()
        self.server.state.scripts = list(scripts)
        return self.server

    def write_profile(self, name: str, provider: str, settings: dict[str, str], tools: bool = True) -> None:
        # Profile strings allow only `\"` and `\\` escapes; paths are escaped.
        parts = ", ".join(f'{k}: "{str(v).replace(chr(92), chr(92) * 2)}"' for k, v in settings.items())
        tool_service = '' if not tools else (
            '  { id: "tools", provider: "tools.probe", requires: ["session"] },\n')
        text = ('schema: "musk.profile/v1"\nservices: [\n'
                '  { id: "session", provider: "session.memory" },\n' + tool_service +
                '  { id: "model", provider: "model.' + provider + '", requires: ["session"], settings: { ' + parts + ' } }\n'
                ']\n')
        (self.home / "profiles" / f"{name}.at").write_text(text, encoding="utf-8", newline="\n")

    def run_next(self, profile: str, prompt: str | None = "问候", *extra: str,
                 ) -> subprocess.CompletedProcess:
        """`prompt=None` omits the positional argument."""
        env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
        env["MUSK_FIXTURE_LOG"] = str(self.log)
        env["MUSK_NEXT_RUN_DIR"] = str(self.run_dir)
        cmd = [str(self.exe), "--home", str(self.home), "--profile", profile, "run", "--json"]
        if prompt is not None:
            cmd.append(prompt)
        cmd.extend(extra)
        return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", env=env,
                              timeout=LIMIT_SECONDS)

    @staticmethod
    def events(proc: subprocess.CompletedProcess) -> list[dict]:
        out = []
        for line in proc.stdout.splitlines():
            try:
                out.append(json.loads(line))
            except ValueError:
                out.append({"event": "<not json>", "raw": line})
        return out

    @staticmethod
    def committed(events: list[dict]) -> list[dict]:
        return [e for e in events if e.get("seq") is not None]

    def assistant(self, proc: subprocess.CompletedProcess) -> dict:
        return [e for e in self.committed(self.events(proc))
                if e["event"] == "assistant/message"][-1]["data"]

    def log_lines(self) -> list[str]:
        return self.log.read_text(encoding="utf-8").split() if self.log.exists() else []


class HappyPath(LoopCase):
    def test_v01_same_contract_script_and_http(self):
        """AC-01: one binary, two providers, same terminal facts."""
        self.write_profile("script", "script", {"script_dir": str(FIXTURES)})
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})
        script = self.run_next("script")
        http = self.run_next("http")
        self.assertEqual((script.returncode, http.returncode), (0, 0), (script.stderr, http.stderr))

        def facts(proc):
            rows = []
            for e in self.committed(self.events(proc)):
                data = dict(e["data"])
                if e["event"] == "request/prepared":
                    data.pop("provider")
                rows.append((e["seq"], e["event"], e["turn"], e["step"],
                             json.dumps(data, sort_keys=True, ensure_ascii=False)))
            return rows

        self.assertEqual(facts(script), facts(http))
        self.assertEqual([e["event"] for e in self.committed(self.events(http))], COMMITTED_ORDER)
        final = [e for e in self.committed(self.events(http)) if e["event"] == "assistant/message"][-1]
        self.assertEqual(final["data"]["content"], "完成")
        end = self.events(http)[-1]["data"]
        self.assertEqual((end["requests"], end["dispatches"]), (2, 1))
        # Exactly the HTTP profile's two requests reached the server: the
        # scripted provider replays the fixture without any transport.
        self.assertEqual(len(self.server.state.requests), 2)
        self.assertEqual(self.log_lines()[-1], "host.closed")


class Protocol(LoopCase):
    def test_v02_lf_fixture_second_request_and_event_order(self):
        """AC-02: the real second HTTP request is rebuilt from settled history."""
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})
        proc = self.run_next("http")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        events = self.committed(self.events(proc))
        self.assertEqual([e["event"] for e in events], COMMITTED_ORDER)
        self.assertEqual([e["seq"] for e in events], list(range(1, 14)))
        self.assertEqual(events[6]["data"], {"call_id": "call-1", "name": "probe",
                                             "content": "{\"text\":\"M1-A\"}"})
        self.assertEqual(events[4]["data"]["content"], None)
        self.assertEqual(events[4]["data"]["tool_calls"][0]["function"]["arguments"], "{\"text\":\"你好\"}")
        self.assertEqual(len(self.server.state.requests), 2)
        first, second = (r["body"] for r in self.server.state.requests)
        self.assertEqual(first["model"], "fixture-model")
        self.assertEqual(first["messages"], [{"role": "user", "content": "问候"}])
        self.assertTrue(first["stream"])
        self.assertEqual(second["messages"], EXPECTED_MESSAGES)
        self.assertEqual(second["model"], "fixture-model")
        self.assertEqual(self.server.state.requests[1]["content_type"], "application/json")
        # The committed request is exactly the request the server received.
        prepared = [e for e in events if e["event"] == "request/prepared"]
        self.assertEqual(prepared[0]["data"]["history_seq"], 3)
        # step/start of the second step is the last committed fact before it
        self.assertEqual(prepared[1]["data"]["history_seq"], 9)
        self.assertEqual(json.loads(prepared[1]["data"]["request"]), second)
        self.assertEqual([r["path"] for r in self.server.state.requests], ["/v1/chat/completions"] * 2)
        # Deltas are realtime only: never numbered, never committed.
        deltas = [e for e in self.events(proc) if e["seq"] is None]
        self.assertEqual([e["event"] for e in deltas], ["assistant/delta"] * 3)
        self.assertEqual(deltas[0]["data"], {"call_id": "call-1", "arguments_delta": "{\"text\":\"你"})
        self.assertEqual(deltas[2]["data"], {"text": "完成"})
        self.assertEqual([d["step"] for d in deltas], [1, 1, 2])
        self.assertEqual(events[-1]["data"], {"outcome": "completed", "requests": 2, "dispatches": 1})

    def test_v02_crlf_byte_splits_comments_and_chunked(self):
        """AC-02: LF/CRLF, splits inside UTF-8, between CR and LF and in arguments."""
        line1 = b"data: " + CALL_FRAME.encode()
        cut = line1.index("你".encode())
        tail = b"data: " + CALL_TAIL.encode()
        pieces = [
            sse(None)[:4], sse(None)[4:],                           # a comment line, split
            line1[:cut + 2], line1[cut + 2:] + b"\r", b"\n\r\n",     # inside UTF-8, between CR and LF
            tail[:40], tail[40:] + b"\r\n\r\n",                     # inside the arguments fragment
            b"data: [DONE]\r\n\r\n",
        ]
        self.start_server({"chunked": True, "stream": [(p, 0.02) for p in pieces]},
                          {"stream": [(STEP2, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})
        proc = self.run_next("http")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        events = self.committed(self.events(proc))
        self.assertEqual([e["event"] for e in events], COMMITTED_ORDER)
        self.assertEqual(events[4]["data"]["tool_calls"][0]["function"]["arguments"], "{\"text\":\"你好\"}")
        self.assertEqual(self.server.state.requests[1]["body"]["messages"], EXPECTED_MESSAGES)

    def test_v02_large_blocks_cross_socket_reads(self):
        """AC-02: a block larger than one socket read arrives whole, chunked and identity."""
        text = "x" * 30000
        # The large block spans socket reads; the frames after it are further blocks.
        step1 = [(sse(frame(json.dumps({"content": text})), ), 0),
                 (sse(frame('{"content":"完成"}', '"stop"'), b"[DONE]"), 0.01)]
        for chunked in (True, False):
            with self.subTest(chunked=chunked):
                self.start_server({"chunked": chunked, "stream": step1})
                self.write_profile("http", "http", {"url": self.server.url})
                proc = self.run_next("http")
                self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
                events = self.committed(self.events(proc))
                self.assertEqual(events[-1]["data"], {"outcome": "completed", "requests": 1, "dispatches": 0})
                self.assertEqual(self.assistant(proc)["content"], text + "完成")

    def test_v02_multi_data_lines_are_joined(self):
        """AC-02: several data lines of one event form one JSON document."""
        text = FINAL_FRAME
        at = text.index('[{"index"')
        # JSON allows a newline between tokens, so the two halves stay one
        # valid document once the lines are joined with a newline.
        joined = ("data: " + text[:at] + "\ndata:" + text[at:] + "\n\ndata: [DONE]\n\n").encode()
        self.start_server({"stream": [(joined, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})
        proc = self.run_next("http")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(self.committed(self.events(proc))[4]["data"], {"content": "完成", "tool_calls": []})
        # With LF as the only line end a lone CR is data, not a terminator:
        # the frame and [DONE] become one invalid data line.
        cr_only = b"data: " + FINAL_FRAME.encode() + b"\r\rdata: [DONE]\n\n"
        self.server.state.requests.clear()
        self.server.state.scripts = [{"stream": [(cr_only, 0)]}]
        proc = self.run_next("http")
        self.assertEqual(proc.returncode, 1, proc.stdout)
        self.assertEqual(self.events(proc)[-1]["data"]["code"], "bad_stream_frame")


class Negative(LoopCase):
    def run_error(self, scripts, prompt: str = "问候", *extra, provider: str = "http", settings=None,
                  tools: bool = True):
        if provider == "http":
            self.start_server(*scripts)
            self.write_profile("http", "http", settings or {"url": self.server.url}, tools=tools)
        else:
            self.write_profile("script", "script", settings or {"script_dir": str(FIXTURES)}, tools=tools)
        return self.run_next(provider, prompt, *extra)

    def assert_failure(self, proc, code: str, requests: int, dispatches: int, exit_code: int = 1,
                       steps_opened: int = 1, assistant_committed: int = 0, calls_committed: int = 0):
        events = self.events(proc)
        committed = self.committed(events)
        self.assertEqual(proc.returncode, exit_code, proc.stdout + proc.stderr)
        self.assertEqual([e["seq"] for e in committed], list(range(1, len(committed) + 1)))
        self.assertEqual(committed[-1]["event"], "turn/end")
        self.assertEqual((committed[-1]["data"]["outcome"], committed[-1]["data"]["code"]), ("failed", code))
        self.assertEqual((committed[-1]["data"]["requests"], committed[-1]["data"]["dispatches"]),
                         (requests, dispatches))
        self.assertEqual(len([e for e in committed if e["event"] == "step/start"]), steps_opened)
        self.assertEqual(committed[-2]["data"], {"outcome": "failed", "code": code})
        # Only what the code allows became a committed fact.
        self.assertEqual([e["event"] for e in committed].count("assistant/message"), assistant_committed)
        self.assertEqual([e["event"] for e in committed].count("tool/call"), calls_committed)
        self.assertEqual(proc.stderr, "")
        return committed

    def test_v03_blank_input_opens_no_turn(self):
        """AC-03: blank input is `bad_input`, exit 2, zero requests."""
        self.start_server()
        self.write_profile("http", "http", {"url": self.server.url})
        for prompt in ("", "   ", "\t\n"):
            with self.subTest(prompt=prompt):
                proc = self.run_next("http", prompt)
                self.assertEqual(proc.returncode, 2)
                self.assertEqual(proc.stdout, "")
                self.assertEqual(json.loads(proc.stderr)["code"], "bad_input")
        self.assertEqual(self.server.state.requests, [])
        self.assertIn("host.ready", self.log_lines())
        self.assertEqual(self.log_lines()[-1], "host.closed")

    def test_v03_conflicting_fragment(self):
        """AC-03: a later fragment that changes the call identity."""
        conflict = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-9",'
                    '"function":{"arguments":"x"}}]},"finish_reason":null}]}')
        proc = self.run_error([{"stream": [(sse(CALL_FRAME.encode(), conflict.encode(), b"[DONE]"), 0)]}])
        self.assert_failure(proc, "bad_stream_frame", 1, 0)
        self.assertEqual(len(self.server.state.requests), 1)
        # A fragment reusing the same identity is the accepted control.
        same = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
                '"function":{"name":"probe","arguments":"好\\"}"}}]},"finish_reason":"tool_calls"}]}')
        proc = self.run_error([{"stream": [(sse(CALL_FRAME.encode(), same.encode(), b"[DONE]"), 0)]},
                               {"stream": [(STEP2, 0)]}])
        self.assertEqual(proc.returncode, 0, proc.stdout)

    def test_v03_duplicate_tool_call_id(self):
        """AC-03: the same id on two indexes."""
        second = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":1,"id":"call-1","type":"function",'
                  '"function":{"name":"probe","arguments":"{}"}}]},"finish_reason":null}]}')
        proc = self.run_error([{"stream": [(sse(CALL_FRAME.encode(), second.encode()), 0)]}])
        self.assert_failure(proc, "duplicate_tool_call_id", 1, 0)

    def test_v03_bad_tool_args(self):
        """AC-03: concatenated arguments are not a JSON object; nothing dispatched."""
        head = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
                '"function":{"name":"probe","arguments":"{\\"text\\":"}}]},"finish_reason":null}]}')
        tail = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"1}"}},'
                '{"index":0,"function":{"arguments":"extra"}}]},"finish_reason":"tool_calls"}]}')
        proc = self.run_error([{"stream": [(sse(head.encode(), tail.encode(), b"[DONE]"), 0)]}])
        self.assert_failure(proc, "bad_tool_args", 1, 0)
        pieces = [e["data"]["arguments_delta"] for e in self.events(proc) if e["seq"] is None]
        self.assertEqual("".join(pieces), "{\"text\":1}extra")
        # Schema-invalid but well-formed arguments are refused before dispatch too.
        wrong = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
                 '"function":{"name":"probe","arguments":"{\\"other\\":1}"}}]},"finish_reason":"tool_calls"}]}')
        proc = self.run_error([{"stream": [(sse(wrong.encode(), b"[DONE]"), 0)]}])
        self.assert_failure(proc, "bad_tool_args", 1, 0, assistant_committed=1)
        # An unknown tool is refused the same way, with its own code.
        unknown = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
                   '"function":{"name":"nope","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}')
        proc = self.run_error([{"stream": [(sse(unknown.encode(), b"[DONE]"), 0)]}])
        self.assert_failure(proc, "unknown_tool", 1, 0, assistant_committed=1)

    def test_v03_stream_truncated_with_complete_tool_args(self):
        """AC-03: EOF without [DONE] is truncated although the arguments were complete."""
        proc = self.run_error([{"stream": [(sse(CALL_FRAME.encode(), CALL_TAIL.encode()), 0)]}])
        self.assert_failure(proc, "stream_truncated", 1, 0)
        self.assertEqual(len(self.server.state.requests), 1)
        # A missing trailing blank line leaves the last event undispatched.
        proc = self.run_error([{"stream": [(sse(CALL_FRAME.encode(), CALL_TAIL.encode()) + b"data: [DONE]\n", 0)]}])
        self.assert_failure(proc, "stream_truncated", 1, 0)

    def test_v03_unsupported_finish_reason(self):
        """AC-03: another finish reason is not a terminal we settle."""
        body = frame('{"content":"x"}', '"length"')
        proc = self.run_error([{"stream": [(sse(body, b"[DONE]"), 0)]}])
        self.assert_failure(proc, "unsupported_finish_reason", 1, 0)
        # DONE without any finish reason is not a normal completion either.
        proc = self.run_error([{"stream": [(sse(frame('{"content":"x"}'), b"[DONE]"), 0)]}])
        self.assert_failure(proc, "stream_truncated", 1, 0)
        # A refused connection and a non-2xx status are provider failures.
        proc = self.run_error([])
        self.server.close()
        self.server = None
        proc = self.run_next("http")
        self.assert_failure(proc, "connect_failed", 1, 0)
        for status in (503, 401):
            self.start_server({"status": status})
            self.write_profile("http", "http", {"url": self.server.url})
            proc = self.run_next("http")
            self.assert_failure(proc, "http_error", 1, 0)

    def test_v03_invalid_frames(self):
        """AC-03: frames outside the single-choice subset."""
        cases = [
            b"not-json",
            b"[]",
            b'{"choices":[]}',
            b'{"choices":[{"index":1,"delta":{},"finish_reason":null}]}',
            b'{"no_choices":1}',
            b'{"choices":[{"index":0,"delta":{"tool_calls":[{"function":{"name":"probe","arguments":"{}"}}]}}]}',
            b'{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"c","type":"code",'
            b'"function":{"name":"probe","arguments":"{}"}}]}}]}',
            b'{"choices":[{"index":0,"delta":{"content":5}}]}',
            b'{"choices":[{"index":0,"delta":{"content":"a"}},"finish_reason":"stop"}]}',
            b'{"choices":[{"index":0,"delta":{"content":"a"}},{"index":0,"delta":{}}]}',
            b'{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"","type":"function",'
            b'"function":{"name":"probe","arguments":"{}"}}]}}]}',
            b'{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"c","type":"function",'
            b'"function":{"name":"","arguments":"{}"}}]}}]}',
        ]
        for raw in cases:
            with self.subTest(raw=raw[:60]):
                proc = self.run_error([{"stream": [(sse(raw, b"[DONE]"), 0)]}])
                self.assert_failure(proc, "bad_stream_frame", 1, 0)
        # A data frame after the finish reason contradicts the stream.
        late = frame('{"content":"b"}')
        proc = self.run_error([{"stream": [(sse(frame('{"content":"a"}', '"stop"'), late, b"[DONE]"), 0)]}])
        self.assert_failure(proc, "bad_stream_frame", 1, 0)
        # Invalid UTF-8 in an event is a frame error, never replacement text.
        bad_utf8 = b'{"choices":[{"index":0,"delta":{"content":"\xff\xfe"},"finish_reason":"stop"}]}'
        proc = self.run_error([{"stream": [(b"data: " + bad_utf8 + b"\n\n" + b"data: [DONE]\n\n", 0)]}])
        self.assert_failure(proc, "bad_stream_frame", 1, 0)

    def test_v03_output_limit_single_frame_and_arguments(self):
        """AC-03: the 64 KiB frame limit; nothing of the frame is dispatched."""
        big = "x" * 70000
        over_frame = sse(frame(json.dumps({"content": big})), b"[DONE]")
        over_args = sse(('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
                        '"function":{"name":"probe","arguments":"' + big + '"}}]},"finish_reason":"tool_calls"}]}').encode(),
                        b"[DONE]")
        # One line beyond the limit (no line end inside 64 KiB).
        long_line = b"data: " + b"x" * 70000 + b"\n\ndata: [DONE]\n\n"
        for name, raw in (("frame", over_frame), ("args", over_args), ("line", long_line)):
            with self.subTest(limit=name):
                proc = self.run_error([{"stream": [(raw, 0)]}])
                self.assert_failure(proc, "output_limit", 1, 0)

    def test_v03_output_limit_under_the_frame_limit(self):
        """AC-03: a 60 KB frame is inside the limit and settles normally."""
        under = sse(frame(json.dumps({"content": "x" * 60000}), '"stop"'), b"[DONE]")
        proc = self.run_error([{"stream": [(under, 0)]}])
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertEqual(len(self.assistant(proc)["content"]), 60000)
        # The same text inside tool arguments (escaped quotes) is accepted.
        # Escaped text is decoded character by character, so this stays small.
        args = "{\"text\":\"" + "x" * 4000 + "\"}"
        call = ('{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function",'
                '"function":{"name":"probe","arguments":' + json.dumps(args) + '}}]},"finish_reason":"tool_calls"}]}')
        proc = self.run_error([{"stream": [(sse(call.encode(), b"[DONE]"), 0)]}, {"stream": [(STEP2, 0)]}])
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertEqual(self.events(proc)[-1]["data"]["dispatches"], 1)
        # The long arguments reach the second request unchanged.
        sent = self.server.state.requests[1]["body"]["messages"][1]["tool_calls"][0]["function"]["arguments"]
        self.assertEqual(sent, args)

    def test_v03_output_limit_assistant_text(self):
        """AC-03: 256 KiB of assistant text accumulated across frames."""
        piece = frame(json.dumps({"content": "y" * 4500}))
        end = sse(frame('{"content":"z"}', '"stop"'), b"[DONE]")
        proc = self.run_error([{"stream": ([(sse(piece), 0)] * 60 + [(end, 0)])}])
        self.assert_failure(proc, "output_limit", 1, 0)

    def test_v03_output_limit_text_under_the_limit(self):
        """AC-03: just under the text limit the same stream completes."""
        piece = frame(json.dumps({"content": "y" * 4500}))
        end = sse(frame('{"content":"z"}', '"stop"'), b"[DONE]")
        proc = self.run_error([{"stream": ([(sse(piece), 0)] * 44 + [(end, 0)])}])
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertEqual(len(self.assistant(proc)["content"]), 44 * 4500 + 1)

    def test_v03_step_limit(self):
        """AC-03: max_steps=1 refuses the next request after the tool settles."""
        self.start_server({"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})
        proc = self.run_next("http", "问候", "--max-steps", "1")
        events = self.committed(self.events(proc))
        self.assertEqual(proc.returncode, 1, proc.stderr)
        self.assertEqual([e["event"] for e in events], COMMITTED_ORDER[:8] + ["turn/end"])
        self.assertEqual(events[-1]["data"], {"outcome": "failed", "code": "step_limit", "requests": 1,
                                              "dispatches": 1})
        self.assertEqual(len(self.server.state.requests), 1)
        # The profile setting is the default when the flag is absent.
        self.write_profile("limited", "http", {"url": self.server.url, "max_steps": "1"})
        self.server.state.requests.clear()
        self.server.state.scripts = [{"stream": [(STEP1, 0)]}, {"stream": [(STEP2, 0)]}]
        proc = self.run_next("limited")
        self.assertEqual(json.loads(proc.stdout.splitlines()[-1])["data"]["code"], "step_limit")
        self.assertEqual(len(self.server.state.requests), 1)

    def test_v03_script_exhausted(self):
        """The scripted provider reports a missing step instead of inventing one."""
        proc = self.run_error([], provider="script", settings={"script_dir": str(self.tmp)})
        self.assert_failure(proc, "script_exhausted", 1, 0)
        empty = self.tmp / "step-1.sse.hex"
        empty.write_text("zz\n", encoding="utf-8")
        proc = self.run_error([], provider="script", settings={"script_dir": str(self.tmp)})
        self.assert_failure(proc, "script_unreadable", 1, 0)

    def test_v03_without_tools_service(self):
        """No tools service: the request publishes no tool and a call is unknown."""
        self.start_server({"stream": [(STEP1, 0)]})
        proc = self.run_error([{"stream": [(STEP1, 0)]}], tools=False)
        self.assert_failure(proc, "unknown_tool", 1, 0, assistant_committed=1)
        self.assertNotIn("tools", self.server.state.requests[0]["body"])

    def test_config_failures(self):
        """Input/config failures exit 2 before a turn opens."""
        self.start_server({"stream": [(STEP1, 0)]})
        self.write_profile("http", "http", {"url": self.server.url})
        self.server.state.requests.clear()
        (self.home / "profiles" / "nomodel.at").write_text(
            'schema: "musk.profile/v1"\nservices: [ { id: "session", provider: "session.memory" } ]\n',
            encoding="utf-8", newline="\n")
        proc = self.run_next("nomodel")
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(json.loads(proc.stderr)["code"], "missing_run_service")
        self.assertEqual(proc.stdout, "")
        (self.home / "profiles" / "nosession.at").write_text(
            'schema: "musk.profile/v1"\nservices: [ { id: "model", provider: "model.http",'
            ' settings: { url: "' + self.server.url + '" } } ]\n', encoding="utf-8", newline="\n")
        proc = self.run_next("nosession")
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(json.loads(proc.stderr)["id"], "session")
        esc = lambda p: str(p).replace("\\", "\\\\")  # noqa: E731
        text = ('schema: "musk.profile/v1"\nservices: [ { id: "s", provider: "session.memory" },\n'
                '  { id: "m1", provider: "model.http", settings: { url: "' + self.server.url + '" } },\n'
                '  { id: "m2", provider: "model.script", settings: { script_dir: "' + esc(FIXTURES) + '" } } ]\n')
        (self.home / "profiles" / "twomodel.at").write_text(text, encoding="utf-8", newline="\n")
        proc = self.run_next("twomodel")
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(json.loads(proc.stderr)["code"], "duplicate_run_service")
        # Usage errors.
        for extra, field in ((["--max-steps", "0"], "--max-steps"), (["--max-steps", "x"], "--max-steps"),
                             (["--max-steps"], "--max-steps"), (["--bogus"], "--bogus"),
                             (["--max-steps"], "--max-steps"), (["--max-steps", ""], "--max-steps")):
            with self.subTest(extra=extra):
                proc = self.run_next("http", "x", *extra)
                self.assertEqual(proc.returncode, 2)
                self.assertEqual(json.loads(proc.stderr), {"code": "bad_args", "field": field})
                self.assertEqual(proc.stdout, "")
        proc = self.run_next("http", None)
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(json.loads(proc.stderr), {"code": "bad_args", "field": "prompt"})
        self.assertEqual(self.server.state.requests, [])
        # A service whose prepare fails still reports the lifecycle failure.
        env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
        env["MUSK_FIXTURE_LOG"] = str(self.log)
        env["MUSK_FIXTURE_FAIL"] = "tools"
        proc = subprocess.run([str(self.exe), "--home", str(self.home), "--profile", "http", "run", "--json", "问候"],
                              capture_output=True, text=True, encoding="utf-8", env=env, timeout=LIMIT_SECONDS)
        self.assertEqual(proc.returncode, 1)
        self.assertEqual(json.loads(proc.stderr)["code"], "service_start_failed")
        self.assertEqual(proc.stdout, "")


class Cancellation(LoopCase):
    def test_v04_cancel_releases_the_stream(self):
        """AC-04: the shared cancel token ends an active request within 2 s."""
        self.server = FixtureServer()
        self.server.state.scripts = [{"stream": [(sse(frame('{"content":"begin"}')), 0), _hold_until_released]}]
        self.write_profile("http", "http", {"url": self.server.url})
        env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
        env["MUSK_FIXTURE_LOG"] = str(self.log)
        env["MUSK_NEXT_RUN_DIR"] = str(self.run_dir)
        cmd = [str(self.exe), "--home", str(self.home), "--profile", "http", "run", "--json", "问候"]
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                                encoding="utf-8", errors="replace", env=env)
        state = self.server.state
        lines: list[dict] = []
        try:
            # The stream is active once the first realtime piece arrived.
            for line in proc.stdout:
                lines.append(json.loads(line))
                if lines[-1]["event"] == "assistant/delta":
                    break
            self.assertTrue(state.first_delta_sent.wait(2.0), "fixture never reached its control point")
            triggered = time.perf_counter()
            (self.run_dir / "ctl" / "cancel").write_text("1", encoding="utf-8")
            rest = proc.stdout.read()
            proc.wait(timeout=5)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
        for line in rest.splitlines():
            lines.append(json.loads(line))
        elapsed = time.perf_counter() - triggered
        self.assertEqual(lines[-1]["data"], {"outcome": "cancelled", "code": "cancelled", "requests": 1,
                                             "dispatches": 0})
        self.assertEqual(proc.returncode, 130)
        self.assertLess(elapsed, 2.0, f"cancel took {elapsed:.3f}s")
        self.assertIsNotNone(state.peer_released_at, "the client never released its connection")
        self.assertLess(state.peer_released_at - triggered, 2.0)
        # The fixture did send its late frame after the release; none of it
        # became a committed fact.
        self.assertTrue(state.late_frame_delivered or state.late_frame_error is not None)
        committed = [e for e in lines if e.get("seq") is not None]
        self.assertEqual([e["event"] for e in committed],
                         ["turn/start", "user/message", "step/start", "request/prepared", "step/end", "turn/end"])
        self.assertEqual(committed[-2]["data"], {"outcome": "cancelled", "code": "cancelled"})
        self.assertEqual(len(state.requests), 1)
        self.assertEqual(self.log_lines()[-1], "host.closed")


def report_timings() -> None:
    """Per-case wall time (setup, body, assertions, cleanup) against the gate."""
    rows = sorted(TimedCase.timings.items(), key=lambda kv: -kv[1])
    print()
    print("case                                    seconds  gate")
    for name, seconds in rows:
        print(f"{name:<40}{seconds:>7.3f}  {'OK' if seconds <= LIMIT_SECONDS else 'OVER 10s'}")


if __name__ == "__main__":
    program = unittest.main(verbosity=2, exit=False)
    report_timings()
    sys.exit(0 if program.result.wasSuccessful() else 1)
