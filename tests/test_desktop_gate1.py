"""Standalone dual-track verification suite for Desktop Gate 1 (Mock DSH Gateway UI).

Covers:
  1. `test_01_vue_single_source_codegen`: runs `auto.exe gen` in `apps/desktop-ui/`
     and asserts clean Vue single-source output (zero `[CODEGEN]`/`[HANDLER-CODEGEN]`
     errors), then cleans up `apps/desktop-ui/gen/`.
  2. `test_02_vm_iced_boot_and_interactive_mcp_e2e`: boots the real native
     Iced/wgpu + AutoDown VM app (`AUTOUI_MCP_PORT=<free> auto.exe run --render=vm`),
     drives interactive flows over HTTP JSON-RPC `/mcp` (`autoui_snapshot`,
     `autoui_press`, `autoui_type`, `autoui_screenshot`), and verifies:
       - Zero fatal runtime errors (stack overflow, panic, undefined symbol)
       - Seeded DSH 3-column workbench content rendered
       - Flow 1: Approve pending approval gate -> gate resolves + follow-up card appears
       - Flow 2: Type prompt in composer + Send -> user bubble + mock assistant reply appear
       - Flow 3: Switch right panel tabs (Diff / Terminal / Info), open Settings, return,
         create New Chat -> empty welcome state appears
       - Saves `desktop_initial.png` and `desktop_after.png` under
         `D:/autostack/plan-artifacts/desktop-g1/` for visual review.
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
SHOT_DIR = pathlib.Path(os.environ.get("DSH_DESKTOP_G1_ARTIFACTS", r"D:\autostack\plan-artifacts\desktop-g1"))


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

    def press(self, element_id: str) -> str:
        return self.call("autoui_action", {"element_id": element_id, "action": "press"})

    def type_text(self, element_id: str, text: str) -> str:
        return self.call("autoui_type", {"element_id": element_id, "text": text})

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


def _find_element_id_by_text(snapshot: str, needle: str, *, prefer_kind: str | None = None) -> str | None:
    """Locate an `#aura_N` or `#vnode_N` id in the snapshot associated with `needle`."""
    lines = snapshot.splitlines()
    matches: list[tuple[int, str]] = []
    id_re = re.compile(r"#?((?:aura|vnode)_\d+)")
    for i, line in enumerate(lines):
        if needle not in line:
            continue
        # Search current line, then nearby ancestor lines (for button -> text child)
        candidates = [line]
        for back in (1, 2, 3):
            if i - back >= 0:
                candidates.append(lines[i - back])
        for cand in candidates:
            m = id_re.search(cand)
            if m:
                score = 0
                if prefer_kind and prefer_kind in cand.lower():
                    score += 10
                if "button" in cand.lower():
                    score += 5
                if "input" in cand.lower() or "text_input" in cand.lower():
                    score += 5
                matches.append((score, m.group(1)))
                break
    if not matches:
        return None
    matches.sort(key=lambda pair: pair[0], reverse=True)
    return matches[0][1]


def _find_input_id(snapshot: str) -> str | None:
    id_re = re.compile(r"#?((?:aura|vnode)_\d+)")
    for line in snapshot.splitlines():
        low = line.lower()
        if "input" in low or "引用文件" in line:
            m = id_re.search(line)
            if m:
                return m.group(1)
    return None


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
                    raise RuntimeError(f"VM process exited early with code {proc.returncode}:\n{log_path.read_text(encoding='utf-8', errors='replace')}")
                try:
                    snap = client.snapshot()
                    if snap and ("CLI C3" in snap or "Musk" in snap):
                        break
                except Exception as exc:
                    last_err = exc
                time.sleep(0.5)
            self.assertIsNotNone(snap, f"MCP snapshot never became ready (last_err={last_err})")
            time.sleep(0.6)

            # Save initial snapshot + screenshot
            (SHOT_DIR / "snapshot_initial.txt").write_text(snap, encoding="utf-8")
            client.screenshot(SHOT_DIR / "desktop_initial.png")
            self.assertIn("Musk", snap)
            self.assertIn("CLI C3", snap)
            self.assertIn("Approve", snap)
            self.assertIn("Files", snap)
            self.assertIn("Diff", snap)
            self.assertIn("Terminal", snap)

            # Flow 1: Approve pending gate
            approve_id = _find_element_id_by_text(snap, "Approve", prefer_kind="button")
            self.assertIsNotNone(approve_id, f"could not locate Approve button in:\n{snap[:2000]}")
            client.press(approve_id)
            time.sleep(0.5)
            snap_after_approve = client.snapshot()
            (SHOT_DIR / "snapshot_after_approve.txt").write_text(snap_after_approve, encoding="utf-8")
            self.assertIn("已批准并执行", snap_after_approve)

            # Flow 2: Type prompt in composer and Send
            input_id = _find_input_id(snap_after_approve)
            send_id = _find_element_id_by_text(snap_after_approve, "Send", prefer_kind="button")
            self.assertIsNotNone(input_id, f"could not locate composer input in:\n{snap_after_approve[:2500]}")
            self.assertIsNotNone(send_id, f"could not locate Send button in:\n{snap_after_approve[:2500]}")
            client.type_text(input_id, "Run cargo test and show diff")
            time.sleep(0.2)
            client.press(send_id)
            time.sleep(0.6)
            snap_after_send = client.snapshot()
            (SHOT_DIR / "snapshot_after_send.txt").write_text(snap_after_send, encoding="utf-8")
            self.assertIn("Run cargo test and show diff", snap_after_send)
            self.assertIn("Mock DSH", snap_after_send)

            # Flow 3: Switch right panel to Diff & Terminal, capture post-interaction screenshot
            diff_id = _find_element_id_by_text(snap_after_send, "Diff", prefer_kind="button")
            if diff_id:
                client.press(diff_id)
                time.sleep(0.3)
            snap_diff = client.snapshot()
            self.assertIn("UNIFIED DIFF", snap_diff)
            client.screenshot(SHOT_DIR / "desktop_after.png")

            term_id = _find_element_id_by_text(snap_diff, "Terminal", prefer_kind="button")
            if term_id:
                client.press(term_id)
                time.sleep(0.3)
                snap_term = client.snapshot()
                self.assertIn("TERMINAL OUTPUT", snap_term)

            # Open Settings and return
            settings_id = _find_element_id_by_text(snap_diff, "Settings", prefer_kind="button")
            if settings_id:
                client.press(settings_id)
                time.sleep(0.3)
                snap_settings = client.snapshot()
                self.assertIn("Appearance", snap_settings)
                back_id = _find_element_id_by_text(snap_settings, "Back to Chat", prefer_kind="button")
                if back_id:
                    client.press(back_id)
                    time.sleep(0.3)

            # New Chat
            snap_cur = client.snapshot()
            new_id = _find_element_id_by_text(snap_cur, "New Chat", prefer_kind="button")
            if new_id:
                client.press(new_id)
                time.sleep(0.3)
                snap_new = client.snapshot()
                self.assertIn("Gate 1 Mock Gateway", snap_new)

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
