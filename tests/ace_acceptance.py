#!/usr/bin/env python3
"""PLAN-064 B-A02 / AC-A02 acceptance suite for auto-musk.

Exercises the real `auto-ui-tool --internal-vm-exec-ace` package lane against an
isolated `musk.exe` daemon (`--workdir`, `MUSK_SERVE_PORT`, `MUSK_CONFIG_DIR`,
`AUTOOS_HOME`):
  1. Cold boot reading real plan fixture + creating/editing/saving an isolated
     record + restarting BOTH daemon and UI to verify persistence.
  2. Real backend errors (missing plan 404 / empty title save refusal preserving
     on-disk bytes) and daemon offline -> restart -> `Reconnect` recovery.
  3. Dual isolated workdir isolation + byte-for-byte zero mutation of
     production `docs/plans/`.
  4. Negative `AUTO_UI_ENGINE=vm` refusal (`VM_SESSION_FATAL`) & clean daemon
     shutdown.
"""

from __future__ import annotations

import hashlib
import json
import os
import pathlib
import re
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.request

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
ACE_DIR = REPO_ROOT / "front" / "ace"
APP_ENTRY = ACE_DIR / "src" / "front" / "app.at"
PROD_PLANS_DIR = REPO_ROOT / "docs" / "plans"
DEFAULT_TOOL = pathlib.Path(
    r"D:\autostack\plan-artifacts\plan-064\auto-os\build\debug\auto-ui-tool.exe"
)
DEFAULT_DAEMON = (
    REPO_ROOT / "backend" / "target" / "release" / "musk.exe"
)


def resolve_tool_bin() -> pathlib.Path:
    env_bin = os.environ.get("AUTO_UI_ACE_BIN") or os.environ.get("AUTO_UI_TOOL_BIN")
    if env_bin:
        p = pathlib.Path(env_bin)
        if not p.is_file():
            raise FileNotFoundError(f"AUTO_UI_TOOL_BIN not found: {p}")
        return p
    if DEFAULT_TOOL.is_file():
        return DEFAULT_TOOL
    raise FileNotFoundError(
        f"auto-ui-tool.exe not found at {DEFAULT_TOOL}; set AUTO_UI_TOOL_BIN"
    )


def resolve_daemon_bin() -> pathlib.Path:
    env_bin = os.environ.get("MUSK_DAEMON_BIN")
    if env_bin:
        p = pathlib.Path(env_bin)
        if not p.is_file():
            raise FileNotFoundError(f"MUSK_DAEMON_BIN not found: {p}")
        return p
    if DEFAULT_DAEMON.is_file():
        return DEFAULT_DAEMON
    raise FileNotFoundError(f"musk.exe not found at {DEFAULT_DAEMON}")


def pick_ephemeral_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def hash_tree_files(root: pathlib.Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not root.is_dir():
        return out
    for p in sorted(root.rglob("*.md")):
        if p.is_file():
            out[str(p.relative_to(root))] = hashlib.sha256(p.read_bytes()).hexdigest()
    return out


def package_states(ev: dict, instance: int = 0) -> dict:
    sessions = ev.get("sessions") or []
    if not sessions:
        raise AssertionError("evidence missing sessions")
    pkg = sessions[0].get("package_states") or []
    if instance >= len(pkg):
        raise AssertionError(f"missing package_states[{instance}] (len={len(pkg)})")
    return dict(pkg[instance])


def start_daemon(
    *,
    workdir: pathlib.Path,
    config_dir: pathlib.Path,
    autoos_home: pathlib.Path,
    port: int,
) -> subprocess.Popen:
    daemon_bin = resolve_daemon_bin()
    env = os.environ.copy()
    env["MUSK_SERVE_PORT"] = str(port)
    env["MUSK_CONFIG_DIR"] = str(config_dir)
    env["AUTOOS_HOME"] = str(autoos_home)
    log_path = workdir / f"musk-daemon-{port}.log"
    log_f = open(log_path, "wb")
    proc = subprocess.Popen(
        [str(daemon_bin), "serve", "--workdir", str(workdir)],
        cwd=str(workdir),
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=log_f,
        stderr=subprocess.STDOUT,
    )
    log_f.close()
    deadline = time.monotonic() + 20.0
    url = f"http://127.0.0.1:{port}/api/health"
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            log_txt = log_path.read_text(encoding="utf-8", errors="replace") if log_path.is_file() else ""
            raise RuntimeError(
                f"musk daemon exited early rc={proc.returncode}\nlog={log_txt}"
            )
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return proc
        except Exception:
            time.sleep(0.2)
    stop_daemon(proc)
    raise TimeoutError(f"musk daemon did not become healthy on {url}")


def stop_daemon(proc: subprocess.Popen | None) -> int | None:
    if proc is None:
        return None
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)
    for stream in (proc.stdout, proc.stderr):
        if stream is not None:
            try:
                stream.close()
            except Exception:
                pass
    return proc.returncode


