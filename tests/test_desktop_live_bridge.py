"""End-to-end verification suite for Desktop Live Bridge (Gate 1.7).

Covers:
  1. `test_01_bridge_http_and_real_engine_e2e`: tests `dsh-cli-host --profile desktop-bridge`
     against a local deterministic Anthropic/DeepSeek SSE server, real git workspace,
     real file reading + path-traversal 403 check, two-turn real pure-Auto DSH engine
     execution with persisted V4 `.v4.jsonl` session resume, `/api/desktop/session/load`,
     and `/api/desktop/command`.
  2. `test_02_desktop_av_live_mcp_e2e`: boots the real native AV/Iced `apps/desktop-ui`
     with `AUTO_HTTP_BASE` pointing at the live bridge and drives full live chat,
     `/run` approval execution, and Right Dock real file preview over MCP, saving
     screenshots to `D:/autostack/plan-artifacts/desktop-live/`.
"""

from __future__ import annotations

import http.server
import json
import os
import pathlib
import re
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
APP_DIR = REPO_ROOT / "apps" / "desktop-ui"
CLI_SCRATCH = pathlib.Path(os.environ.get("DSH_CLI_C2_ARTIFACTS", r"D:\autostack\plan-artifacts\cli-c2"))
HOST_EXE = pathlib.Path(
    os.environ.get(
        "DSH_CLI_HOST_BIN",
        str(CLI_SCRATCH / "target" / "debug" / ("dsh-cli-host.exe" if os.name == "nt" else "dsh-cli-host")),
    )
)
SHOT_DIR = pathlib.Path(os.environ.get("DSH_DESKTOP_LIVE_ARTIFACTS", r"D:\autostack\plan-artifacts\desktop-live"))


def _resolve_auto_bin() -> pathlib.Path:
    env_bin = os.environ.get("AUTO_BIN")
    if env_bin:
        return pathlib.Path(env_bin)
    for cand in (
        r"D:\autostack\auto-man\target\debug\auto.exe",
        r"D:\autostack\auto-os\.auto\ace-candidate\auto.exe",
    ):
        p = pathlib.Path(cand)
        if p.is_file():
            return p
    return pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")


def _resolve_ui_tool_bin() -> pathlib.Path | None:
    env_tool = os.environ.get("AUTO_UI_TOOL_BIN")
    if env_tool:
        return pathlib.Path(env_tool)
    for cand in (
        r"D:\autostack\auto-ui\target\release\auto-ui-tool.exe",
        r"D:\autostack\auto-ui\target\debug\auto-ui-tool.exe",
        r"D:\autostack\plan-artifacts\plan-041\auto-term\wheel\after\auto-ui-tool.exe",
    ):
        p = pathlib.Path(cand)
        if p.is_file():
            return p
    return None


AUTO_BIN = _resolve_auto_bin()
AUTO_UI_TOOL_BIN = _resolve_ui_tool_bin()


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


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
                    "id": "msg_live_test",
                    "type": "message",
                    "role": "assistant",
                    "content": [],
                    "usage": {"input_tokens": 16, "output_tokens": 1},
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
                "delta": {"stop_reason": "end_turn", "stop_sequence": None},
                "usage": {"output_tokens": 12},
            },
        )
    )
    chunks.append(_sse_event("message_stop", {"type": "message_stop"}))
    return b"".join(chunks)


class _MockSseServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True

    def __init__(self, handler_fn):
        self.handler_fn = handler_fn
        self.requests: list[dict] = []
        super().__init__(("127.0.0.1", 0), _MockSseHandler)


class _MockSseHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, _fmt, *_args):
        return

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else b""
        idx = len(self.server.requests)
        rec = {
            "path": self.path,
            "headers": {k.lower(): v for k, v in self.headers.items()},
            "body": body.decode("utf-8", errors="replace"),
        }
        self.server.requests.append(rec)
        self.server.handler_fn(self, rec, idx)


