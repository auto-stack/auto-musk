#!/usr/bin/env python3
"""PLAN-108..111 explicit preparation entry for the `musk-next` native harness.

This is the build stage, not a daily test: it runs the Auto -> Rust generator,
cold-links the binary and binds every input/output identity in
``build/provenance.json``. Test bodies only consume the prepared artifacts and
refuse to run when they are missing or stale.

Steps (Windows):
  1. ``auto rust src/main.at`` (project form, A2R package lane) -> rust/src/
  2. assert the A2R proof (engine=a2r, >=1 dispatch, 0 legacy)
  3. ``rustc --edition 2021 host/main.rs -o build/musk-next.exe``
  4. build the 42/44 two-module probes (negative control for stale output)
     and check the PLAN-109 SSE fixtures against their hex twins
  5. PLAN-111: build the APE tool sidecar with Cargo (``--offline --locked``,
     shared scratch target) and run its ``prepare`` subcommand to generate
     the A/B packages and the negative variants; bind the sidecar binary
     hash, the upstream auto-lang commit and the package hashes in
     provenance so tests refuse a stale sidecar
  6. write provenance: tool versions, hashes, commands, raw outputs

The sidecar target directory and its packages live OUTSIDE this repository
(``D:/autostack/plan-artifacts/plan-111/``), so nothing build-related is
committed. The T-01 probe (``harness/probes/ape-public/``) keeps its own
separate build command documented in its README.

Usage: python harness/prepare.py [--auto <auto.exe>] [--rustc <rustc>]
Env:   AUTO_BIN, RUSTC (same as the flags), AUTO_ACE_RUST (default "ace").
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import time

HARNESS = pathlib.Path(__file__).resolve().parent
BUILD = HARNESS / "build"
GEN = HARNESS / "rust" / "src"
EXE = BUILD / "musk-next.exe"
PROOF = BUILD / "a2r-proof.json"
PROVENANCE = BUILD / "provenance.json"
DEFAULT_AUTO = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
# PLAN-111: the APE tool sidecar. Scratch scope outside any checkout.
PLAN_ARTIFACTS = pathlib.Path(r"D:/autostack/plan-artifacts/plan-111")
SIDE_TARGET = PLAN_ARTIFACTS / "target"
SIDE_EXE = SIDE_TARGET / "debug" / "musk-ape-tools.exe"
SIDE_PACKAGES = PLAN_ARTIFACTS / "ape-packages"

PROBE_MAIN = "use util.twice\nfn main() int { return twice({n}) " + "}\n"
PROBE_UTIL = "pub fn twice(n int) int { return n * 2 }\n"

# Paths (relative to the harness dir) whose hashes bind the prepared binary.
SOURCE_PATHS = [
    "pac.at",
    "host/main.rs",
    "host/io_service.rs",
    "host/session_service.rs",
    "src/main.at",
    "src/profile/builtin.at",
    "src/profile/effective.at",
    "src/profile/json.at",
    "src/profile/model.at",
    "src/profile/parse.at",
    "src/profile/text.at",
    "src/profile/validate.at",
    "src/host/fixture.at",
    "src/host/run.at",
    "src/host/bridge.at",
    "src/agent/turn.at",
    "src/model/wire.at",
    "src/model/stream.at",
    "src/model/provider.at",
    "src/session/memory.at",
    "src/session/disk.at",
    "src/tools/probe.at",
    "src/tools/ape.at",
    "ape-host/Cargo.toml",
    "ape-host/Cargo.lock",
    "ape-host/src/main.rs",
    "fixtures/plan109/step-1.sse",
    "fixtures/plan109/step-2.sse",
]
GENERATED_PATHS = ["main.rs", "generated.rs", "a2x_runtime.rs"]

# Versioned model fixtures: the scripted provider replays the hex twin of
# each raw SSE file, so the two must describe the same bytes.
SSE_FIXTURES = ["fixtures/plan109/step-1.sse", "fixtures/plan109/step-2.sse"]


def check_sse_twins() -> None:
    for rel in SSE_FIXTURES:
        raw = HARNESS / rel
        twin = raw.with_name(raw.name + ".hex")
        if not twin.is_file():
            raise PrepareError(f"{rel}: missing hex twin {twin.name}")
        if twin.read_text(encoding="utf-8").strip() != raw.read_bytes().hex():
            raise PrepareError(f"{rel}: hex twin does not match the SSE bytes; regenerate it")
class PrepareError(RuntimeError):
    pass


def sha256_file(path: pathlib.Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def run(cmd: list[str], cwd: pathlib.Path, env: dict[str, str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=str(cwd), env=env, capture_output=True, text=True,
                          encoding="utf-8", errors="replace")


def a2r_env(proof: pathlib.Path, base: dict[str, str]) -> dict[str, str]:
    env = dict(base)
    env["AUTO_ACE_RUST"] = "ace"
    env["AUTO_ACE_RUST_PROOF"] = str(proof)
    env.pop("AUTO_ACE_CANDIDATE", None)
    env.pop("AUTO_ACE_SCRIPT_SYS", None)
    return env


def check_proof(proof: pathlib.Path, label: str) -> dict:
    try:
        receipt = json.loads(proof.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise PrepareError(f"{label}: proof.json unreadable: {exc}") from exc
    if receipt.get("engine") != "a2r":
        raise PrepareError(f"{label}: engine is {receipt.get('engine')!r}, expected a2r")
    if int(receipt.get("a2r_dispatches", 0)) < 1:
        raise PrepareError(f"{label}: no A2R dispatch recorded: {receipt}")
    if receipt.get("legacy_dispatches") != 0:
        raise PrepareError(f"{label}: legacy dispatches: {receipt}")
    return receipt


def generate(auto: pathlib.Path, entry: str, cwd: pathlib.Path, proof: pathlib.Path,
             env: dict[str, str], label: str) -> dict:
    if proof.exists():
        proof.unlink()
    proc = run([str(auto), "rust", entry], cwd, a2r_env(proof, env))
    if proc.returncode != 0 or not proof.exists():
        raise PrepareError(
            f"{label}: `auto rust {entry}` failed (exit {proc.returncode})\n{proc.stdout}{proc.stderr}")
    return {"command": [str(auto), "rust", entry], "cwd": str(cwd), "exit": proc.returncode,
            "stdout": proc.stdout.strip(), "proof": check_proof(proof, label)}


def link(rustc: str, source: pathlib.Path, out: pathlib.Path, cwd: pathlib.Path,
         env: dict[str, str], label: str) -> dict:
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = [rustc, "--edition", "2021", "-A", "warnings", str(source), "-o", str(out)]
    proc = run(cmd, cwd, env)
    if proc.returncode != 0 or not out.exists():
        raise PrepareError(f"{label}: rustc failed (exit {proc.returncode})\n{proc.stderr[-4000:]}")
    return cmd


def build_probes(auto: pathlib.Path, env: dict[str, str], scratch: pathlib.Path) -> dict:
    probes = {}
    for n in (21, 22):
        root = scratch / f"probe-{n * 2}"
        if root.exists():
            shutil.rmtree(root)
        root.mkdir(parents=True)
        (root / "main.at").write_text(PROBE_MAIN.replace("{n}", str(n)), encoding="utf-8", newline="\n")
        (root / "util.at").write_text(PROBE_UTIL, encoding="utf-8", newline="\n")
        proof = root / "proof.json"
        gen = generate(auto, "main.at", root, proof, env, f"probe-{n * 2}")
        # Cold link from a directory unrelated to the sources.
        cold = root / "cold"
        cold.mkdir()
        for name in GENERATED_PATHS:
            shutil.copy2(root / "rust" / "src" / name, cold / name)
        exe = root / f"native-probe-{n * 2}.exe"
        cmd = link("rustc", cold / "main.rs", exe, cold, env, f"probe-{n * 2}")
        proc = run([str(exe)], cold, env)
        expected = f"value:{n * 2}"
        if proc.returncode != 0 or proc.stdout.strip() != expected:
            raise PrepareError(f"probe-{n * 2}: expected {expected!r}, got "
                               f"{proc.stdout!r} (exit {proc.returncode})")
        probes[str(n * 2)] = {
            "exe": str(exe), "exe_sha256": sha256_file(exe), "command": cmd,
            "stdout": proc.stdout.strip(), "exit": proc.returncode,
            "generated": {name: sha256_file(cold / name) for name in GENERATED_PATHS},
            "generation": gen,
        }
    if probes["42"]["exe_sha256"] == probes["44"]["exe_sha256"]:
        raise PrepareError("probe binaries are identical; the negative control cannot distinguish")
    return probes


def build_sidecar() -> dict:
    """PLAN-111: build the APE tool sidecar (Cargo, offline, locked) and run
    its ``prepare`` subcommand. The binary lands in the shared scratch target
    outside any checkout; the packages and the sidecar receipt land in the
    scratch packages directory. Everything is re-bound into provenance so
    the acceptance refuses a stale sidecar or stale packages."""
    if shutil.which("cargo") is None:
        raise PrepareError("cargo not found on PATH; the sidecar build stage requires it")
    started = time.perf_counter()
    cmd = ["cargo", "build", "--offline", "--locked",
           "--manifest-path", str(HARNESS / "ape-host" / "Cargo.toml"),
           "--target-dir", str(SIDE_TARGET)]
    proc = run(cmd, HARNESS, dict(os.environ))
    if proc.returncode != 0 or not SIDE_EXE.is_file():
        raise PrepareError(
            f"sidecar cargo build failed (exit {proc.returncode})\n{proc.stdout[-2000:]}\n{proc.stderr[-4000:]}")
    prep_cmd = [str(SIDE_EXE), "prepare", "--out", str(SIDE_PACKAGES)]
    prep = run(prep_cmd, HARNESS, dict(os.environ))
    if prep.returncode != 0:
        raise PrepareError(
            f"sidecar prepare failed (exit {prep.returncode})\n{prep.stdout}{prep.stderr}")
    receipt_path = SIDE_PACKAGES / "ape-tools.json"
    try:
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise PrepareError(f"sidecar receipt unreadable: {exc}") from exc
    if receipt.get("sidecar_binary_sha256") != sha256_file(SIDE_EXE):
        raise PrepareError("sidecar receipt does not bind the built binary")
    packages = receipt.get("packages", {})
    for package, record in packages.items():
        path = SIDE_PACKAGES / record.get("path", "")
        if sha256_file(path) != record.get("sha256"):
            raise PrepareError(f"sidecar package {package} does not match its receipt hash")
    return {
        "exe": str(SIDE_EXE),
        "exe_sha256": sha256_file(SIDE_EXE),
        "exe_size": SIDE_EXE.stat().st_size,
        "build_command": cmd,
        "prepare_command": prep_cmd,
        "packages_dir": str(SIDE_PACKAGES),
        "receipt": str(receipt_path),
        "upstream_commit": receipt.get("upstream", {}).get("commit", ""),
        "upstream_crate_dirty_files": receipt.get("upstream", {}).get("crate_dirty_files", []),
        "point": receipt.get("point", ""),
        "packages": {name: record.get("sha256") for name, record in packages.items()},
        "elapsed_seconds": round(time.perf_counter() - started, 3),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--auto", default=os.environ.get("AUTO_BIN", str(DEFAULT_AUTO)))
    parser.add_argument("--rustc", default=os.environ.get("RUSTC", "rustc"))
    args = parser.parse_args()

    auto = pathlib.Path(args.auto)
    if not auto.is_file():
        print(f"prepare: auto binary not found: {auto}", file=sys.stderr)
        return 2
    started = time.perf_counter()
    base = dict(os.environ)
    BUILD.mkdir(parents=True, exist_ok=True)
    try:
        version = run([str(auto), "--version"], HARNESS, base)
        rustc_version = run([args.rustc, "--version"], HARNESS, base)
        gen = generate(auto, "src/main.at", HARNESS, PROOF, base, "harness")
        missing = [name for name in GENERATED_PATHS if not (GEN / name).is_file()]
        if missing:
            raise PrepareError(f"generator did not write {missing}")
        link_cmd = link(args.rustc, HARNESS / "host" / "main.rs", EXE, HARNESS, base, "musk-next")
        probes = build_probes(auto, base, BUILD / "probes")
        check_sse_twins()
        sidecar = build_sidecar()
    except PrepareError as exc:
        print(f"prepare: {exc}", file=sys.stderr)
        return 1

    sources = {}
    for rel in SOURCE_PATHS:
        path = HARNESS / rel
        if not path.is_file():
            print(f"prepare: source missing: {rel}", file=sys.stderr)
            return 1
        sources[rel] = sha256_file(path)
    provenance = {
        "schema": "musk.harness.provenance/1",
        "plan": "PLAN-111",
        "auto": {"path": str(auto), "sha256": sha256_file(auto),
                 "version": version.stdout.strip()},
        "rustc": {"command": args.rustc, "version": rustc_version.stdout.strip()},
        "rust_link_flags": ["--edition", "2021", "-A", "warnings"],
        "generation": gen,
        "sources": sources,
        "generated": {name: sha256_file(GEN / name) for name in GENERATED_PATHS},
        "binary": {"path": "build/musk-next.exe", "sha256": sha256_file(EXE),
                   "size": EXE.stat().st_size, "command": link_cmd},
        "probes": probes,
        "sidecar": sidecar,
        "elapsed_seconds": round(time.perf_counter() - started, 3),
    }
    PROVENANCE.write_text(json.dumps(provenance, indent=2, ensure_ascii=False) + "\n",
                          encoding="utf-8", newline="\n")
    print(f"prepare: musk-next.exe sha256 {provenance['binary']['sha256']} "
          f"({provenance['binary']['size']} bytes, {provenance['elapsed_seconds']}s)")
    print(f"prepare: sidecar sha256 {sidecar['exe_sha256']} upstream {sidecar['upstream_commit']}")
    print(f"prepare: provenance -> {PROVENANCE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
