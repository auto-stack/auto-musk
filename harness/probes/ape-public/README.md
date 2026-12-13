# ape-public — PLAN-111 T-01 public APE execution probe

An independent verification program for the **public** APE package and
execution path of the `auto-lang` crates (`auto-ape` + `ace-av-core`), built
and run entirely outside the musk-next harness chain. It implements the four
stages of [PLAN-111 §5 T-01](../../../docs/plans/archived/pre-dsh/111-native-harness-ape-tools.md)
and never touches crate-private APIs, the `auto-lang` checkout itself, or the
108–110 shared runtime.

## What it proves

| Stage | Entry points used (all public) | Criteria |
|---|---|---|
| `real_generation` | `auto_ape::av::compile_text_str_abc` (feature `auto-ape/av`), then the public `ace_av_core` bounded path: `decode_abc_limited` → host-side admission checks (closures profile, no host/guest imports, no globals/init, `av.text-entry.str/1`, entry `d_main(input str) str`) → `verify_abc` (owner `auto.mir.av-closures/1` / `packages`) → `execute_entry_text` with the fixture budgets (250 000 steps, 32 frames, 1 MiB slots, 250 ms) | A and B compile from different sources to different ABC bytes; both execute `{"text":"你好"}` to `{"text":"M1-A"}` / `{"text":"M1-B"}`. This proves bytecode execution only — it can never close the new-point admission |
| `new_point_admission` | `ExtensionRegistry::register` (`harness.tool/v1`, host `musk-harness`, payload `abc`) + `auto_ape::store::pack_apepkg` on the minimal `ape.plugin/v2` manifests | On an upstream that already admits the point (auto-lang PLAN-1333, `b5b5ae729d817535ca14157203bb02dff2cbd9f2` and descendants) both packages pack and the full chain runs. On an older upstream the packer rejects the declaration with `Error::Compatibility("harness.tool/v1")` (`crates/auto-ape/src/pkg.rs::Contribution::verify_decl` whitelist); the receipt records the first rejection, the raw diagnostic and the minimal manifest |
| `install_retrieve` | `ApeHostSdk::open`, `sideload`, `revoke`, `authorize`, `select_contribution`, `PackageStore::read_contribution_payload` (pass branch only) | Both packages selectable by their independent selectors; package id / contribution id / digest match the prepared evidence, and the fresh-install generations follow the store's catalog-revision order (first install in an empty home: 1, second: 2); revoke returns the permission rejection and no executable contribution; reopening the same host still distinguishes A and B |
| `real_execution` | the public `ace_av_core` bounded path over bytes read from the installed packages (pass branch only) | A/B produce their expected outputs; invalid payload rejected with 0 executions; dispatch after revoke blocked with the execution count unchanged |
| `tool_command_control` | `pack_apepkg` + install + catalog read with the already-supported `tool.command/v1` (both branches) | Proves the existing package API works. It is a control only and can never close the `harness.tool/v1` admission |

`verify` exits **0** only when every positive and rejection criterion of all
four stages holds. Which outcome is *expected* depends on the upstream the
probe was built against:

- Upstream at or after auto-lang PLAN-1333
  (`b5b5ae729d817535ca14157203bb02dff2cbd9f2`, which admits
  `harness.tool/v1` into `verify_decl` and the command-class arm of
  `admit_candidate_for_point`): the **pass** branch is the expected outcome —
  exit 0 with all five stages `ok`. A regression back to the block on such an
  upstream is a failure of the probe contract, and
  `tests/test_111_ape_public.py` requires the pass branch there (it resolves
  the ancestry of the receipt's upstream commit with `git merge-base`).
- An older upstream: the expected outcome is the named block — exit **3**,
  `outcome: "ape_public_path_blocked"`, failing stage `new_point_admission`,
  raw diagnostic `Compatibility("harness.tool/v1")` (display:
  `ape.compatibility: harness.tool/v1`).

Any other failure also exits 3 with `outcome: "failed"`, on either branch.

## Dependency identity

- Upstream: `D:/autostack/auto-lang` main checkout (read-only), pinned by path
  in `Cargo.toml`. Commit at the T-01 rerun that re-delivered the probe:
  `d76215c954a98306b041560e3d82d66288bef774` (crate sources clean; docs-only
  dirt is ignored). The commit note in `Cargo.toml` records when the pin was
  last reviewed; the binding identity is what the main checkout has checked
  out at build time, and the probe re-records the commit and the dirty state
  of `crates/` in every receipt at runtime.
- Crates: `auto-ape 0.1.0` (feature `av` → `ace-core`, `ace-lowering`,
  `ace-source-query`, `ace-av-core`) and `ace-av-core 0.1.0`, both by path.
- Toolchain: rustc/cargo 1.98.0; build is `--offline` (crates.io deps resolve
  from the local registry cache; `Cargo.lock` is committed).
- Cargo cannot take path dependencies from environment variables, so the
  AGENTS.md resolution order is applied statically: no sibling worktree exists
  for PLAN-111 and the main-checkout path is pinned. If you relocate the
  dependency, change `AUTO_LANG_ROOT` in `src/main.rs` to the same path.

## Commands (Windows)

```powershell
# Build stage (explicit; NOT part of harness/prepare.py)
cargo build --offline --manifest-path harness/probes/ape-public/Cargo.toml `
    --target-dir D:/autostack/plan-artifacts/plan-111/target

# Generate sources, manifests, packages and prepare.json
D:/autostack/plan-artifacts/plan-111/target/debug/musk-ape-public-probe.exe `
    prepare --out D:/autostack/plan-artifacts/plan-111/packages

# Run the four stages (exit 0 = pass, 3 = not passed)
D:/autostack/plan-artifacts/plan-111/target/debug/musk-ape-public-probe.exe `
    verify --root <home> --packages D:/autostack/plan-artifacts/plan-111/packages
```

`prepare --out <dir>` writes `sources/`, `manifests/<pkg>/plugin.atom`,
`payloads/<pkg>/probe.abc`, `packages/musk-probe-control.apepkg` and
`prepare.json` (all hashes bound, including the probe binary's own sha256).
`verify --root <home>` reads only the prepared directory, writes its scratch
under `<home>` (`packed/`, `control-home/`, `host-home/`) and emits the
receipt JSON on stdout and as `<home>/ape_public_receipt.json` — one document,
byte-identical.

`harness/prepare.py` is deliberately untouched: PLAN-111 §5 builds this probe
with its own cargo command, and mixing it into the musk-next (Auto → rustc)
provenance chain would couple two unrelated toolchains.

## Daily test consumption

`tests/test_111_ape_public.py` runs the prepared binary only (no case builds).
It asserts the receipt against the two contract branches — the full four-stage
pass, or exactly the expected named block — refuses missing/stale preparation
(prepare.json hash bindings), and independently re-checks the control
`.apepkg` (magic + header + entry hashes). Default artifact locations can be
overridden with `MUSK_APE_PUBLIC_PROBE` / `MUSK_APE_PUBLIC_PACKAGES`.
