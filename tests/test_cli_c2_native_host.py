"""Standalone E2E verification suite for CLI Slice C2 native OS host (`dsh-cli-host`).

Tests the compiled pure-Auto DSH engine (`Cordis` + `SessionStore` + `SessionProjectionRegistry`
+ disk V4 `.v4.jsonl` persistence + `AgentRegistry` + `LlmRuntime` + `DeepSeekAdapter`
+ `dsh-llm-deepseek-api-key` + `AgentDefaultModelConfig` + `AgentLoop` + `dsh-headless`)
running inside the thin Cargo Rust OS host shell (`apps/cli/host/`).
"""

from __future__ import annotations

import http.server
import json
import os
import pathlib
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
PREPARE_PY = REPO_ROOT / "apps" / "cli" / "host" / "prepare.py"
SCRATCH_ROOT = pathlib.Path(os.environ.get("DSH_CLI_C2_ARTIFACTS", r"D:\autostack\plan-artifacts\cli-c2"))
EXE_PATH = SCRATCH_ROOT / "target" / "debug" / ("dsh-cli-host.exe" if os.name == "nt" else "dsh-cli-host")


def _encode_segment(raw: str) -> str:
    if raw == ".":
        return "~002E"
    if raw == "..":
        return "~002E~002E"
    out = []
    for ch in raw:
        code = ord(ch)
        if ch != "~" and re.match(r"^[A-Za-z0-9._-]$", ch):
            out.append(ch)
        else:
            out.append(f"~{code:04X}")
    return "".join(out)


def _project_key(cwd: str) -> str:
    readable = []
    sep_run = False
    for ch in cwd:
        if ch in ("/", "\\", ":"):
            if not sep_run:
                readable.append("-")
            sep_run = True
        elif ch != "~" and re.match(r"^[A-Za-z0-9._-]$", ch):
            readable.append(ch)
            sep_run = False
        else:
            readable.append(f"~{ord(ch):04X}")
            sep_run = False
    slug = "".join(readable).lstrip("-") or "root"
    return f"--{slug[:251]}--"


def _sse_event(event_type: str, payload: dict) -> bytes:
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return f"event: {event_type}\ndata: {data}\n\n".encode("utf-8")


def _build_anthropic_sse(thinking: str | None, text: str) -> bytes:
    chunks = [
        _sse_event(
            "message_start",
            {
                "type": "message_start",
                "message": {
                    "id": "msg_c2_test",
                    "type": "message",
                    "role": "assistant",
                    "content": [],
                    "usage": {"input_tokens": 12, "output_tokens": 1},
                },
            },
        )
    ]
    idx = 0
    if thinking is not None:
        chunks.append(
            _sse_event(
                "content_block_start",
                {"type": "content_block_start", "index": idx, "content_block": {"type": "thinking", "thinking": ""}},
            )
        )
        chunks.append(
            _sse_event(
                "content_block_delta",
                {"type": "content_block_delta", "index": idx, "delta": {"type": "thinking_delta", "thinking": thinking}},
            )
        )
        chunks.append(_sse_event("content_block_stop", {"type": "content_block_stop", "index": idx}))
        idx += 1

    chunks.append(
        _sse_event(
            "content_block_start",
            {"type": "content_block_start", "index": idx, "content_block": {"type": "text", "text": ""}},
        )
    )
    chunks.append(
        _sse_event(
            "content_block_delta",
            {"type": "content_block_delta", "index": idx, "delta": {"type": "text_delta", "text": text}},
        )
    )
    chunks.append(_sse_event("content_block_stop", {"type": "content_block_stop", "index": idx}))
    chunks.append(
        _sse_event(
            "message_delta",
            {
                "type": "message_delta",
                "delta": {"stop_reason": "end_turn"},
                "usage": {"output_tokens": 9},
            },
        )
    )
    chunks.append(_sse_event("message_stop", {"type": "message_stop"}))
    return b"".join(chunks)


class _MockServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True

    def __init__(self, handler_fn):
        self.requests: list[dict] = []
        self.handler_fn = handler_fn
        self.lock = threading.Lock()
        super().__init__(("127.0.0.1", 0), _MockHandler)


class _MockHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):  # noqa: A002
        pass

    def do_POST(self):  # noqa: N802
        length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(length) if length > 0 else b""
        parsed_body = None
        try:
            parsed_body = json.loads(raw_body.decode("utf-8"))
        except Exception:
            pass
        rec = {
            "path": self.path,
            "headers": {k.lower(): v for k, v in self.headers.items()},
            "body": parsed_body,
        }
        with self.server.lock:
            self.server.requests.append(rec)
            idx = len(self.server.requests) - 1
        self.server.handler_fn(self, rec, idx)