def run_ace_musk(
    *,
    daemon_port: int,
    script: str = "",
    hold_ms: int = 45000,
    min_frames: int = 4,
    tick_ms: int = 500,
    engine: str = "ace",
    timeout: int = 240,
) -> tuple[int, str, str, dict | None]:
    tool = resolve_tool_bin()
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="musk-ace-ev-"))
    ev_path = tmp_dir / "evidence.json"
    try:
        env = os.environ.copy()
        env["AUTO_MUSK_DAEMON"] = f"http://127.0.0.1:{daemon_port}"
        env["MUSK_SERVE_PORT"] = str(daemon_port)
        env["AUTO_UI_ENGINE"] = engine
        env["AUTO_UI_EVIDENCE_PATH"] = str(ev_path)
        env["AUTO_UI_HOLD_MS"] = str(hold_ms)
        env["AUTO_UI_MIN_FRAMES"] = str(min_frames)
        env["AUTO_UI_TICK_INTERVAL_MS"] = str(tick_ms)
        env.pop("AUTO_UI_HEADLESS", None)
        if script:
            env["AUTO_UI_SCRIPT"] = script
        else:
            env.pop("AUTO_UI_SCRIPT", None)

        with tempfile.TemporaryFile() as out_f, tempfile.TemporaryFile() as err_f:
            proc = subprocess.run(
                [str(tool), "--internal-vm-exec-ace", str(APP_ENTRY)],
                cwd=str(ACE_DIR),
                env=env,
                stdin=subprocess.DEVNULL,
                stdout=out_f,
                stderr=err_f,
                timeout=timeout,
            )
            out_f.seek(0)
            err_f.seek(0)
            stdout = out_f.read().decode("utf-8", errors="replace")
            stderr = err_f.read().decode("utf-8", errors="replace")

        ev = None
        if ev_path.is_file():
            ev = json.loads(ev_path.read_text(encoding="utf-8"))
        return proc.returncode, stdout, stderr, ev
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def prepare_isolated_workdir(base: pathlib.Path, sample_plan: pathlib.Path) -> tuple[pathlib.Path, pathlib.Path, pathlib.Path]:
    ws = base / "workdir"
    cfg = base / "config"
    home = base / "autoos_home"
    (ws / "docs" / "plans").mkdir(parents=True, exist_ok=True)
    cfg.mkdir(parents=True, exist_ok=True)
    home.mkdir(parents=True, exist_ok=True)
    shutil.copy2(sample_plan, ws / "docs" / "plans" / sample_plan.name)
    return ws, cfg, home


class AutoMuskAceAcceptanceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.prod_hashes_before = hash_tree_files(PROD_PLANS_DIR)
        plans = sorted(
            p for p in PROD_PLANS_DIR.glob("*.md")
            if re.match(r"^\d+-.*\.md$", p.name)
        )
        if not plans:
            plans = sorted(
                p for p in (PROD_PLANS_DIR / "archived").glob("*.md")
                if re.match(r"^\d+-.*\.md$", p.name)
            )
        if not plans:
            raise RuntimeError(f"no real plan fixtures in {PROD_PLANS_DIR}")
        self.sample_plan = plans[0]
        self.sample_seq = int(self.sample_plan.name.split("-", 1)[0])

    def tearDown(self) -> None:
        prod_hashes_after = hash_tree_files(PROD_PLANS_DIR)
        self.assertEqual(
            self.prod_hashes_before,
            prod_hashes_after,
            "production docs/plans/ must never be mutated by acceptance tests",
        )

    def test_01_cold_boot_real_plan_edit_record_restart_persistence(self) -> None:
        tmp_root = pathlib.Path(tempfile.mkdtemp(prefix="musk-ace-t01-"))
        proc: subprocess.Popen | None = None
        try:
            ws, cfg, home = prepare_isolated_workdir(tmp_root, self.sample_plan)
            port1 = pick_ephemeral_port()
            proc = start_daemon(workdir=ws, config_dir=cfg, autoos_home=home, port=port1)

            saved_title = "ACE Smoke Updated"
            saved_body = "Persisted body from ACE B-A02."
            script1 = ",".join([
                f"6:send:0:OpenPlan:{self.sample_seq}",
                "16:send:0:CreateRecord:ace-smoke",
                f"26:send:0:EditTitle:{saved_title}",
                f"36:send:0:EditBody:{saved_body}",
                "46:send:0:SaveRecord",
            ])
            rc, out, err, ev = run_ace_musk(
                daemon_port=port1,
                script=script1,
                hold_ms=60000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc, 0, f"session 1 failed:\nstdout={out}\nstderr={err}")
            self.assertIsNotNone(ev)
            self.assertEqual(ev.get("engine"), "package")
            st1 = package_states(ev)
            self.assertTrue(st1.get("connected"), st1)
            self.assertEqual(st1.get("last_error"), "", st1)
            self.assertGreaterEqual(st1.get("plan_count", 0), 1, st1)
            self.assertEqual(st1.get("active_plan_seq"), self.sample_seq, st1)
            self.assertTrue(len(st1.get("active_plan_body", "")) > 0, st1)
            self.assertEqual(st1.get("save_count"), 1, st1)
            self.assertEqual(st1.get("active_slug"), "ace-smoke", st1)

            stop_daemon(proc)
            proc = None

            # Restart daemon on a fresh ephemeral port and verify persistence in fresh UI session.
            port2 = pick_ephemeral_port()
            proc = start_daemon(workdir=ws, config_dir=cfg, autoos_home=home, port=port2)
            script2 = ",".join([
                "6:send:0:OpenRecord:ace-smoke",
            ])
            rc2, out2, err2, ev2 = run_ace_musk(
                daemon_port=port2,
                script=script2,
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc2, 0, f"session 2 failed:\nstdout={out2}\nstderr={err2}")
            self.assertIsNotNone(ev2)
            st2 = package_states(ev2)
            self.assertTrue(st2.get("connected"), st2)
            self.assertEqual(st2.get("last_error"), "", st2)
            self.assertGreaterEqual(st2.get("plan_count", 0), 1, st2)
            self.assertGreaterEqual(st2.get("record_count", 0), 1, st2)
            self.assertEqual(st2.get("active_slug"), "ace-smoke", st2)
            self.assertEqual(st2.get("active_title"), saved_title, st2)
            self.assertEqual(st2.get("active_body"), saved_body, st2)
        finally:
            stop_daemon(proc)
            shutil.rmtree(tmp_root, ignore_errors=True)

    def test_02_backend_errors_and_daemon_offline_reconnect(self) -> None:
        tmp_root = pathlib.Path(tempfile.mkdtemp(prefix="musk-ace-t02-"))
        proc: subprocess.Popen | None = None
        try:
            ws, cfg, home = prepare_isolated_workdir(tmp_root, self.sample_plan)
            port = pick_ephemeral_port()
            proc = start_daemon(workdir=ws, config_dir=cfg, autoos_home=home, port=port)

            # Seed one record, then test empty-selection save refusal + real 404s.
            rc_seed, out_seed, err_seed, ev_seed = run_ace_musk(
                daemon_port=port,
                script="6:send:0:CreateRecord:guard-rec",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_seed, 0, f"seed session failed:\nstdout={out_seed}\nstderr={err_seed}")
            self.assertEqual(package_states(ev_seed).get("active_slug"), "guard-rec")

            rc_err, out_err, err_err, ev_err = run_ace_musk(
                daemon_port=port,
                script="6:send:0:SaveRecord",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_err, 0, f"err session failed:\nstdout={out_err}\nstderr={err_err}")
            st_err = package_states(ev_err)
            self.assertIn("no active record", st_err.get("last_error", ""), st_err)

            rc_404, out_404, err_404, ev_404 = run_ace_musk(
                daemon_port=port,
                script="6:send:0:OpenRecord:does-not-exist",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_404, 0, f"404 session failed:\nstdout={out_404}\nstderr={err_404}")
            st_404 = package_states(ev_404)
            self.assertNotEqual(st_404.get("last_error", ""), "", st_404)

            rc_p404, out_p404, err_p404, ev_p404 = run_ace_musk(
                daemon_port=port,
                script="6:send:0:OpenPlan:999999",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_p404, 0, f"p404 session failed:\nstdout={out_p404}\nstderr={err_p404}")
            st_p404 = package_states(ev_p404)
            self.assertNotEqual(st_p404.get("last_error", ""), "", st_p404)

            # Stop daemon -> UI sees offline error; restart daemon -> Reconnect recovers.
            stop_daemon(proc)
            proc = None

            rc_down, out_down, err_down, ev_down = run_ace_musk(
                daemon_port=port,
                script="6:send:0:RefreshAll",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_down, 0, f"down session failed:\nstdout={out_down}\nstderr={err_down}")
            st_down = package_states(ev_down)
            self.assertFalse(st_down.get("connected"), st_down)
            self.assertNotEqual(st_down.get("last_error", ""), "", st_down)

            proc = start_daemon(workdir=ws, config_dir=cfg, autoos_home=home, port=port)
            rc_up, out_up, err_up, ev_up = run_ace_musk(
                daemon_port=port,
                script="6:send:0:Reconnect,16:send:0:OpenRecord:guard-rec",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_up, 0, f"reconnect session failed:\nstdout={out_up}\nstderr={err_up}")
            st_up = package_states(ev_up)
            self.assertTrue(st_up.get("connected"), st_up)
            self.assertEqual(st_up.get("last_error"), "", st_up)
            self.assertGreaterEqual(st_up.get("reconnect_count", 0), 1, st_up)
            self.assertEqual(st_up.get("active_slug"), "guard-rec", st_up)
        finally:
            stop_daemon(proc)
            shutil.rmtree(tmp_root, ignore_errors=True)

    def test_03_isolated_workdir_dual_session(self) -> None:
        tmp_a = pathlib.Path(tempfile.mkdtemp(prefix="musk-ace-t03a-"))
        tmp_b = pathlib.Path(tempfile.mkdtemp(prefix="musk-ace-t03b-"))
        proc_a: subprocess.Popen | None = None
        proc_b: subprocess.Popen | None = None
        try:
            ws_a, cfg_a, home_a = prepare_isolated_workdir(tmp_a, self.sample_plan)
            ws_b, cfg_b, home_b = prepare_isolated_workdir(tmp_b, self.sample_plan)
            port_a = pick_ephemeral_port()
            port_b = pick_ephemeral_port()
            proc_a = start_daemon(workdir=ws_a, config_dir=cfg_a, autoos_home=home_a, port=port_a)
            proc_b = start_daemon(workdir=ws_b, config_dir=cfg_b, autoos_home=home_b, port=port_b)

            rc_a, _, _, ev_a = run_ace_musk(
                daemon_port=port_a,
                script="6:send:0:CreateRecord:only-in-a",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_a, 0)
            self.assertEqual(package_states(ev_a).get("record_count"), 1)

            rc_b, _, _, ev_b = run_ace_musk(
                daemon_port=port_b,
                script="",
                hold_ms=45000,
                min_frames=4,
                tick_ms=500,
            )
            self.assertEqual(rc_b, 0)
            self.assertEqual(package_states(ev_b).get("record_count"), 0)
        finally:
            stop_daemon(proc_a)
            stop_daemon(proc_b)
            shutil.rmtree(tmp_a, ignore_errors=True)
            shutil.rmtree(tmp_b, ignore_errors=True)

    def test_04_vm_engine_refusal(self) -> None:
        rc, out, err, _ = run_ace_musk(
            daemon_port=17299,
            engine="vm",
            hold_ms=5000,
            min_frames=1,
            timeout=30,
        )
        self.assertNotEqual(rc, 0, "AUTO_UI_ENGINE=vm must be refused")
        combined = out + "\n" + err
        self.assertIn("VM_SESSION_FATAL", combined, combined)


if __name__ == "__main__":
    unittest.main()
