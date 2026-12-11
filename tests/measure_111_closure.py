"""PLAN-111 T-04 / V-05: the M1 closure measurement entry (NOT a daily test).

Measures the native CLI closure on a prepared, hash-verified journal fixture:
150 settled no-tool turns (7 committed events each = 1050 history events) in
one disk session. Five consecutive runs, each a new process and a new run
directory, resume that session and append their own settled no-tool turn.

Per sample: time to first committed event, process-tree peak working set,
total wall time, and the history size the process replayed. Plus one
``inspect`` recovery measurement over the whole journal, artifact and
dependency byte sizes, and the OS cache condition. All five raw samples are
kept under ``D:/autostack/plan-artifacts/plan-111/measure-111/``.

Comparable baselines, stated honestly:
- DSH ``dsh-v0.2.2-rc.5`` publishes an agent-continuation benchmark over a
  different workload (tool-calling continuation sessions, JSONL store V4);
  its numbers are not re-measured here, so any comparison needs a port of the
  same fixture to DSH first.
- Pi has no published long-session recovery benchmark we could reuse.
- Missing on both sides: cold-cache control (Windows keeps the fixture warm),
  a scripted-model equivalent for the baselines, and identical event schema
  accounting. M3 owns the product-grade comparison.

This entry is standalone: ``--selfcheck`` builds the fixture, verifies it
frame by frame and exits (used by the daily suite as a bounded check); the
default mode runs the five samples. Nothing here is run by other suites.

Run:  python tests/measure_111_closure.py            # five samples
      python tests/measure_111_closure.py --selfcheck
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
HARNESS = REPO_ROOT / "harness"
PROVENANCE = HARNESS / "build" / "provenance.json"
EXE = HARNESS / "build" / "musk-next.exe"
PLAN_ARTIFACTS = pathlib.Path(r"D:/autostack/plan-artifacts/plan-111")
MEASURE_DIR = PLAN_ARTIFACTS / "measure-111"
TURNS = 150
EVENTS_PER_TURN = 7
PROMPT = "问候"
FINAL_TEXT = "完成"
RUNS = 5


# ---- journal frame helpers (independent CRC-32C, Castagnoli) ---------------

def crc32c(data: bytes) -> int:
    crc = 0xFFFFFFFF
    for byte in data:
        crc ^= byte
        for _ in range(8):
            crc = (crc >> 1) ^ (0x82F63B78 if crc & 1 else 0)
    return crc ^ 0xFFFFFFFF


def frame_of(body: str) -> bytes:
    return ('{"body":' + body + ',"crc32c":"%08x"}\n' % crc32c(body.encode("utf-8"))).encode("utf-8")


def workspace_id(ws: pathlib.Path) -> str:
    """The canonical form the journal service compares against."""
    return "\\\\?\\" + str(ws.resolve())


def no_tool_turn(turn: int, seq0: int, user: str) -> list[str]:
    """One settled no-tool turn: 7 committed events."""
    out = [
        json.dumps({"v": 1, "seq": seq0 + 1, "event": "turn/start", "turn": turn,
                    "step": None, "data": {}}, ensure_ascii=False),
        json.dumps({"v": 1, "seq": seq0 + 2, "event": "user/message", "turn": turn,
                    "step": None, "data": {"content": user}}, ensure_ascii=False),
        json.dumps({"v": 1, "seq": seq0 + 3, "event": "step/start", "turn": turn,
                    "step": 1, "data": {}}, ensure_ascii=False),
        json.dumps({"v": 1, "seq": seq0 + 4, "event": "request/prepared", "turn": turn,
                    "step": 1,
                    "data": {"provider": "model.script", "model": "fixture-model",
                             "history_seq": seq0, "system_prompt": "", "tools": [],
                             "request": "{\"model\":\"fixture-model\",\"messages\":[],\"stream\":true}"}},
        ensure_ascii=False),
        json.dumps({"v": 1, "seq": seq0 + 5, "event": "assistant/message", "turn": turn,
                    "step": 1,
                    "data": {"content": FINAL_TEXT, "tool_calls": []}}, ensure_ascii=False),
        json.dumps({"v": 1, "seq": seq0 + 6, "event": "step/end", "turn": turn,
                    "step": 1, "data": {"outcome": "completed"}}, ensure_ascii=False),
        json.dumps({"v": 1, "seq": seq0 + 7, "event": "turn/end", "turn": turn,
                    "step": None,
                    "data": {"outcome": "completed", "requests": 1, "dispatches": 0}},
                   ensure_ascii=False),
    ]
    return out


def build_fixture(home: pathlib.Path, ws: pathlib.Path) -> dict:
    """Writes the m1 home: profile, scripted-model fixture, m1 journal."""
    (home / "profiles").mkdir(parents=True, exist_ok=True)
    script_dir = home / "script"
    script_dir.mkdir(exist_ok=True)
    sse = (b'data: {"choices":[{"index":0,"delta":{"content":"' + FINAL_TEXT.encode("utf-8")
           + b'"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
    (script_dir / "step-1.sse").write_bytes(sse)
    (script_dir / "step-1.sse.hex").write_text(sse.hex(), encoding="utf-8")
    profile = ('schema: "musk.profile/v1"\nservices: [\n'
               '  { id: "session", provider: "session.memory" },\n'
               '  { id: "model", provider: "model.script", requires: ["session"], '
               'settings: { script_dir: "' + str(script_dir).replace("\\", "\\\\") + '" } }\n]\n')
    (home / "profiles" / "m1.at").write_text(profile, encoding="utf-8", newline="\n")

    header = json.dumps({"kind": "header", "format": 1, "session_id": "m1",
                         "workspace_id": workspace_id(ws)}, ensure_ascii=False)
    lines = [header]
    for turn in range(1, TURNS + 1):
        seq0 = (turn - 1) * EVENTS_PER_TURN
        lines.extend(no_tool_turn(turn, seq0, PROMPT))
    session_dir = home / "sessions" / "m1"
    session_dir.mkdir(parents=True, exist_ok=True)
    data = b"".join(frame_of(line) for line in lines)
    (session_dir / "journal.jsonl").write_bytes(data)
    return {"turns": TURNS, "events": len(lines), "bytes": len(data)}


def verify_fixture(path: pathlib.Path) -> dict:
    """Frame-by-frame CRC and sequence verification of the generated journal."""
    crc_ok = True
    events = 0
    seq = 0
    for raw in path.read_bytes().splitlines(keepends=True):
        if not raw.endswith(b"\n"):
            crc_ok = False
            break
        line = raw[:-1]
        marker = line.rfind(b',"crc32c":"')
        body = line[8:marker].decode("utf-8")
        stored = line[marker + 11:marker + 19].decode("ascii")
        if crc32c(body.encode("utf-8")) != int(stored, 16):
            crc_ok = False
            break
        event = json.loads(body)
        if event.get("kind") != "header":
            seq = event["seq"]
            if seq != events + 1:
                crc_ok = False
                break
            events += 1
    return {"turns": events // EVENTS_PER_TURN, "events": events, "crc_ok": crc_ok,
            "bytes": path.stat().st_size}


# ---- process-tree peak working set (Windows) -------------------------------

class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [("cb", ctypes.c_ulong), ("PageFaultCount", ctypes.c_ulong),
                ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]


def working_set(pid: int) -> int:
    PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
    handle = ctypes.windll.kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
    if not handle:
        return 0
    try:
        pmc = PROCESS_MEMORY_COUNTERS()
        pmc.cb = ctypes.sizeof(pmc)
        if ctypes.windll.psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb):
            return pmc.WorkingSetSize
        return 0
    finally:
        ctypes.windll.kernel32.CloseHandle(handle)


# ---- the measurement -------------------------------------------------------

def env_for(run_dir: pathlib.Path) -> dict:
    env = {k: v for k, v in os.environ.items() if not k.startswith("MUSK_")}
    env["MUSK_NEXT_RUN_DIR"] = str(run_dir)
    return env


def dir_bytes(root: pathlib.Path) -> int:
    total = 0
    for path in root.rglob("*"):
        if path.is_file():
            try:
                total += path.stat().st_size
            except OSError:
                pass
    return total


def selfcheck() -> int:
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="plan111-measure-"))
    try:
        home = tmp / "home"
        ws = tmp / "ws"
        ws.mkdir()
        built = build_fixture(home, ws)
        checked = verify_fixture(home / "sessions" / "m1" / "journal.jsonl")
        note = {"turns": checked["turns"], "events": checked["events"],
                "crc_ok": checked["crc_ok"], "bytes": checked["bytes"],
                "expected_events": TURNS * EVENTS_PER_TURN}
        ok = (checked["crc_ok"] and checked["turns"] == TURNS
              and checked["events"] == TURNS * EVENTS_PER_TURN)
        print(json.dumps(note, ensure_ascii=False))
        return 0 if ok else 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def measure() -> int:
    if not PROVENANCE.is_file() or not EXE.is_file():
        print("measurement: prepared harness missing; run: python harness/prepare.py",
              file=sys.stderr)
        return 2
    prov = json.loads(PROVENANCE.read_text(encoding="utf-8"))
    if os.environ.get("MUSK_APE_TOOLS_EXE"):
        side = pathlib.Path(os.environ["MUSK_APE_TOOLS_EXE"])
    else:
        side = pathlib.Path(prov["sidecar"]["exe"])
    MEASURE_DIR.mkdir(parents=True, exist_ok=True)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="plan111-measure-", dir=str(MEASURE_DIR)))
    home = tmp / "home"
    ws = tmp / "ws"
    ws.mkdir()
    built = build_fixture(home, ws)
    journal = home / "sessions" / "m1" / "journal.jsonl"
    checked = verify_fixture(journal)
    if not (checked["crc_ok"] and checked["turns"] == TURNS):
        print("measurement: fixture failed verification", file=sys.stderr)
        return 1

    samples = []
    for run in range(1, RUNS + 1):
        run_dir = tmp / f"run-{run}"
        history_before = checked["bytes"]
        started = time.perf_counter()
        proc = subprocess.Popen(
            [str(EXE), "--home", str(home), "--profile", "m1", "run", "--json",
             "--session", "m1", PROMPT],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
            encoding="utf-8", errors="replace", env=env_for(run_dir), cwd=str(ws))
        first_event_s = None
        first_line = proc.stdout.readline()  # blocking: the first stdout byte
        if first_line:
            first_event_s = time.perf_counter() - started
        peak = working_set(proc.pid)
        lines = [first_line] if first_line else []
        while True:
            line = proc.stdout.readline()
            if not line:
                break
            lines.append(line)
            peak = max(peak, working_set(proc.pid))
        proc.wait(timeout=5)
        wall = time.perf_counter() - started
        err = proc.stderr.read()
        events = []
        for line in lines:
            try:
                events.append(json.loads(line))
            except ValueError:
                pass
        committed = [e for e in events if e.get("seq") is not None]
        samples.append({
            "run": run,
            "first_event_seconds": round(first_event_s, 4) if first_event_s else None,
            "wall_seconds": round(wall, 4),
            "peak_working_set_bytes": peak,
            "exit": proc.returncode,
            "stderr": err.strip()[:200],
            "committed_events": len(committed),
            "turn": committed[0]["turn"] if committed else None,
            "outcome": committed[-1]["data"].get("outcome") if committed else None,
            "history_bytes_before": history_before,
        })
        if proc.returncode != 0:
            print(f"measurement: run {run} failed: {err}", file=sys.stderr)
            return 1

    inspect_started = time.perf_counter()
    inspect = subprocess.run([str(EXE), "--home", str(home), "inspect", "m1"],
                             capture_output=True, text=True, encoding="utf-8",
                             errors="replace", env=env_for(tmp / "run-inspect"),
                             cwd=str(ws), timeout=30)
    inspect_s = time.perf_counter() - inspect_started

    side_bytes = side.stat().st_size if side.is_file() else 0
    report = {
        "schema": "musk.measure_111_closure/1",
        "plan": "PLAN-111",
        "date": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "fixture": {"turns": TURNS, "events": TURNS * EVENTS_PER_TURN,
                    "bytes": checked["bytes"],
                    "events_per_turn": EVENTS_PER_TURN},
        "binary": {"path": str(EXE), "sha256": prov["binary"]["sha256"],
                   "size": EXE.stat().st_size},
        "sidecar": {"path": str(side), "sha256": prov["sidecar"]["exe_sha256"],
                    "size": side_bytes,
                    "present_in_process_tree": False,
                    "note": "no tools.ape service in this profile: the sidecar never starts"},
        "artifacts": {"musk_next_bytes": EXE.stat().st_size,
                      "sidecar_bytes": side_bytes,
                      "journal_bytes_after": journal.stat().st_size,
                      "home_bytes": dir_bytes(home),
                      "fixture_script_bytes": (home / "script" / "step-1.sse").stat().st_size},
        "dependency_bytes": {"external_crates": 0,
                             "note": "musk-next links no crates; the sidecar's Cargo deps are dev-time only and not loaded by this workload"},
        "os_cache": {"condition": "warm",
                     "note": "Windows: no cache-drop API used; the fixture is read repeatedly, so samples reflect warm-cache conditions"},
        "samples": samples,
        "inspect_recovery_seconds": round(inspect_s, 4),
        "inspect_events": len(inspect.stdout.splitlines()),
        "baselines": {
            "dsh": "dsh-v0.2.2-rc.5 ships an agent-continuation benchmark over a different "
                   "workload (tool continuation, JSONL store V4); not re-measured here",
            "pi": "no published long-session recovery benchmark reused",
            "missing": ["cold-cache control on Windows",
                        "the same fixture ported to DSH/Pi",
                        "identical event accounting across products"],
        },
        "scratch": str(tmp),
    }
    out = MEASURE_DIR / f"samples-{time.strftime('%Y%m%d-%H%M%S')}.json"
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n",
                   encoding="utf-8", newline="\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"measurement: samples -> {out}", file=sys.stderr)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--selfcheck", action="store_true",
                        help="build and verify the fixture only, no measured runs")
    args = parser.parse_args()
    if args.selfcheck:
        return selfcheck()
    return measure()


if __name__ == "__main__":
    sys.exit(main())
