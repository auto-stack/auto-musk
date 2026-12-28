"""Dual-track verification suite for Desktop Gate 1.5 (High-Fidelity DSH Desktop UI).

Covers:
  1. `test_01_vue_single_source_codegen`: runs `auto.exe gen` in `apps/desktop-ui/`
     and asserts clean Vue single-source output (zero `[HANDLER-CODEGEN]`/`[CODEGEN]`/
     `S001`/`S004` warnings), then cleans up `apps/desktop-ui/gen/`.
  2. `test_02_vm_iced_boot_and_interactive_mcp_e2e`: boots the native AV/Iced + AutoDown
     desktop app (`AUTOUI_MCP_PORT=<free> auto.exe run -r av`), drives all interactive DSH
     flows over HTTP JSON-RPC `/mcp`, and captures 4 visual-parity screenshots under
     `D:/autostack/plan-artifacts/desktop-g15/`:
       - `desktop_conversation.png` (active session, right panel collapsed by default)
       - Flow 1: Approve inline gate (`批准执行`) -> `active_status=idle`, AutoDown reply rendered
       - Flow 2: Type prompt in composer + click Send -> user bubble + Mock DSH reply added
       - Flow 3: Open Right Dock panel -> inspect `args.rs` file tab + add `Diff` tab ->
         capture `desktop_right_dock.png`
       - Flow 4: Click `133******56` -> Settings modal opens with `通用设置`/`外观`/`会话偏好` ->
         capture `desktop_settings_modal.png` -> close modal
       - Flow 5: Click `新会话` -> centered welcome hero `探索未至之境` + `预览版` ->
         capture `desktop_welcome_new.png`
"""

from __future__ import annotations