def _unused_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class TestCliC2NativeHost(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        if os.environ.get("DSH_CLI_SKIP_PREPARE") == "1" and EXE_PATH.is_file():
            return
        res = subprocess.run(
            [sys.executable, str(PREPARE_PY)],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=600,
        )
        if res.returncode != 0:
            raise RuntimeError(
                f"C2 prepare failed (exit {res.returncode})\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}"
            )
        if not EXE_PATH.is_file():
            raise RuntimeError(f"Expected binary missing at {EXE_PATH}")

    def _run_host(
        self,
        args: list[str],
        *,
        env_extra: dict[str, str] | None = None,
        timeout: float = 30.0,
    ) -> subprocess.CompletedProcess:
        env = os.environ.copy()
        env["DEEPSEEK_API_KEY"] = "sk-test-c2-key"
        if env_extra:
            env.update(env_extra)
        return subprocess.run(
            [str(EXE_PATH)] + args,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env=env,
            timeout=timeout,
        )

    def _serve(self, handler_fn):
        srv = _MockServer(handler_fn)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        return srv, t

    def test_01_streaming_text_and_reasoning_utf8(self) -> None:
        thinking = "思考中：你好世界"
        answer = "Hello from native C2!"
        sse_bytes = _build_anthropic_sse(thinking, answer)

        # Split deliberately inside a 3-byte UTF-8 Chinese character!
        target_seq = "你".encode("utf-8")
        split_at = sse_bytes.index(target_seq) + 1  # mid-character split!
        part1 = sse_bytes[:split_at]
        part2 = sse_bytes[split_at:]

        def handler(h: _MockHandler, _rec: dict, _idx: int) -> None:
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Content-Length", str(len(sse_bytes)))
            h.end_headers()
            h.wfile.write(part1)
            h.wfile.flush()
            time.sleep(0.05)
            h.wfile.write(part2)
            h.wfile.flush()

        srv, _t = self._serve(handler)
        try:
            url = f"http://127.0.0.1:{srv.server_port}/anthropic"
            res = self._run_host(["--base-url", url, "--model", "deepseek-flash", "Say hi"])
            self.assertEqual(res.returncode, 0, f"stderr:\n{res.stderr}\nstdout:\n{res.stdout}")
            self.assertEqual(res.stdout, f"{answer}\n")
            self.assertIn(f"dsh: reasoning:\n{thinking}\n", res.stderr)
            self.assertEqual(len(srv.requests), 1)
            self.assertEqual(srv.requests[0]["path"], "/anthropic/v1/messages")
            self.assertEqual(srv.requests[0]["headers"].get("x-api-key"), "sk-test-c2-key")
        finally:
            srv.shutdown()
            srv.server_close()

    def test_02_json_stream_mode(self) -> None:
        sse_bytes = _build_anthropic_sse(None, "JSON mode OK")

        def handler(h: _MockHandler, _rec: dict, _idx: int) -> None:
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Content-Length", str(len(sse_bytes)))
            h.end_headers()
            h.wfile.write(sse_bytes)
            h.wfile.flush()

        srv, _t = self._serve(handler)
        try:
            url = f"http://127.0.0.1:{srv.server_port}/anthropic"
            res = self._run_host(["--base-url", url, "--model", "deepseek-flash", "--json", "Emit JSON"])
            self.assertEqual(res.returncode, 0, f"stderr:\n{res.stderr}\nstdout:\n{res.stdout}")
            lines = [ln for ln in res.stdout.splitlines() if ln.strip()]
            self.assertGreaterEqual(len(lines), 1, f"expected NDJSON lines, got stdout={res.stdout!r}")
            events = [json.loads(ln) for ln in lines]
            finals = [e for e in events if e.get("type") == "final"]
            self.assertEqual(len(finals), 1, f"events={events}")
            self.assertEqual(finals[0].get("text"), "JSON mode OK")
        finally:
            srv.shutdown()
            srv.server_close()

    def test_03_http_error_status_propagation(self) -> None:
        err_body = json.dumps(
            {"type": "error", "error": {"type": "authentication_error", "message": "invalid api key"}}
        ).encode("utf-8")

        def handler(h: _MockHandler, _rec: dict, _idx: int) -> None:
            h.send_response(401)
            h.send_header("Content-Type", "application/json")
            h.send_header("Content-Length", str(len(err_body)))
            h.end_headers()
            h.wfile.write(err_body)
            h.wfile.flush()

        srv, _t = self._serve(handler)
        try:
            url = f"http://127.0.0.1:{srv.server_port}/anthropic"
            r_text = self._run_host(["--base-url", url, "--model", "deepseek-flash", "Fail text"])
            self.assertEqual(r_text.returncode, 1, f"stdout={r_text.stdout!r} stderr={r_text.stderr!r}")
            self.assertIn("dsh:", r_text.stderr)
            self.assertIn("invalid api key", r_text.stderr)

            r_json = self._run_host(["--base-url", url, "--model", "deepseek-flash", "--json", "Fail json"])
            self.assertEqual(r_json.returncode, 1, f"stdout={r_json.stdout!r} stderr={r_json.stderr!r}")
            jlines = [json.loads(ln) for ln in r_json.stdout.splitlines() if ln.strip()]
            self.assertTrue(
                any(ev.get("type") in ("error", "final") for ev in jlines),
                f"expected error/final JSON frame, got {jlines}",
            )
        finally:
            srv.shutdown()
            srv.server_close()

    def test_04_v4_jsonl_persistence_and_cross_process_resume(self) -> None:
        turn1_sse = _build_anthropic_sse(None, "Got it, secret is 42.")
        turn2_sse = _build_anthropic_sse(None, "The secret was 42.")

        def handler(h: _MockHandler, _rec: dict, idx: int) -> None:
            payload = turn1_sse if idx == 0 else turn2_sse
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Content-Length", str(len(payload)))
            h.end_headers()
            h.wfile.write(payload)
            h.wfile.flush()

        srv, _t = self._serve(handler)
        try:
            with tempfile.TemporaryDirectory(prefix="dsh-c2-sess-") as tmp:
                sessions_dir = str(pathlib.Path(tmp) / "sessions")
                work_cwd = str(pathlib.Path(tmp) / "proj")
                pathlib.Path(work_cwd).mkdir(parents=True, exist_ok=True)
                url = f"http://127.0.0.1:{srv.server_port}/anthropic"

                # Turn 1: create session and persist to V4 JSONL
                r1 = self._run_host(
                    [
                        "--base-url",
                        url,
                        "--model",
                        "deepseek-flash",
                        "--sessions-dir",
                        sessions_dir,
                        "--cwd",
                        work_cwd,
                        "--json",
                        "Remember secret 42",
                    ]
                )
                self.assertEqual(r1.returncode, 0, f"turn1 stderr:\n{r1.stderr}\nstdout:\n{r1.stdout}")
                t1_events = [json.loads(ln) for ln in r1.stdout.splitlines() if ln.strip()]
                sid = None
                for ev in t1_events:
                    if isinstance(ev.get("sessionId"), str) and ev["sessionId"]:
                        sid = ev["sessionId"]
                        break
                self.assertIsNotNone(sid, f"could not find sessionId in {t1_events}")

                # Verify exact on-disk path and DSH V4 JSONL structure
                log_file = (
                    pathlib.Path(sessions_dir)
                    / _project_key(work_cwd)
                    / _encode_segment(sid)
                    / "session.v4.jsonl"
                )
                self.assertTrue(log_file.is_file(), f"missing V4 log file at {log_file}")
                raw_lines = [ln for ln in log_file.read_text(encoding="utf-8").splitlines() if ln.strip()]
                self.assertGreaterEqual(len(raw_lines), 4)
                hdr = json.loads(raw_lines[0])
                self.assertEqual(hdr.get("type"), "session")
                self.assertEqual(hdr.get("version"), 4)
                self.assertEqual(hdr.get("id"), sid)
                self.assertEqual(hdr.get("cwd"), work_cwd)
                self.assertIs(hdr.get("isSeeded"), False)
                self.assertEqual(hdr.get("delegationDepth"), 0)
                self.assertIsInstance(hdr.get("createdAt"), int)

                evs1 = [json.loads(ln) for ln in raw_lines[1:]]
                for i, ev in enumerate(evs1):
                    self.assertEqual(ev.get("seq"), i, f"non-contiguous seq at index {i}: {ev}")
                ev_types_1 = {ev.get("type") for ev in evs1}
                for req_type in ("user/message", "turn/start", "assistant/message", "turn/end"):
                    self.assertIn(req_type, ev_types_1, f"missing {req_type} in {ev_types_1}")

                # Turn 2: resume in a brand-new process via --session-id
                r2 = self._run_host(
                    [
                        "--base-url",
                        url,
                        "--model",
                        "deepseek-flash",
                        "--sessions-dir",
                        sessions_dir,
                        "--cwd",
                        work_cwd,
                        "--session-id",
                        sid,
                        "What was the secret?",
                    ]
                )
                self.assertEqual(r2.returncode, 0, f"turn2 stderr:\n{r2.stderr}\nstdout:\n{r2.stdout}")
                self.assertEqual(r2.stdout, "The secret was 42.\n")

                # Verify Turn 2 HTTP request contains history from Turn 1 + new Turn 2 prompt
                self.assertEqual(len(srv.requests), 2)
                req2_str = json.dumps(srv.requests[1]["body"], ensure_ascii=False)
                self.assertIn("Remember secret 42", req2_str)
                self.assertIn("Got it, secret is 42.", req2_str)
                self.assertIn("What was the secret?", req2_str)

                # Verify session.v4.jsonl now contains both turns contiguously
                raw_lines_2 = [ln for ln in log_file.read_text(encoding="utf-8").splitlines() if ln.strip()]
                self.assertGreater(len(raw_lines_2), len(raw_lines))
                evs2 = [json.loads(ln) for ln in raw_lines_2[1:]]
                for i, ev in enumerate(evs2):
                    self.assertEqual(ev.get("seq"), i, f"non-contiguous seq after resume at {i}: {ev}")
                turn_starts = [ev for ev in evs2 if ev.get("type") == "turn/start"]
                self.assertGreaterEqual(len(turn_starts), 2)
        finally:
            srv.shutdown()
            srv.server_close()

    def test_05_midstream_cancellation(self) -> None:
        release = threading.Event()
        first_chunk = _sse_event(
            "message_start",
            {
                "type": "message_start",
                "message": {"id": "msg_c2_cancel", "type": "message", "role": "assistant", "content": []},
            },
        ) + _sse_event(
            "content_block_start",
            {"type": "content_block_start", "index": 0, "content_block": {"type": "thinking", "thinking": ""}},
        ) + _sse_event(
            "content_block_delta",
            {"type": "content_block_delta", "index": 0, "delta": {"type": "thinking_delta", "thinking": "working..."}},
        )

        def handler(h: _MockHandler, _rec: dict, _idx: int) -> None:
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Transfer-Encoding", "chunked")
            h.end_headers()
            h.wfile.write(f"{len(first_chunk):x}\r\n".encode("ascii") + first_chunk + b"\r\n")
            h.wfile.flush()
            release.wait(timeout=10.0)

        srv, _t = self._serve(handler)
        try:
            with tempfile.TemporaryDirectory(prefix="dsh-c2-cancel-") as tmp:
                cancel_file = pathlib.Path(tmp) / "cancel"
                url = f"http://127.0.0.1:{srv.server_port}/anthropic"
                proc = subprocess.Popen(
                    [
                        str(EXE_PATH),
                        "--base-url",
                        url,
                        "--model",
                        "deepseek-flash",
                        "--cancel-file",
                        str(cancel_file),
                        "Long task",
                    ],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    env={**os.environ, "DEEPSEEK_API_KEY": "sk-test-c2-key"},
                )
                time.sleep(0.25)
                cancel_file.write_text("1", encoding="utf-8")
                t0 = time.monotonic()
                stdout, stderr = proc.communicate(timeout=5.0)
                elapsed = time.monotonic() - t0
                release.set()
                self.assertNotEqual(proc.returncode, 0, f"expected non-zero cancel exit, stdout={stdout!r} stderr={stderr!r}")
                self.assertLess(elapsed, 5.0)
        finally:
            release.set()
            srv.shutdown()
            srv.server_close()

    def test_06_https_tls_scheme_supported(self) -> None:
        port = _unused_port()
        url = f"https://127.0.0.1:{port}/anthropic"
        res = self._run_host(["--base-url", url, "--model", "deepseek-flash", "Probe TLS"])
        self.assertEqual(res.returncode, 1, f"stdout={res.stdout!r} stderr={res.stderr!r}")
        self.assertIn("dsh:", res.stderr)
        # Must NOT complain about unsupported URL scheme; should fail on transport connect
        self.assertNotIn("unsupported", res.stderr.lower())


if __name__ == "__main__":
    unittest.main()
