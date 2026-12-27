# Build script for CLI Slice C2 native OS host (`dsh-cli-host.exe`).
# 1. Compiles `packages/host/cli-native/src/main.at` via `auto.exe rust` (A2R lane)
# 2. Copies generated `a2x_runtime.rs` + `generated.rs` to scratch dir outside repo
# 3. Removes temporary `packages/host/cli-native/rust/` inside the checkout
# 4. Builds `apps/cli/host/` Cargo binary pointing `DSH_CLI_GEN_DIR` to scratch dir

from __future__ import annotations

import os
import pathlib
import shutil
import subprocess
import sys

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[2]
PKG_DIR = REPO_ROOT / "packages" / "host" / "cli-native"
HOST_DIR = SCRIPT_DIR
DEFAULT_AUTO = pathlib.Path(r"D:\autostack\auto-man\target\debug\auto.exe")
SCRATCH_ROOT = pathlib.Path(os.environ.get("DSH_CLI_C2_ARTIFACTS", r"D:\autostack\plan-artifacts\cli-c2"))
GEN_DIR = SCRATCH_ROOT / "gen"
TARGET_DIR = SCRATCH_ROOT / "target"
EXE_PATH = TARGET_DIR / "debug" / ("dsh-cli-host.exe" if os.name == "nt" else "dsh-cli-host")


def run(cmd: list[str], cwd: pathlib.Path, env: dict[str, str]) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def main() -> int:
    auto_bin = pathlib.Path(os.environ.get("AUTO_BIN", str(DEFAULT_AUTO)))
    if not auto_bin.is_file():
        print(f"ERROR: auto.exe not found at {auto_bin}", file=sys.stderr)
        return 1

    GEN_DIR.mkdir(parents=True, exist_ok=True)
    TARGET_DIR.mkdir(parents=True, exist_ok=True)

    # Clean previous temp rust/ inside checkout if present.
    pkg_rust = PKG_DIR / "rust"
    if pkg_rust.exists():
        shutil.rmtree(pkg_rust)

    # 1. A2R compile pure-Auto entrypoint.
    env = os.environ.copy()
    env.setdefault("AUTO_ACE_RUST", "ace")
    print(f"[c2-prepare] Running {auto_bin} rust src/main.at ...", flush=True)
    res = run([str(auto_bin), "rust", "src/main.at"], cwd=PKG_DIR, env=env)
    if res.returncode != 0:
        print(f"ERROR: auto rust failed (exit {res.returncode})", file=sys.stderr)
        if res.stdout:
            print("--- stdout ---\n" + res.stdout, file=sys.stderr)
        if res.stderr:
            print("--- stderr ---\n" + res.stderr, file=sys.stderr)
        return 1

    gen_src = pkg_rust / "src"
    if not (gen_src / "generated.rs").is_file() or not (gen_src / "a2x_runtime.rs").is_file():
        print(f"ERROR: expected generated.rs and a2x_runtime.rs in {gen_src}", file=sys.stderr)
        return 1

    # 2. Copy generated files to scratch dir outside repo.
    # Strip inner `#![allow(dead_code)]` from a2x_runtime.rs because main.rs wraps it
    # via `include!` inside `#[allow(warnings)] mod a2x_runtime { ... }`.
    # Also copy generated `main.rs` and extract its `fn_i*()` global initializer calls
    # into `init_globals.rs` so the host shell initializes all package globals before `fn_main()`.
    import re

    for name in ("a2x_runtime.rs", "generated.rs"):
        if name == "a2x_runtime.rs":
            text = (gen_src / name).read_text(encoding="utf-8")
            text = text.replace("#![allow(dead_code)]\n", "", 1)
            (GEN_DIR / name).write_text(text, encoding="utf-8")
        else:
            shutil.copy2(gen_src / name, GEN_DIR / name)

    init_calls: list[str] = []
    auto_main = gen_src / "main.rs"
    if auto_main.is_file():
        shutil.copy2(auto_main, GEN_DIR / "auto_main.rs")
        main_text = auto_main.read_text(encoding="utf-8")
        init_calls = re.findall(r"generated::(fn_i[A-Za-z0-9_]+)\(\)", main_text)
        print(f"[c2-prepare] Extracted {len(init_calls)} fn_i* init calls from auto main.rs", flush=True)
    if not init_calls:
        gen_text = (GEN_DIR / "generated.rs").read_text(encoding="utf-8")
        init_calls = re.findall(r"^pub fn (fn_i[A-Za-z0-9_]+)\(\) -> A2xResult<i32>", gen_text, re.M)
        print(f"[c2-prepare] Fallback extracted {len(init_calls)} fn_i* init fns from generated.rs", flush=True)

    init_lines = [f"    generated::{fn_name}()?;" for fn_name in init_calls]
    (GEN_DIR / "init_globals.rs").write_text("{\n" + "\n".join(init_lines) + "\n}\n", encoding="utf-8")
    shutil.rmtree(pkg_rust)

    # 3. Build Cargo host shell.
    cargo_env = os.environ.copy()
    cargo_env["DSH_CLI_GEN_DIR"] = str(GEN_DIR)
    cargo_cmd = [
        "cargo",
        "build",
        "--manifest-path",
        str(HOST_DIR / "Cargo.toml"),
        "--target-dir",
        str(TARGET_DIR),
    ]
    if (HOST_DIR / "Cargo.lock").is_file():
        print("[c2-prepare] Trying cargo build --offline ...", flush=True)
        cres = run(cargo_cmd + ["--offline"], cwd=HOST_DIR, env=cargo_env)
        if cres.returncode != 0:
            print("[c2-prepare] Offline build failed, retrying cargo build ...", flush=True)
            cres = run(cargo_cmd, cwd=HOST_DIR, env=cargo_env)
    else:
        print("[c2-prepare] Running cargo build --offline (first lock) ...", flush=True)
        cres = run(cargo_cmd + ["--offline"], cwd=HOST_DIR, env=cargo_env)
        if cres.returncode != 0:
            print("[c2-prepare] Offline build failed, running cargo build ...", flush=True)
            cres = run(cargo_cmd, cwd=HOST_DIR, env=cargo_env)

    if cres.returncode != 0:
        print(f"ERROR: cargo build failed (exit {cres.returncode})", file=sys.stderr)
        if cres.stdout:
            print("--- stdout ---\n" + cres.stdout, file=sys.stderr)
        if cres.stderr:
            print("--- stderr ---\n" + cres.stderr, file=sys.stderr)
        return 1

    if not EXE_PATH.is_file():
        print(f"ERROR: built executable missing at {EXE_PATH}", file=sys.stderr)
        return 1

    print(f"[c2-prepare] OK: {EXE_PATH}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
