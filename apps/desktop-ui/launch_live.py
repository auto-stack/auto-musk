"""One-command launcher for Auto Musk Desktop UI wired to the real native DSH engine.

Starts `dsh-cli-host --profile desktop-bridge` on a local loopback port, waits for
`/api/desktop/health`, and launches `apps/desktop-ui` via `auto.exe run -r av` with
`AUTO_HTTP_BASE` pointing at the bridge. Cleans up the bridge on exit.

Usage:
    python apps/desktop-ui/launch_live.py
    python apps/desktop-ui/launch_live.py --workspace D:/path/to/repo --model deepseek-flash
"""

from __future__ import annotations

import argparse
import os
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[1]
PREPARE_PY = REPO_ROOT / "apps" / "cli" / "host" / "prepare.py"
CLI_SCRATCH = pathlib.Path(os.environ.get("DSH_CLI_C2_ARTIFACTS", r"D:\autostack\plan-artifacts\cli-c2"))
DEFAULT_HOST_EXE = CLI_SCRATCH / "target" / "debug" / ("dsh-cli-host.exe" if os.name == "nt" else "dsh-cli-host")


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


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _wait_health(base_url: str, timeout: float = 10.0) -> None:
    deadline = time.monotonic() + timeout
    url = f"{base_url}/api/desktop/health"
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception as exc:
            last_err = exc
            time.sleep(0.15)
    raise RuntimeError(f"desktop-bridge health check timed out at {url}: {last_err}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Launch Auto Musk Desktop UI with live native DSH bridge")
    parser.add_argument("--workspace", default=str(REPO_ROOT), help="Workspace directory to inspect")
    parser.add_argument("--port", type=int, default=0, help="Loopback bridge port (0 = auto)")
    parser.add_argument("--sessions-dir", default="", help="Override DSH V4 sessions directory")
    parser.add_argument("--model", default="", help="Override default model id")
    parser.add_argument("--base-url", default="", help="Override DeepSeek Messages API base URL")
    parser.add_argument("--api-key-env", default="", help="Override API key environment variable name")
    parser.add_argument("--rebuild", action="store_true", help="Rebuild dsh-cli-host before launching")
    args = parser.parse_args()

    host_exe = pathlib.Path(os.environ.get("DSH_CLI_HOST_BIN", str(DEFAULT_HOST_EXE)))
    if args.rebuild or not host_exe.is_file():
        print(f"[launch-live] Building {host_exe} via {PREPARE_PY} ...", flush=True)
        res = subprocess.run([sys.executable, str(PREPARE_PY)], cwd=str(REPO_ROOT))
        if res.returncode != 0:
            return res.returncode

    auto_bin = _resolve_auto_bin()
    if not auto_bin.is_file():
        print(f"ERROR: auto.exe not found at {auto_bin}", file=sys.stderr)
        return 1

    port = args.port or _free_port()
    base_url = f"http://127.0.0.1:{port}"
    bridge_cmd = [
        str(host_exe),
        "--profile",
        "desktop-bridge",
        "--port",
        str(port),
        "--workspace",
        args.workspace,
    ]
    if args.sessions_dir:
        bridge_cmd.extend(["--sessions-dir", args.sessions_dir])
    if args.model:
        bridge_cmd.extend(["--model", args.model])
    if args.base_url:
        bridge_cmd.extend(["--base-url", args.base_url])
    if args.api_key_env:
        bridge_cmd.extend(["--api-key-env", args.api_key_env])

    print(f"[launch-live] Starting bridge on {base_url} (workspace={args.workspace}) ...", flush=True)
    bridge_proc = subprocess.Popen(bridge_cmd, cwd=str(args.workspace))
    try:
        _wait_health(base_url)
        env = os.environ.copy()
        env["AUTO_HTTP_BASE"] = base_url
        ui_tool = _resolve_ui_tool_bin()
        if ui_tool is not None:
            env["AUTO_UI_TOOL_BIN"] = str(ui_tool)
        print("[launch-live] Launching native AV/Iced Desktop UI ...", flush=True)
        ui_proc = subprocess.run(
            [str(auto_bin), "run", "-r", "av"],
            cwd=str(SCRIPT_DIR),
            env=env,
        )
        return ui_proc.returncode
    finally:
        bridge_proc.terminate()
        try:
            bridge_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            bridge_proc.kill()
            bridge_proc.wait(timeout=5)


if __name__ == "__main__":
    raise SystemExit(main())