def _http_json(url: str, body: dict | str | None = None, timeout: float = 30.0) -> tuple[int, dict]:
    data = None
    headers = {}
    if body is not None:
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8") if not isinstance(body, str) else body.encode("utf-8")
        data = raw
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if body is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read().decode("utf-8"))


def _wait_health(base_url: str, timeout: float = 10.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            st, body = _http_json(f"{base_url}/api/desktop/health", timeout=2.0)
            if st == 200 and body.get("ok"):
                return body
        except Exception:
            time.sleep(0.1)
    raise RuntimeError(f"bridge health timeout at {base_url}")


def _make_git_workspace(root: pathlib.Path) -> tuple[pathlib.Path, pathlib.Path, pathlib.Path]:
    ws = root / "live-proj"
    ws.mkdir(parents=True, exist_ok=True)
    outside = root / "outside-secret.txt"
    outside.write_text("SECRET_OUTSIDE_WORKSPACE", encoding="utf-8")
    f_rs = ws / "main.rs"
    f_rs.write_text('fn main() {\n    println!("v1");\n}\n', encoding="utf-8")
    subprocess.run(["git", "init", "-q"], cwd=str(ws), check=True)
    subprocess.run(["git", "config", "user.email", "test@local"], cwd=str(ws), check=True)
    subprocess.run(["git", "config", "user.name", "Test"], cwd=str(ws), check=True)
    subprocess.run(["git", "add", "."], cwd=str(ws), check=True)
    subprocess.run(["git", "commit", "-q", "-m", "init"], cwd=str(ws), check=True)
    # Create an unstaged diff
    f_rs.write_text('fn main() {\n    println!("v2 LIVE_FILE_MARKER");\n}\n', encoding="utf-8")
    return ws, f_rs, outside


class _McpClient:
    def __init__(self, port: int) -> None:
        self.url = f"http://127.0.0.1:{port}/mcp"
        self.seq = 0

    def call(self, tool_name: str, arguments: dict | None = None, timeout: float = 30.0) -> str:
        self.seq += 1
        payload = json.dumps(
            {
                "jsonrpc": "2.0",
                "id": self.seq,
                "method": "tools/call",
                "params": {"name": tool_name, "arguments": arguments or {}},
            }
        ).encode("utf-8")
        req = urllib.request.Request(self.url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if "error" in data:
            raise RuntimeError(f"MCP error for {tool_name}: {data['error']}")
        content = data.get("result", {}).get("content", [])
        if content and isinstance(content[0], dict):
            return str(content[0].get("text", ""))
        return json.dumps(data.get("result", {}), ensure_ascii=False)

    def wait_ready(self, timeout: float = 20.0) -> str:
        deadline = time.monotonic() + timeout
        last_err: Exception | None = None
        while time.monotonic() < deadline:
            try:
                snap = self.call("autoui_snapshot", {}, timeout=3.0)
                if snap:
                    return snap
            except Exception as exc:
                last_err = exc
                time.sleep(0.25)
        raise RuntimeError(f"MCP server did not become ready at {self.url}: {last_err}")

    def screenshot(self, name: str, out_path: pathlib.Path) -> pathlib.Path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        resp_text = self.call("autoui_screenshot", {"name": name}, timeout=15.0)
        m = re.search(r"Screenshot saved to:\s*(.+)", resp_text)
        if m:
            raw = m.group(1).strip().removeprefix("\\\\?\\")
            src = pathlib.Path(raw)
            if src.is_file():
                shutil.copy2(src, out_path)
                return out_path
        m2 = re.search(r"([A-Za-z]:[\\/][^\s\"'\n\r]+\.png)", resp_text)
        if m2:
            src = pathlib.Path(m2.group(1))
            if src.is_file():
                shutil.copy2(src, out_path)
                return out_path
        raise RuntimeError(f"could not locate screenshot path from MCP response: {resp_text!r}")


def _find_button_id(snapshot: str, label: str) -> str | None:
    m = re.search(rf'button #((?:aura|vnode)_\d+) "{re.escape(label)}"', snapshot)
    return m.group(1) if m else None


def _find_input_id(snapshot: str) -> str | None:
    m = re.search(r"input #((?:aura|vnode)_\d+)", snapshot)
    return m.group(1) if m else None


def _find_send_button_id(snapshot: str) -> str | None:
    after_model = snapshot.split("DS V4.1 Flash High", 1)[-1]
    m_send = re.search(r'button #((?:aura|vnode)_\d+) ""', after_model)
    return m_send.group(1) if m_send else None


def _kill_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True, check=False)
    else:
        proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()


class TestDesktopLiveBridge(unittest.TestCase):
    def _start_bridge(self, sse_url: str, ws: pathlib.Path, sessions_dir: pathlib.Path) -> tuple[subprocess.Popen, str]:
        port = _free_port()
        env = os.environ.copy()
        env["DEEPSEEK_API_KEY"] = "sk-test-live-key"
        proc = subprocess.Popen(
            [
                str(HOST_EXE),
                "--profile",
                "desktop-bridge",
                "--port",
                str(port),
                "--workspace",
                str(ws),
                "--sessions-dir",
                str(sessions_dir),
                "--base-url",
                sse_url,
                "--model",
                "deepseek-flash",
            ],
            cwd=str(ws),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        base = f"http://127.0.0.1:{port}"
        _wait_health(base)
        return proc, base

    def test_01_bridge_http_and_real_engine_e2e(self) -> None:
        self.assertTrue(HOST_EXE.is_file(), f"missing host binary: {HOST_EXE}")
        turn1_sse = _build_anthropic_sse("分析工作区状态", "LIVE_ENGINE_REPLY_ONE")
        turn2_sse = _build_anthropic_sse(None, "LIVE_ENGINE_REPLY_TWO")

        def handler(h: _MockSseHandler, _rec: dict, idx: int) -> None:
            payload = turn1_sse if idx == 0 else turn2_sse
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Content-Length", str(len(payload)))
            h.end_headers()
            h.wfile.write(payload)
            h.wfile.flush()

        srv = _MockSseServer(handler)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            with tempfile.TemporaryDirectory(prefix="dsh-live-b-") as tmp:
                root = pathlib.Path(tmp)
                ws, f_rs, outside = _make_git_workspace(root)
                sess_dir = root / "sessions"
                sse_url = f"http://127.0.0.1:{srv.server_port}/anthropic"
                proc, base = self._start_bridge(sse_url, ws, sess_dir)
                try:
                    # 1. Bootstrap (real files + real git diff)
                    st, boot = _http_json(f"{base}/api/desktop/bootstrap")
                    self.assertEqual(st, 200)
                    self.assertTrue(boot.get("live"))
                    self.assertEqual(boot.get("workspace"), "live-proj")
                    self.assertTrue(any(f["name"] == "main.rs" for f in boot["files"]))
                    self.assertTrue(any("LIVE_FILE_MARKER" in d["text"] for d in boot["diff_lines"]))

                    # 2. File read + path traversal 403
                    st, fresp = _http_json(f"{base}/api/desktop/file", {"path": str(f_rs)})
                    self.assertEqual(st, 200)
                    self.assertIn("LIVE_FILE_MARKER", fresp["preview"])

                    st_bad, _ = _http_json(f"{base}/api/desktop/file", {"path": str(outside)})
                    self.assertEqual(st_bad, 403)

                    # 3. Turn 1 real pure-Auto DSH engine call (also test Vue double-encoded JSON string body)
                    raw_wrapped = json.dumps(json.dumps({"session_id": "", "prompt": "Hello turn 1", "model": "DS V4.1 Flash High"}))
                    st, c1 = _http_json(f"{base}/api/desktop/chat", raw_wrapped, timeout=60.0)
                    self.assertEqual(st, 200)
                    self.assertTrue(c1.get("ok"), f"turn1 failed: {c1}")
                    self.assertEqual(c1["assistant"]["content"], "LIVE_ENGINE_REPLY_ONE")
                    self.assertIn("分析工作区状态", c1["assistant"]["step_detail"])
                    sid = c1["session_id"]
                    self.assertTrue(sid, "missing session_id")

                    # Confirm .v4.jsonl persisted on disk
                    v4_files = list(sess_dir.rglob("*.v4.jsonl"))
                    self.assertEqual(len(v4_files), 1, f"expected 1 v4.jsonl, got {v4_files}")

                    # 4. Turn 2 resumes the same real V4 session
                    st, c2 = _http_json(
                        f"{base}/api/desktop/chat",
                        {"session_id": sid, "prompt": "Hello turn 2", "model": "deepseek-flash"},
                        timeout=60.0,
                    )
                    self.assertEqual(st, 200)
                    self.assertTrue(c2.get("ok"), f"turn2 failed: {c2}")
                    self.assertEqual(c2["assistant"]["content"], "LIVE_ENGINE_REPLY_TWO")
                    self.assertEqual(c2["session_id"], sid)
                    self.assertEqual(len(srv.requests), 2)

                    # 5. Session reload from disk returns both turns
                    st, loaded = _http_json(f"{base}/api/desktop/session/load", {"session_id": sid})
                    self.assertEqual(st, 200)
                    self.assertTrue(loaded.get("ok"))
                    contents = [m["content"] for m in loaded["messages"]]
                    self.assertTrue(any("Hello turn 1" in c for c in contents), f"contents={contents}")
                    self.assertTrue(any("LIVE_ENGINE_REPLY_ONE" in c for c in contents), f"contents={contents}")
                    self.assertTrue(any("Hello turn 2" in c for c in contents), f"contents={contents}")
                    self.assertTrue(any("LIVE_ENGINE_REPLY_TWO" in c for c in contents), f"contents={contents}")

                    # 6. Command execution
                    st, cmd_res = _http_json(f"{base}/api/desktop/command", {"command": "echo LIVE_CMD_OK"})
                    self.assertEqual(st, 200)
                    self.assertTrue(cmd_res.get("ok"))
                    self.assertIn("LIVE_CMD_OK", cmd_res["stdout"])
                finally:
                    proc.terminate()
                    proc.wait(timeout=5)
        finally:
            srv.shutdown()
            srv.server_close()

    def test_02_desktop_av_live_mcp_e2e(self) -> None:
        self.assertTrue(HOST_EXE.is_file(), f"missing host binary: {HOST_EXE}")
        self.assertTrue(AUTO_BIN.is_file(), f"missing auto binary: {AUTO_BIN}")
        sse_bytes = _build_anthropic_sse("桌面端实时推理验证", "LIVE_DESKTOP_AUTO_OK")

        def handler(h: _MockSseHandler, _rec: dict, _idx: int) -> None:
            h.send_response(200)
            h.send_header("Content-Type", "text/event-stream")
            h.send_header("Content-Length", str(len(sse_bytes)))
            h.end_headers()
            h.wfile.write(sse_bytes)
            h.wfile.flush()

        srv = _MockSseServer(handler)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            with tempfile.TemporaryDirectory(prefix="dsh-live-ui-") as tmp:
                root = pathlib.Path(tmp)
                ws, _f_rs, _outside = _make_git_workspace(root)
                sess_dir = root / "sessions"
                sse_url = f"http://127.0.0.1:{srv.server_port}/anthropic"
                bridge, base = self._start_bridge(sse_url, ws, sess_dir)
                mcp_port = _free_port()
                env = os.environ.copy()
                env["AUTO_HTTP_BASE"] = base
                env["AUTOUI_MCP_PORT"] = str(mcp_port)
                if AUTO_UI_TOOL_BIN is not None:
                    env["AUTO_UI_TOOL_BIN"] = str(AUTO_UI_TOOL_BIN)

                ui_proc = subprocess.Popen(
                    [str(AUTO_BIN), "run", "-r", "av"],
                    cwd=str(APP_DIR),
                    env=env,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                )
                try:
                    mcp = _McpClient(mcp_port)
                    snap = mcp.wait_ready(timeout=25.0)
                    # Wait briefly for async bootstrap Http.get_json to settle
                    deadline = time.monotonic() + 10.0
                    while "live-proj" not in snap and time.monotonic() < deadline:
                        time.sleep(0.3)
                        snap = mcp.call("autoui_snapshot", {})
                    self.assertIn("live-proj", snap, f"expected live workspace in snapshot:\n{snap}")

                    # Flow 1: Send real chat prompt through native DSH engine
                    inp_id = _find_input_id(snap)
                    self.assertIsNotNone(inp_id, f"composer input missing:\n{snap}")
                    mcp.call("autoui_type", {"element_id": inp_id, "text": "Verify live engine"})
                    time.sleep(0.2)
                    snap = mcp.call("autoui_snapshot", {})
                    send_id = _find_send_button_id(snap)
                    self.assertIsNotNone(send_id, f"send button missing:\n{snap}")
                    mcp.call("autoui_action", {"action": "press", "element_id": send_id})

                    deadline = time.monotonic() + 45.0
                    while "LIVE_DESKTOP_AUTO_OK" not in snap and time.monotonic() < deadline:
                        time.sleep(0.4)
                        snap = mcp.call("autoui_snapshot", {})
                    self.assertIn("LIVE_DESKTOP_AUTO_OK", snap, f"real engine reply missing:\n{snap}")

                    # Flow 2: /run approval gate executes real command
                    inp_id = _find_input_id(snap)
                    self.assertIsNotNone(inp_id, f"composer input missing:\n{snap}")
                    mcp.call("autoui_type", {"element_id": inp_id, "text": "/run echo LIVE_APPROVAL_OK"})
                    time.sleep(0.2)
                    snap = mcp.call("autoui_snapshot", {})
                    send_id = _find_send_button_id(snap)
                    self.assertIsNotNone(send_id, f"send button missing:\n{snap}")
                    mcp.call("autoui_action", {"action": "press", "element_id": send_id})
                    deadline = time.monotonic() + 10.0
                    while "批准执行" not in snap and time.monotonic() < deadline:
                        time.sleep(0.25)
                        snap = mcp.call("autoui_snapshot", {})
                    self.assertIn("批准执行", snap, f"approval gate missing:\n{snap}")
                    approve_id = _find_button_id(snap, "批准执行")
                    self.assertIsNotNone(approve_id, f"approve button missing:\n{snap}")
                    mcp.call("autoui_action", {"action": "press", "element_id": approve_id})

                    deadline = time.monotonic() + 20.0
                    while "LIVE_APPROVAL_OK" not in snap and time.monotonic() < deadline:
                        time.sleep(0.3)
                        snap = mcp.call("autoui_snapshot", {})
                    self.assertIn("LIVE_APPROVAL_OK", snap, f"command output missing:\n{snap}")
                    mcp.screenshot("live_chat", SHOT_DIR / "live_chat.png")

                    # Flow 3: Open Right Dock and verify real workspace file content
                    before_chat_tab = snap.split('"对话"', 1)[0]
                    header_btns = re.findall(r'button #((?:aura|vnode)_\d+) ""', before_chat_tab)
                    self.assertGreaterEqual(len(header_btns), 2, f"rightbar toggle missing:\n{before_chat_tab[-1200:]}")
                    mcp.call("autoui_action", {"action": "press", "element_id": header_btns[-1]})
                    deadline = time.monotonic() + 10.0
                    while "LIVE_FILE_MARKER" not in snap and time.monotonic() < deadline:
                        time.sleep(0.3)
                        snap = mcp.call("autoui_snapshot", {})
                    self.assertIn("LIVE_FILE_MARKER", snap, f"real file preview missing:\n{snap}")
                    mcp.screenshot("live_right_dock", SHOT_DIR / "live_right_dock.png")
                finally:
                    _kill_tree(ui_proc)
                    _kill_tree(bridge)
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
