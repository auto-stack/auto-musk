"""Standalone C3 verification suite completing the R5 CLI route.

Covers:
  1. Rust unit tests (`cargo test --offline`) for:
     - `args.rs` (upstream `apps/cli/tests/args.spec.ts` contract)
     - `shutdown.rs` (bounded escalating shutdown from `process-shutdown.ts`)
     - `diagnostics.rs` (startup diagnostic log + unwritable fallback)
     - `config_dump.rs` (`--dump-config`, `--dump-default-config`, `--dump-config-schema`)
     - `markdown.rs` (`tui-markdown` -> `ratatui 0.29`)
     - `tui::term` (CJK wide-glyph continuation cell sanitization from `auto-ai-cli`)
     - `tui::render` (CJK-aware wrapping, thinking fold counter from `auto-shell`)
  2. Real CLI contract E2E invocations on `dsh-cli-host.exe` (`--version`, `-h`,
     `plugin --help`, invalid args, `desktop` refusal, `--dump-default-config`,
     `--dump-config` with `--patch`, `--dump-config-schema`, `headless --help`)
  3. Real SSE E2E via `dsh headless ...`, stdin piping (`dsh headless -`), and
     `dsh --profile headless --json`
  4. Real multi-turn `dsh tui` (non-TTY piped mode) sharing `session.v4.jsonl`
     across turns + `dsh tui --resume <sid>` cross-process resume!
  5. Unimplemented R6 profile diagnostic check (`dsh web` exits 1 with clear
     message and writes `$DSH_HOME/logs/startup-*.log`).
"""

from __future__ import annotations

import http.server
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import threading
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
HOST_DIR = REPO_ROOT / "apps" / "cli" / "host"
SCRATCH_ROOT = pathlib.Path(os.environ.get("DSH_CLI_C2_ARTIFACTS", r"D:\autostack\plan-artifacts\cli-c2"))
GEN_DIR = SCRATCH_ROOT / "gen"
TARGET_DIR = SCRATCH_ROOT / "target"
EXE_PATH = TARGET_DIR / "debug" / ("dsh-cli-host.exe" if os.name == "nt" else "dsh-cli-host")


def _encode_segment(raw: str) -> str:
    if raw == ".":
        return "~002E"
    if raw == "..":
        return "~002E~002E"
    return "".join(
        ch if ch != "~" and re.match(r"^[A-Za-z0-9._-]$", ch) else f"~{ord(ch):04X}"
        for ch in raw
    )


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
                    "id": "msg_c3",
                    "type": "message",
                    "role": "assistant",
                    "content": [],
                    "usage": {"input_tokens": 10, "output_tokens": 1},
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
            {"type": "message_delta", "delta": {"stop_reason": "end_turn"}, "usage": {"output_tokens": 8}},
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
        parsed = None
        try:
            parsed = json.loads(raw_body.decode("utf-8"))
        except Exception:
            pass
        rec = {
            "path": self.path,
            "headers": {k.lower(): v for k, v in self.headers.items()},
            "body": parsed,
        }
        with self.server.lock:
            self.server.requests.append(rec)
            idx = len(self.server.requests) - 1
        self.server.handler_fn(self, rec, idx)