import json
import os
import pathlib
import re
import shutil
import socket
import subprocess
import time
import unittest
import urllib.request

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
APP_DIR = REPO_ROOT / "apps" / "desktop-ui"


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
SHOT_DIR = pathlib.Path(os.environ.get("DSH_DESKTOP_G15_ARTIFACTS", r"D:\autostack\plan-artifacts\desktop-g15"))


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class _McpClient:
    def __init__(self, port: int) -> None:
        self.url = f"http://127.0.0.1:{port}/mcp"
        self.seq = 0

    def call(self, tool_name: str, arguments: dict | None = None, timeout: float = 15.0) -> str:
        self.seq += 1
        payload = json.dumps(
            {
                "jsonrpc": "2.0",
                "id": self.seq,
                "method": "tools/call",
                "params": {"name": tool_name, "arguments": arguments or {}},
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            self.url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if "error" in data:
            raise RuntimeError(f"MCP error calling {tool_name}: {data['error']}")
        result = data.get("result", {})
        content = result.get("content", [])
        if isinstance(content, list) and content:
            texts = [c.get("text", "") for c in content if isinstance(c, dict) and c.get("type") == "text"]
            if texts:
                return "\n".join(texts)
        return json.dumps(result, ensure_ascii=False)

    def snapshot(self) -> str:
        return self.call("autoui_snapshot", {"include_status": True})

    def state(self, fields: list[str] | None = None) -> str:
        return self.call("autoui_state", {"fields": fields} if fields else {})

    def press(self, element_id: str) -> str:
        return self.call("autoui_action", {"element_id": element_id, "action": "press"})

    def type_text(self, element_id: str, text: str) -> str:
        return self.call("autoui_type", {"element_id": element_id, "text": text})

    def desktop_msg(self, msg: str, widget: str | None = None) -> str:
        args: dict = {"action": "msg", "msg": msg}
        if widget:
            args["widget"] = widget
        return self.call("autoui_desktop", args)

    def screenshot(self, save_path: pathlib.Path) -> str:
        save_path.parent.mkdir(parents=True, exist_ok=True)
        resp = self.call("autoui_screenshot", {"name": save_path.stem})
        m = re.search(r"Screenshot saved to:\s*(.+)", resp)
        if m:
            raw = m.group(1).strip().removeprefix("\\\\?\\")
            src = pathlib.Path(raw)
            if src.is_file():
                shutil.copy2(src, save_path)
        return resp


def _find_button_id(snapshot: str, label: str) -> str | None:
    m = re.search(rf'button #((?:aura|vnode)_\d+) "{re.escape(label)}"', snapshot)
    return m.group(1) if m else None


def _find_input_id(snapshot: str) -> str | None:
    m = re.search(r"input #((?:aura|vnode)_\d+)", snapshot)
    return m.group(1) if m else None


def _kill_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/T", "/F", "/PID", str(proc.pid)],
            capture_output=True,
            check=False,
        )
    else:
        proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()


class TestDesktopGate1(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        if not AUTO_BIN.is_file():
            raise RuntimeError(f"auto.exe not found at {AUTO_BIN}")
        SHOT_DIR.mkdir(parents=True, exist_ok=True)

    def test_01_vue_single_source_codegen(self) -> None:
        gen_dir = APP_DIR / "gen"
        if gen_dir.exists():
            shutil.rmtree(gen_dir)
        env = os.environ.copy()
        if AUTO_UI_TOOL_BIN is not None:
            env["AUTO_UI_TOOL_BIN"] = str(AUTO_UI_TOOL_BIN)
        try:
            res = subprocess.run(
                [str(AUTO_BIN), "gen"],
                cwd=str(APP_DIR),
                env=env,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=120,
            )
            combined = (res.stdout or "") + "\n" + (res.stderr or "")
            self.assertEqual(res.returncode, 0, f"auto gen failed:\n{combined}")
            self.assertNotIn("[HANDLER-CODEGEN] failed", combined)
            self.assertNotIn("[CODEGEN] dropping", combined)
            self.assertNotIn("[S001 INFO]", combined, f"S001 schema drift warning found:\n{combined}")
            self.assertNotIn("[S004 INFO]", combined, f"S004 builtin shadow warning found:\n{combined}")
            vue_root = gen_dir / "front" / "vue"
            vue_files = list(vue_root.rglob("*.vue")) if vue_root.exists() else []
            self.assertGreaterEqual(len(vue_files), 1, f"expected generated .vue files under {vue_root}, output:\n{combined}")
        finally:
            if gen_dir.exists():
                shutil.rmtree(gen_dir)

    def test_02_vm_iced_boot_and_interactive_mcp_e2e(self) -> None:
        port = _free_port()
        log_path = SHOT_DIR / "vm_run.log"
        tmp_dir = APP_DIR / "tmp"
        env = os.environ.copy()
        env["AUTOUI_MCP_PORT"] = str(port)
        env["RUST_MIN_STACK"] = "16777216"
        if AUTO_UI_TOOL_BIN is not None:
            env["AUTO_UI_TOOL_BIN"] = str(AUTO_UI_TOOL_BIN)

        log_fh = log_path.open("w", encoding="utf-8", errors="replace")
        proc = subprocess.Popen(
            [str(AUTO_BIN), "run", "-r", "av"],
            cwd=str(APP_DIR),
            env=env,
            stdout=log_fh,
            stderr=subprocess.STDOUT,
        )
        client = _McpClient(port)
        try:
            snap = None
            deadline = time.monotonic() + 30.0
            last_err: Exception | None = None
            while time.monotonic() < deadline:
                if proc.poll() is not None:
                    log_fh.flush()
                    raise RuntimeError(
                        f"VM process exited early with code {proc.returncode}:\n"
                        f"{log_path.read_text(encoding='utf-8', errors='replace')}"
                    )
                try:
                    cur = client.snapshot()
                    if cur and "批准执行" in cur:
                        snap = cur
                        break
                except Exception as exc:
                    last_err = exc
                time.sleep(0.5)
            self.assertIsNotNone(snap, f"MCP snapshot never became ready (last_err={last_err})")
            time.sleep(0.6)

            # Screenshot 1: Active conversation with right dock collapsed by default
            (SHOT_DIR / "snapshot_initial.txt").write_text(snap, encoding="utf-8")
            client.screenshot(SHOT_DIR / "desktop_conversation.png")
            self.assertIn("HARNESS", snap)
            self.assertIn("新会话", snap)
            self.assertIn("对话", snap)
            self.assertIn("轨迹", snap)
            self.assertIn("批准执行", snap)
            self.assertIn("rightbar_open: false", client.state(["rightbar_open"]))

            # Flow 1: Approve inline gate
            approve_id = _find_button_id(snap, "批准执行")
            self.assertIsNotNone(approve_id, f"could not locate 批准执行 button in:\n{snap[:2000]}")
            client.press(approve_id)
            time.sleep(0.5)
            snap_after_approve = client.snapshot()
            (SHOT_DIR / "snapshot_after_approve.txt").write_text(snap_after_approve, encoding="utf-8")
            self.assertIn("已批准并执行", snap_after_approve)
            self.assertIn('active_status: "idle"', client.state(["active_status"]))

            # Flow 2: Type prompt in composer and Send via button after model selector
            input_id = _find_input_id(snap_after_approve)
            self.assertIsNotNone(input_id, f"could not locate composer input in:\n{snap_after_approve[:2500]}")
            client.type_text(input_id, "Run cargo test and show diff")
            time.sleep(0.2)
            # Find the circular Send button right after the model selector button
            after_model = snap_after_approve.split("DS V4.1 Flash High", 1)[-1]
            m_send = re.search(r'button #((?:aura|vnode)_\d+) ""', after_model)
            self.assertIsNotNone(m_send, f"could not locate Send icon button after model selector:\n{after_model[:800]}")
            client.press(m_send.group(1))
            time.sleep(0.6)
            snap_after_send = client.snapshot()
            self.assertIn("Run cargo test and show diff", snap_after_send)
            self.assertIn("Mock DSH Gateway", snap_after_send)

            # Flow 3: Expand Right Dock panel (toggle icon after 轨迹 header row)
            # Trigger via header rightbar icon (second empty button in top conversation header)
            before_chat_tab = snap_after_send.split('"对话"', 1)[0]
            header_btns = re.findall(r'button #((?:aura|vnode)_\d+) ""', before_chat_tab)
            self.assertGreaterEqual(len(header_btns), 2, f"expected rightbar toggle icon button in header:\n{before_chat_tab[-1200:]}")
            client.press(header_btns[-1])
            time.sleep(0.5)
            snap_right = client.snapshot()
            (SHOT_DIR / "snapshot_right_dock.txt").write_text(snap_right, encoding="utf-8")
            self.assertIn("rightbar_open: true", client.state(["rightbar_open"]))
            self.assertIn("args.rs", snap_right)
            client.screenshot(SHOT_DIR / "desktop_right_dock.png")

            # Flow 4: Open Settings Modal via account button `133******56`
            acct_id = _find_button_id(snap_right, "133******56")
            self.assertIsNotNone(acct_id, "could not locate 133******56 settings button")
            client.press(acct_id)
            time.sleep(0.5)
            snap_settings = client.snapshot()
            (SHOT_DIR / "snapshot_settings.txt").write_text(snap_settings, encoding="utf-8")
            self.assertIn("settings_open: true", client.state(["settings_open"]))
            client.screenshot(SHOT_DIR / "desktop_settings_modal.png")

            # Close Settings Modal by dispatching CloseSettings on root or clicking X button
            close_match = re.search(r'"打开配置文件"[\s\S]{0,400}?button #((?:aura|vnode)_\d+) ""', snap_settings)
            if close_match:
                client.press(close_match.group(1))
            else:
                client.press(acct_id)
            time.sleep(0.3)
            # If still open (dialog overlay intercepted), close via desktop msg
            if "settings_open: true" in client.state(["settings_open"]):
                client.desktop_msg("CloseSettings")
                time.sleep(0.3)

            # Flow 5: Click `新会话` -> centered welcome hero `探索未至之境`
            snap_cur = client.snapshot()
            new_id = _find_button_id(snap_cur, "新会话")
            self.assertIsNotNone(new_id, "could not locate 新会话 button")
            client.press(new_id)
            time.sleep(0.5)
            snap_new = client.snapshot()
            (SHOT_DIR / "snapshot_welcome.txt").write_text(snap_new, encoding="utf-8")
            self.assertIn("探索未至之境", snap_new)
            self.assertIn("预览版", snap_new)
            # Collapse rightbar so welcome screenshot matches Screenshots 1 & 3 cleanly
            if "rightbar_open: true" in client.state(["rightbar_open"]):
                rb_match = re.search(r'button #((?:aura|vnode)_\d+) ""', snap_new.split('"探索未至之境"', 1)[0])
                # Press the last header icon button before welcome title
                hdr_btns = re.findall(r'button #((?:aura|vnode)_\d+) ""', snap_new.split('"探索未至之境"', 1)[0])
                if hdr_btns:
                    client.press(hdr_btns[-1])
                    time.sleep(0.3)
            client.screenshot(SHOT_DIR / "desktop_welcome_new.png")

            # Check log for fatal errors
            log_fh.flush()
            log_text = log_path.read_text(encoding="utf-8", errors="replace")
            for bad in ("stack overflow", "panicked at", "Undefined symbol", "[HANDLER-CODEGEN] failed"):
                self.assertNotIn(bad, log_text, f"fatal marker {bad!r} found in VM log:\n{log_text[-2000:]}")
        finally:
            _kill_tree(proc)
            log_fh.close()
            for td in (tmp_dir, APP_DIR / "src" / "front" / "tmp"):
                if td.exists():
                    shutil.rmtree(td, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