class TestCliC3Complete(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        if not EXE_PATH.is_file():
            raise RuntimeError(f"Expected binary missing at {EXE_PATH}")

    def _run(
        self,
        args: list[str],
        *,
        stdin_text: str | None = None,
        env_extra: dict[str, str] | None = None,
        timeout: float = 45.0,
    ) -> subprocess.CompletedProcess:
        env = os.environ.copy()
        env["DEEPSEEK_API_KEY"] = "sk-test-c3-key"
        if env_extra:
            env.update(env_extra)
        return subprocess.run(
            [str(EXE_PATH)] + args,
            input=stdin_text,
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

    def test_01_rust_unit_tests(self) -> None:
        env = os.environ.copy()
        env["DSH_CLI_GEN_DIR"] = str(GEN_DIR)
        res = subprocess.run(
            [
                "cargo",
                "test",
                "--offline",
                "--manifest-path",
                str(HOST_DIR / "Cargo.toml"),
                "--target-dir",
                str(TARGET_DIR),
            ],
            cwd=str(HOST_DIR),
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=300,
        )
        self.assertEqual(res.returncode, 0, f"STDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}")
        self.assertIn("test result: ok.", res.stdout)

    def test_02_cli_contract_version_help_and_errors(self) -> None:
        v = self._run(["--version"])
        self.assertEqual(v.returncode, 0)
        self.assertEqual(v.stdout, "0.2.2-rc.5\n")

        v_short = self._run(["-V"])
        self.assertEqual(v_short.returncode, 0)
        self.assertEqual(v_short.stdout, "0.2.2-rc.5\n")

        h = self._run(["--help"])
        self.assertEqual(h.returncode, 0)
        self.assertIn("Usage: dsh", h.stdout)
        self.assertNotIn("help [command]", h.stdout)

        ph = self._run(["plugin", "--help"])
        self.assertEqual(ph.returncode, 0)
        self.assertIn("Usage: dsh plugin [options] [args...]", ph.stdout)

        # App owns -h after profile selection
        hh = self._run(["headless", "--help"])
        self.assertEqual(hh.returncode, 0)
        self.assertIn("headless runner", hh.stdout)

        th = self._run(["--profile", "tui", "-h"])
        self.assertEqual(th.returncode, 0)
        self.assertIn("linear scrollback", th.stdout)

        for bad in [
            [],
            ["desktop"],
            ["Desktop"],
            ["--config", "c.yml"],
            ["-p", "task"],
            ["--profile", ""],
            ["--profile", "web", "--profile", "tui"],
            ["web", "--dump-config", "--dump-default-config"],
            ["plugin", "add", "x"],
            ["plugin", "add", "x", "--profile", "tui"],
        ]:
            r = self._run(bad)
            self.assertEqual(r.returncode, 1, f"expected exit 1 for {bad}, got {r.returncode} out={r.stdout!r} err={r.stderr!r}")

    def test_03_config_dumps_and_startup_diagnostics(self) -> None:
        with tempfile.TemporaryDirectory(prefix="dsh-c3-home-") as tmp:
            home = pathlib.Path(tmp) / "dsh-home"
            patch = pathlib.Path(tmp) / "extra.yml"
            patch.write_text("- key: testOverlay\n  value: 123\n", encoding="utf-8")
            env_extra = {"DSH_HOME": str(home)}

            d_def = self._run(["headless", "--dump-default-config"], env_extra=env_extra)
            self.assertEqual(d_def.returncode, 0, d_def.stderr)
            self.assertIn("@deepseek-ai/dsh-headless", d_def.stdout)
            self.assertIn("defaultOnly: true", d_def.stdout)

            d_full = self._run(["headless", "--patch", str(patch), "--dump-config"], env_extra=env_extra)
            self.assertEqual(d_full.returncode, 0, d_full.stderr)
            self.assertIn("extra.yml", d_full.stdout)
            self.assertIn("testOverlay", d_full.stdout)

            d_schema = self._run(["headless", "--patch", str(patch), "--dump-config-schema"], env_extra=env_extra)
            self.assertEqual(d_schema.returncode, 0, d_schema.stderr)
            schema = json.loads(d_schema.stdout)
            self.assertEqual(schema["$schema"], "https://json-schema.org/draft/2020-12/schema")
            self.assertIn("model", schema["properties"])

            # R6 profile writes startup diagnostic log and exits 1 clearly
            r_web = self._run(["web"], env_extra=env_extra)
            self.assertEqual(r_web.returncode, 1)
            self.assertIn("R6", r_web.stderr)
            self.assertIn("Full diagnostics:", r_web.stderr)
            logs = list((home / "logs").glob("startup-*.log"))
            self.assertEqual(len(logs), 1)

    def test_04_headless_shorthand_stdin_and_json_stream(self) -> None:
        sse = _build_anthropic_sse("想一下", "C3 headless ok!")

        def handler(h: _MockHandler, _rec: dict, _idx: int) -> None:
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Content-Length", str(len(sse)))
            h.end_headers()
            h.wfile.write(sse)
            h.wfile.flush()

        srv, _t = self._serve(handler)
        try:
            url = f"http://127.0.0.1:{srv.server_port}/anthropic"
            r1 = self._run(
                ["headless", "--base-url", url, "--model", "deepseek-flash", "Run", "via", "shorthand"]
            )
            self.assertEqual(r1.returncode, 0, f"stderr={r1.stderr}")
            self.assertEqual(r1.stdout, "C3 headless ok!\n")
            self.assertIn("想一下", r1.stderr)

            # Stdin piping with `-`
            r2 = self._run(
                ["--profile", "headless", "--base-url", url, "--json", "-"],
                stdin_text="Prompt from stdin\n",
            )
            self.assertEqual(r2.returncode, 0, f"stderr={r2.stderr}")
            events = [json.loads(ln) for ln in r2.stdout.splitlines() if ln.strip()]
            types = [e.get("type") for e in events]
            self.assertIn("session", types)
            self.assertIn("thinking", types)
            self.assertIn("text", types)
            self.assertIn("final", types)
            self.assertIn("Prompt from stdin", json.dumps(srv.requests[1]["body"]))
        finally:
            srv.shutdown()
            srv.server_close()

    def test_05_tui_piped_multiturn_and_resume(self) -> None:
        replies = [
            _build_anthropic_sse("第一步思考", "Alpha saved."),
            _build_anthropic_sse(None, "You said Alpha."),
            _build_anthropic_sse(None, "Resumed Alpha!"),
        ]

        def handler(h: _MockHandler, _rec: dict, idx: int) -> None:
            payload = replies[min(idx, len(replies) - 1)]
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Content-Length", str(len(payload)))
            h.end_headers()
            h.wfile.write(payload)
            h.wfile.flush()

        srv, _t = self._serve(handler)
        try:
            with tempfile.TemporaryDirectory(prefix="dsh-c3-tui-") as tmp:
                sessions_dir = pathlib.Path(tmp) / "sessions"
                cwd = pathlib.Path(tmp) / "proj"
                cwd.mkdir(parents=True, exist_ok=True)
                url = f"http://127.0.0.1:{srv.server_port}/anthropic"

                # Multi-turn piped session via `dsh tui`
                r = self._run(
                    [
                        "tui",
                        "--base-url",
                        url,
                        "--model",
                        "deepseek-flash",
                        "--sessions-dir",
                        str(sessions_dir),
                        "--cwd",
                        str(cwd),
                    ],
                    stdin_text="/session\nRemember Alpha\nWhat did I ask?\n/exit\n",
                    timeout=60.0,
                )
                self.assertEqual(r.returncode, 0, f"stderr={r.stderr}\nstdout={r.stdout}")
                self.assertIn("Alpha saved.", r.stdout)
                self.assertIn("You said Alpha.", r.stdout)
                self.assertEqual(len(srv.requests), 2)
                req2 = json.dumps(srv.requests[1]["body"], ensure_ascii=False)
                self.assertIn("Remember Alpha", req2)
                self.assertIn("Alpha saved.", req2)
                self.assertIn("What did I ask?", req2)

                # Discover persisted session.v4.jsonl and test `dsh tui --resume <sid>`
                logs = list(sessions_dir.rglob("session.v4.jsonl"))
                self.assertEqual(len(logs), 1, f"expected 1 session log, got {logs}")
                hdr = json.loads(logs[0].read_text(encoding="utf-8").splitlines()[0])
                sid = hdr["id"]

                r_res = self._run(
                    [
                        "tui",
                        "--resume",
                        sid,
                        "--base-url",
                        url,
                        "--model",
                        "deepseek-flash",
                        "--sessions-dir",
                        str(sessions_dir),
                        "--cwd",
                        str(cwd),
                    ],
                    stdin_text="Confirm resume\n",
                    timeout=45.0,
                )
                self.assertEqual(r_res.returncode, 0, f"stderr={r_res.stderr}\nstdout={r_res.stdout}")
                self.assertIn("Resumed Alpha!", r_res.stdout)
                self.assertEqual(len(srv.requests), 3)
                req3 = json.dumps(srv.requests[2]["body"], ensure_ascii=False)
                self.assertIn("Remember Alpha", req3)
                self.assertIn("You said Alpha.", req3)
                self.assertIn("Confirm resume", req3)
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
