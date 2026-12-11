//! PLAN-111 T-01 — independent probe for the PUBLIC APE package/execution path.
//!
//! This binary depends only on public APIs of the auto-lang crates, by path, on
//! the exact upstream commit the main checkout has checked out (see Cargo.toml
//! for the dependency identity). It never touches crate-private items, never
//! modifies auto-lang, and never substitutes an already-supported extension
//! point for the new one — the control with `tool.command/v1` is recorded as a
//! separate stage and can never close the `harness.tool/v1` admission.
//!
//! Commands (PLAN-111 §5 T-01):
//!
//! ```text
//! musk-ape-public-probe prepare --out <dir>
//! musk-ape-public-probe verify  --root <home> --packages <dir>
//! ```
//!
//! Exit codes: 0 = all four stages' positive and rejection criteria hold;
//! 3 = not passed (`ape_public_path_blocked` when the named block is the
//! expected one, `failed` for anything else); 1 = prepare failure; 2 = usage.
//! `verify` prints the receipt JSON on stdout and writes the same text to
//! `<root>/ape_public_receipt.json`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::AtomicBool;
use std::time::Duration;

use ace_av_core::abc::decode_abc_limited;
use ace_av_core::abc_verify::{verify_abc, LoadedModule};
use ace_av_core::av::{execute_entry_text, ExecLimits};
use ace_av_core::contract::{
    ExecOutcome, Value, ABC_PROFILE_CLOSURES, MIR_CLOSURES_SCHEMA, TEXT_STR_ENTRY_CAPABILITY,
};
use ace_av_core::mir::{MirType, OwnerScope};

use auto_ape::av::compile_text_str_abc;
use auto_ape::store::pack_apepkg;
use auto_ape::{ApeHostSdk, Error, ExtensionPointDescriptor, ExtensionRegistry, Payload};

// ---------------------------------------------------------------------------
// Contract constants (PLAN-111 §5 T-01)
// ---------------------------------------------------------------------------

/// Dependency identity; must match the path pinned in Cargo.toml (see there).
const AUTO_LANG_ROOT: &str = "D:/autostack/auto-lang";
const HOST_ID: &str = "musk-harness";
/// The new, currently-unlisted extension point this plan wants admitted.
const TOOL_POINT: &str = "harness.tool/v1";
/// The already-supported point used ONLY as the packaging/install control.
const CONTROL_POINT: &str = auto_ape::TOOL_COMMAND_POINT;
const PACKAGE_A: &str = "musk-probe-a";
const PACKAGE_B: &str = "musk-probe-b";
const PACKAGE_CONTROL: &str = "musk-probe-control";
const CONTRIBUTION_ID: &str = "probe";
const SELECTOR_A: &str = ".musk-probe-a";
const SELECTOR_B: &str = ".musk-probe-b";
const SELECTOR_CONTROL: &str = ".musk-probe-control";
const VERSION: &str = "1.0.0";
const STAGE_GENERATION: &str = "real_generation";
const STAGE_ADMISSION: &str = "new_point_admission";
const STAGE_INSTALL: &str = "install_retrieve";
const STAGE_EXECUTION: &str = "real_execution";
const STAGE_CONTROL: &str = "tool_command_control";

/// Fixture input, identical for A and B (PLAN-109's input).
const INPUT: &str = "{\"text\":\"你好\"}";
const EXPECTED_A: &str = "{\"text\":\"M1-A\"}";
const EXPECTED_B: &str = "{\"text\":\"M1-B\"}";

/// Auto sources for the two replaceable tool implementations. The Auto string
/// literal supports `\"` escapes, so the returned JSON text is
/// `{"text":"M1-A"}` / `{"text":"M1-B"}`.
const SOURCE_A: &str = "fn main(input str) str { return \"{\\\"text\\\":\\\"M1-A\\\"}\" }";
const SOURCE_B: &str = "fn main(input str) str { return \"{\\\"text\\\":\\\"M1-B\\\"}\" }";

/// Bounded decode limit (same budget auto-ape's internal provider uses).
const BYTECODE_LIMIT: usize = 256 * 1024;
/// Entry function name the Auto closures profile lowers `main` to. The name is
/// part of the frozen ABC contract (auto-ape lowers `main` -> `d_main`); the
/// crate keeps the constant private, so the host-side check repeats the value.
const ENTRY_NAME: &str = "d_main";
/// Owner scope the compiled closures ABC carries (schema auto-ape uses for
/// package code; module name mirrors auto-ape's own provider).
const OWNER_MODULE: &str = "packages";

/// Fixture budgets from PLAN-111 §5 (fuel 250000 steps, 32 frames, 1 MiB
/// slots, 250 ms wall). Confirms the public executor accepts explicit limits.
fn fixture_limits() -> ExecLimits {
    ExecLimits {
        max_steps: 250_000,
        max_frames: 32,
        max_slot_bytes: 1024 * 1024,
        wall: Duration::from_millis(250),
        max_trace_bytes: 0,
        ..ExecLimits::default()
    }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

fn sha256_hex(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    format!("{:x}", Sha256::digest(bytes))
}

fn sha256_file(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("{}: {}", path.display(), e))?;
    Ok(sha256_hex(&bytes))
}

fn write_file(path: impl AsRef<Path>, bytes: &[u8]) -> Result<(), String> {
    let path = path.as_ref();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("{}: {}", parent.display(), e))?;
    }
    fs::write(path, bytes).map_err(|e| format!("{}: {}", path.display(), e))
}

fn git(args: &[&str]) -> Option<String> {
    let out = Command::new("git")
        .arg("-C")
        .arg(AUTO_LANG_ROOT)
        .args(args)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    String::from_utf8(out.stdout).ok().map(|s| s.trim().to_string())
}

/// The upstream identity recorded in every receipt: commit, subject and the
/// dirty state of the crate sources the probe depends on (docs-only dirt is
/// irrelevant and filtered out).
fn upstream_identity() -> serde_json::Value {
    let commit = git(&["rev-parse", "HEAD"]).unwrap_or_default();
    let subject = git(&["log", "-1", "--format=%s"]).unwrap_or_default();
    let mut dirty: Vec<String> = Vec::new();
    if let Some(status) = git(&["status", "--porcelain", "--", "crates/"]) {
        for line in status.lines() {
            if line.trim().is_empty() {
                continue;
            }
            dirty.push(line.trim_end().to_string());
        }
    }
    serde_json::json!({
        "root": AUTO_LANG_ROOT,
        "commit": commit,
        "subject": subject,
        "crate_dirty_files": dirty,
        "crates": {
            "auto-ape": {"path": format!("{AUTO_LANG_ROOT}/crates/auto-ape"), "version": "0.1.0", "features": ["av"]},
            "ace-av-core": {"path": format!("{AUTO_LANG_ROOT}/crates/av-core"), "version": "0.1.0"},
        },
    })
}

fn probe_binary_sha256() -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("current_exe: {e}"))?;
    sha256_file(&exe)
}

// ---------------------------------------------------------------------------
// Public bounded load/execute path (ace-av-core public API only)
// ---------------------------------------------------------------------------

/// Bounded decode + the harness.tool host-side admission checks + owner
/// verification. Mirrors the contract auto-ape's internal str-entry provider
/// enforces, expressed against PUBLIC module data only: closures profile, no
/// host imports, no guest imports, no globals, no init, the `str -> str` text
/// entry capability, entry `d_main(input str) str`, and the owner-stamped
/// deep verification. The probe never calls the crate-private provider.
fn load_and_admit(bytes: &[u8]) -> Result<LoadedModule, String> {
    let decoded = decode_abc_limited(bytes, BYTECODE_LIMIT)
        .map_err(|e| format!("abc decode: {}", e.code()))?;
    let module = &decoded.module;
    if decoded.profile != ABC_PROFILE_CLOSURES {
        return Err(format!("profile {} is not the closures profile", decoded.profile));
    }
    if module.is_unit
        || !module.host_imports.is_empty()
        || !module.imports.is_empty()
        || !module.globals.is_empty()
        || !module.init.is_empty()
    {
        return Err("module violates the harness.tool isolation contract (unit/host imports/imports/globals/init)".into());
    }
    if !module
        .capabilities
        .iter()
        .any(|cap| cap == TEXT_STR_ENTRY_CAPABILITY)
    {
        return Err("module lacks the str text-entry capability".into());
    }
    let function = module
        .funcs
        .get(module.entry as usize)
        .ok_or_else(|| "entry missing".to_string())?;
    let signature = module
        .sig_of(function.sig)
        .ok_or_else(|| "entry signature missing".to_string())?;
    let signature_ok = match signature.params.as_slice() {
        [text] if module.types.get(*text as usize) == Some(&MirType::StrView) => {
            matches!(
                module.types.get(signature.result as usize),
                Some(MirType::Str | MirType::StrView)
            )
        }
        _ => false,
    };
    if function.name != ENTRY_NAME || !signature_ok {
        return Err("expected main(input str) str".into());
    }
    let owner = OwnerScope {
        schema: MIR_CLOSURES_SCHEMA.into(),
        module: OWNER_MODULE.into(),
    };
    let loaded = verify_abc(decoded, &owner).map_err(|e| format!("abc admission: {e}"))?;
    if !loaded.executable() {
        return Err("unlinked bytecode".into());
    }
    Ok(loaded)
}

/// Bounded execution of an admitted `str -> str` module; returns (output, steps).
fn execute_str(module: &LoadedModule, input: &str) -> Result<(String, u64), String> {
    let cancel = AtomicBool::new(false);
    let (outcome, _) = execute_entry_text(module, &fixture_limits(), &cancel, &[input.as_bytes()]);
    match outcome {
        ExecOutcome::Success {
            value: Value::Str(handle),
            steps,
        } => String::from_utf8(handle.bytes().to_vec())
            .map_err(|_| "result is not valid UTF-8".to_string())
            .map(|text| (text, steps)),
        ExecOutcome::Cancelled => Err("cancelled".into()),
        other => Err(format!("{other:?}")),
    }
}

/// The full public execution path over raw bytes, with the fixture input.
fn run_public_path(bytes: &[u8], input: &str) -> Result<(String, u64), String> {
    let module = load_and_admit(bytes)?;
    execute_str(&module, input)
}

// ---------------------------------------------------------------------------
// Manifests and registries
// ---------------------------------------------------------------------------

/// The minimal `ape.plugin/v2` manifest for one package. `pack_apepkg` fills
/// the contribution digest itself; the host field binds admission to our host.
fn manifest_text(package_id: &str, point: &str, selector: &str) -> String {
    format!(
        "{{\n  schema: \"ape.plugin/v2\"\n  id: \"{package_id}\"\n  version: \"{VERSION}\"\n  host: \"{HOST_ID}\"\n  contributes: [\n    {{ id: \"{CONTRIBUTION_ID}\", point: \"{point}\", suffixes: [\"{selector}\"], payload: \"abc\", file: \"probe.abc\" }}\n  ]\n}}\n"
    )
}

fn registry_with(points: &[(&str, &[Payload])]) -> ExtensionRegistry {
    let mut reg = ExtensionRegistry::new();
    for (id, payloads) in points {
        reg.register(ExtensionPointDescriptor {
            id: (*id).into(),
            host_id: HOST_ID.into(),
            allowed_payloads: payloads.to_vec(),
        })
        .expect("extension point descriptor must register");
    }
    reg
}

fn pack_record(result: &Result<(), Error>) -> serde_json::Value {
    match result {
        Ok(()) => serde_json::json!({"ok": true}),
        Err(e) => serde_json::json!({
            "ok": false,
            "error_debug": format!("{e:?}"),
            "error_display": format!("{e}"),
        }),
    }
}

// ---------------------------------------------------------------------------
// Receipt
// ---------------------------------------------------------------------------

fn new_receipt() -> serde_json::Value {
    serde_json::json!({
        "schema": "musk.ape_public_receipt/1",
        "plan": "PLAN-111",
        "probe": "musk-ape-public-probe",
        "outcome": "running",
        "failing_stage": serde_json::Value::Null,
        "reason": serde_json::Value::Null,
        "diagnostic_debug": serde_json::Value::Null,
        "diagnostic_display": serde_json::Value::Null,
        "minimal_manifest": serde_json::Value::Null,
        "input": INPUT,
        "expected": {"a": EXPECTED_A, "b": EXPECTED_B},
        "limits": {"max_steps": 250_000u64, "max_frames": 32u64, "max_slot_bytes": 1_048_576u64, "wall_ms": 250u64},
        "host": HOST_ID,
        "point": TOOL_POINT,
        "control_point": CONTROL_POINT,
        "upstream": upstream_identity(),
        "stages": {
            STAGE_GENERATION: serde_json::Value::Null,
            STAGE_ADMISSION: serde_json::Value::Null,
            STAGE_INSTALL: serde_json::Value::Null,
            STAGE_EXECUTION: serde_json::Value::Null,
            STAGE_CONTROL: serde_json::Value::Null,
        },
        "artifacts": {},
    })
}

/// Writes the receipt (file + stdout) and returns the process exit code.
fn finish_receipt(
    receipt: &mut serde_json::Value,
    root: &Path,
    outcome: &str,
    failing_stage: Option<&str>,
    reason: Option<&str>,
) -> i32 {
    receipt["outcome"] = serde_json::json!(outcome);
    receipt["failing_stage"] = match failing_stage {
        Some(s) => serde_json::json!(s),
        None => serde_json::Value::Null,
    };
    receipt["reason"] = match reason {
        Some(s) => serde_json::json!(s),
        None => serde_json::Value::Null,
    };
    if let Ok(sha) = probe_binary_sha256() {
        receipt["artifacts"]["probe_binary_sha256"] = serde_json::json!(sha);
    }
    let text = serde_json::to_string_pretty(receipt).expect("receipt serializes");
    let receipt_path = root.join("ape_public_receipt.json");
    if let Err(e) = fs::write(&receipt_path, text.as_bytes()) {
        eprintln!("verify: could not write {}: {e}", receipt_path.display());
    }
    println!("{text}");
    if outcome == "pass" {
        0
    } else {
        3
    }
}

// ---------------------------------------------------------------------------
// prepare
// ---------------------------------------------------------------------------

fn cmd_prepare(out: &Path) -> Result<(), String> {
    use std::time::Instant;
    let started = Instant::now();
    let sources_dir = out.join("sources");
    let manifests_dir = out.join("manifests");
    let payloads_dir = out.join("payloads");
    let packages_dir = out.join("packages");
    for dir in [out, &sources_dir, &manifests_dir, &payloads_dir, &packages_dir] {
        fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    }

    // Stage 1 (real generation): compile A/B through the public compiler entry.
    let abc_a = compile_text_str_abc(SOURCE_A.as_bytes()).map_err(|e| format!("compile A: {e}"))?;
    let abc_b = compile_text_str_abc(SOURCE_B.as_bytes()).map_err(|e| format!("compile B: {e}"))?;
    if abc_a == abc_b {
        return Err("different sources produced identical ABC bytes".into());
    }
    // Public AV validation + execution of the generated bytes. This only ever
    // proves bytecode execution; it can never substitute point admission.
    let (out_a, steps_a) = run_public_path(&abc_a, INPUT)?;
    if out_a != EXPECTED_A {
        return Err(format!("A executed {out_a:?}, expected {EXPECTED_A:?}"));
    }
    let (out_b, steps_b) = run_public_path(&abc_b, INPUT)?;
    if out_b != EXPECTED_B {
        return Err(format!("B executed {out_b:?}, expected {EXPECTED_B:?}"));
    }

    let source_paths: BTreeMap<String, PathBuf> = BTreeMap::from([
        (PACKAGE_A.to_string(), sources_dir.join(format!("{PACKAGE_A}.at"))),
        (PACKAGE_B.to_string(), sources_dir.join(format!("{PACKAGE_B}.at"))),
    ]);
    let manifest_paths: BTreeMap<String, PathBuf> = BTreeMap::from([
        (PACKAGE_A.to_string(), manifests_dir.join(PACKAGE_A).join("plugin.atom")),
        (PACKAGE_B.to_string(), manifests_dir.join(PACKAGE_B).join("plugin.atom")),
        (PACKAGE_CONTROL.to_string(), manifests_dir.join(PACKAGE_CONTROL).join("plugin.atom")),
    ]);
    let payload_paths: BTreeMap<String, PathBuf> = BTreeMap::from([
        (PACKAGE_A.to_string(), payloads_dir.join(PACKAGE_A).join("probe.abc")),
        (PACKAGE_B.to_string(), payloads_dir.join(PACKAGE_B).join("probe.abc")),
        (PACKAGE_CONTROL.to_string(), payloads_dir.join(PACKAGE_CONTROL).join("probe.abc")),
    ]);

    write_file(&source_paths[PACKAGE_A], SOURCE_A.as_bytes())?;
    write_file(&source_paths[PACKAGE_B], SOURCE_B.as_bytes())?;
    write_file(
        &manifest_paths[PACKAGE_A],
        manifest_text(PACKAGE_A, TOOL_POINT, SELECTOR_A).as_bytes(),
    )?;
    write_file(
        &manifest_paths[PACKAGE_B],
        manifest_text(PACKAGE_B, TOOL_POINT, SELECTOR_B).as_bytes(),
    )?;
    write_file(
        &manifest_paths[PACKAGE_CONTROL],
        manifest_text(PACKAGE_CONTROL, CONTROL_POINT, SELECTOR_CONTROL).as_bytes(),
    )?;
    write_file(&payload_paths[PACKAGE_A], &abc_a)?;
    write_file(&payload_paths[PACKAGE_B], &abc_b)?;
    // The control consumes A's bytes; its identity must not change the result.
    write_file(&payload_paths[PACKAGE_CONTROL], &abc_a)?;

    // Packaging. The control point is already supported and MUST pack; the new
    // point is attempted and the outcome recorded — a rejection here is the
    // expected named block, decided by `verify`, not by prepare.
    let control_pkg_path = packages_dir.join(format!("{PACKAGE_CONTROL}.apepkg"));
    pack_apepkg(
        &manifest_paths[PACKAGE_CONTROL],
        &payloads_dir.join(PACKAGE_CONTROL),
        &control_pkg_path,
    )
    .map_err(|e| format!("control pack failed: {e}"))?;
    let control_sha = sha256_file(&control_pkg_path)?;
    let control_size = std::fs::metadata(&control_pkg_path).map_err(|e| e.to_string())?.len();
    let pack_a = pack_apepkg(
        &manifest_paths[PACKAGE_A],
        &payloads_dir.join(PACKAGE_A),
        &packages_dir.join(format!("{PACKAGE_A}.apepkg")),
    );
    let pack_b = pack_apepkg(
        &manifest_paths[PACKAGE_B],
        &payloads_dir.join(PACKAGE_B),
        &packages_dir.join(format!("{PACKAGE_B}.apepkg")),
    );

    let binary_sha = probe_binary_sha256()?;
    let rel = |path: &Path| rel_of(out, path);
    let prepare_json = serde_json::json!({
        "schema": "musk.ape_public_prepare/1",
        "plan": "PLAN-111",
        "probe": "musk-ape-public-probe",
        "probe_binary_sha256": binary_sha,
        "upstream": upstream_identity(),
        "input": INPUT,
        "expected": {"a": EXPECTED_A, "b": EXPECTED_B},
        "sources": {
            PACKAGE_A: {"path": rel(&source_paths[PACKAGE_A]), "sha256": sha256_hex(SOURCE_A.as_bytes()), "size": SOURCE_A.len()},
            PACKAGE_B: {"path": rel(&source_paths[PACKAGE_B]), "sha256": sha256_hex(SOURCE_B.as_bytes()), "size": SOURCE_B.len()},
        },
        "abc": {
            PACKAGE_A: {"path": rel(&payload_paths[PACKAGE_A]), "sha256": sha256_hex(&abc_a), "size": abc_a.len(), "execute_output": out_a, "execute_steps": steps_a},
            PACKAGE_B: {"path": rel(&payload_paths[PACKAGE_B]), "sha256": sha256_hex(&abc_b), "size": abc_b.len(), "execute_output": out_b, "execute_steps": steps_b},
            PACKAGE_CONTROL: {"path": rel(&payload_paths[PACKAGE_CONTROL]), "sha256": sha256_hex(&abc_a), "size": abc_a.len()},
        },
        "manifests": {
            PACKAGE_A: {"path": rel(&manifest_paths[PACKAGE_A]), "text": manifest_text(PACKAGE_A, TOOL_POINT, SELECTOR_A)},
            PACKAGE_B: {"path": rel(&manifest_paths[PACKAGE_B]), "text": manifest_text(PACKAGE_B, TOOL_POINT, SELECTOR_B)},
            PACKAGE_CONTROL: {"path": rel(&manifest_paths[PACKAGE_CONTROL]), "text": manifest_text(PACKAGE_CONTROL, CONTROL_POINT, SELECTOR_CONTROL)},
        },
        "packages": {
            PACKAGE_CONTROL: {"path": rel(&control_pkg_path), "sha256": control_sha, "size": control_size},
        },
        "pack_attempts": {
            PACKAGE_A: pack_record(&pack_a),
            PACKAGE_B: pack_record(&pack_b),
        },
        "elapsed_seconds": started.elapsed().as_secs_f64(),
    });
    let prepare_path = out.join("prepare.json");
    write_file(
        &prepare_path,
        serde_json::to_string_pretty(&prepare_json)
            .map_err(|e| e.to_string())?
            .as_bytes(),
    )?;
    println!(
        "prepare: ok in {:.3}s; control package sha256 {control_sha}; receipt -> {}",
        started.elapsed().as_secs_f64(),
        prepare_path.display()
    );
    Ok(())
}

fn rel_of(base: &Path, path: &Path) -> String {
    path.strip_prefix(base)
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|_| path.to_string_lossy().into_owned())
}

// ---------------------------------------------------------------------------
// verify
// ---------------------------------------------------------------------------

struct Loaded {
    prepare: serde_json::Value,
    abc: BTreeMap<String, Vec<u8>>,
    manifests: BTreeMap<String, String>,
    packages_dir: PathBuf,
}

/// Refuses stale or missing preparation; returns the parsed artifacts.
fn load_prepared(packages: &Path) -> Result<Loaded, String> {
    let prepare_path = packages.join("prepare.json");
    let raw = fs::read_to_string(&prepare_path).map_err(|e| {
        format!(
            "missing preparation ({:?}: {e}); run: musk-ape-public-probe prepare --out <dir>",
            prepare_path.display()
        )
    })?;
    let prepare: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("prepare.json unreadable: {e}"))?;
    if prepare.get("schema").and_then(|s| s.as_str()) != Some("musk.ape_public_prepare/1") {
        return Err("prepare.json schema mismatch".into());
    }
    let binary_sha = probe_binary_sha256()?;
    if prepare.get("probe_binary_sha256").and_then(|s| s.as_str()) != Some(binary_sha.as_str()) {
        return Err(format!(
            "stale preparation: probe binary sha256 {binary_sha} differs from the prepared one; rerun prepare"
        ));
    }
    let mut abc = BTreeMap::new();
    for package in [PACKAGE_A, PACKAGE_B, PACKAGE_CONTROL] {
        let entry = prepare
            .get("abc")
            .and_then(|a| a.get(package))
            .ok_or_else(|| format!("prepare.json missing abc/{package}"))?;
        let rel = entry
            .get("path")
            .and_then(|p| p.as_str())
            .ok_or_else(|| format!("prepare.json abc/{package} missing path"))?;
        let sha = entry
            .get("sha256")
            .and_then(|s| s.as_str())
            .ok_or_else(|| format!("prepare.json abc/{package} missing sha256"))?;
        let path = packages.join(rel);
        let bytes = fs::read(&path)
            .map_err(|e| format!("missing prepared payload {:?}: {e}", path.display()))?;
        let actual = sha256_hex(&bytes);
        if actual != sha {
            return Err(format!(
                "stale preparation: {:?} sha256 {actual} != prepared {sha}",
                path.display()
            ));
        }
        abc.insert(package.to_string(), bytes);
    }
    let mut manifests = BTreeMap::new();
    for package in [PACKAGE_A, PACKAGE_B, PACKAGE_CONTROL] {
        let entry = prepare
            .get("manifests")
            .and_then(|m| m.get(package))
            .ok_or_else(|| format!("prepare.json missing manifests/{package}"))?;
        let text = entry
            .get("text")
            .and_then(|t| t.as_str())
            .ok_or_else(|| format!("prepare.json manifests/{package} missing text"))?;
        let rel = entry.get("path").and_then(|p| p.as_str()).unwrap_or_default();
        let path = packages.join(rel);
        let on_disk = fs::read_to_string(&path)
            .map_err(|e| format!("missing prepared manifest {:?}: {e}", path.display()))?;
        if on_disk != text {
            return Err(format!(
                "stale preparation: manifest {:?} differs from prepare.json",
                path.display()
            ));
        }
        manifests.insert(package.to_string(), text.to_string());
    }
    Ok(Loaded {
        prepare,
        abc,
        manifests,
        packages_dir: packages.to_path_buf(),
    })
}

enum VerifyExit {
    /// The named block: the new point declaration was rejected by the
    /// upstream whitelist with `Error::Compatibility(TOOL_POINT)`.
    Blocked {
        diagnostic_debug: String,
        diagnostic_display: String,
        minimal_manifest: String,
    },
    Failed {
        stage: &'static str,
        reason: String,
    },
}

impl VerifyExit {
    fn failed(stage: &'static str, reason: impl Into<String>) -> Self {
        VerifyExit::Failed { stage, reason: reason.into() }
    }
}

fn fail_if<T>(result: Result<T, String>, stage: &'static str) -> Result<T, VerifyExit> {
    result.map_err(|reason| VerifyExit::failed(stage, reason))
}

fn value_str(value: &serde_json::Value) -> String {
    value.as_str().unwrap_or_default().to_string()
}

/// Stage `real_generation`: the prepared bytes are distinct, admit through the
/// public bounded path and execute the fixture input to the expected outputs.
fn stage_real_generation(loaded: &Loaded, receipt: &mut serde_json::Value) -> Result<(), VerifyExit> {
    let abc_a = &loaded.abc[PACKAGE_A];
    let abc_b = &loaded.abc[PACKAGE_B];
    if abc_a == abc_b {
        return Err(VerifyExit::failed(
            STAGE_GENERATION,
            "prepared A/B ABC bytes are identical",
        ));
    }
    let check = |bytes: &[u8], expected: &str| -> Result<serde_json::Value, String> {
        let (output, steps) = run_public_path(bytes, INPUT)?;
        if output != expected {
            return Err(format!("executed {output:?}, expected {expected:?}"));
        }
        Ok(serde_json::json!({"output": output, "steps": steps}))
    };
    let a = fail_if(check(abc_a, EXPECTED_A), STAGE_GENERATION)?;
    let b = fail_if(check(abc_b, EXPECTED_B), STAGE_GENERATION)?;
    receipt["stages"][STAGE_GENERATION] = serde_json::json!({
        "ok": true,
        "abc_a": a,
        "abc_b": b,
        "note": "public bounded decode/verify/execute of the prepared bytes; proves bytecode execution only",
    });
    Ok(())
}

/// The outcome of the new-point admission attempt.
enum Admission {
    /// Both packs succeeded; the full chain (stages 3 and 4) must run.
    Accepted,
    /// `pack_apepkg` rejected the declaration; carries the first rejection.
    Rejected { error_debug: String, error_display: String },
}

/// Stage `new_point_admission`: register the host-side point descriptor and
/// attempt `pack_apepkg` for A and B, recording the raw diagnostics.
fn stage_new_point_admission(
    loaded: &Loaded,
    receipt: &mut serde_json::Value,
    packed_dir: &Path,
) -> Result<Admission, VerifyExit> {
    // Host-side registration of the new point succeeds: admission is gated by
    // the package declaration whitelist inside auto-ape, not by the registry.
    let reg = registry_with(&[(TOOL_POINT, &[Payload::Abc])]);
    let register_ok = reg.get(TOOL_POINT).is_some();
    let manifest_root = loaded.packages_dir.join("manifests");
    let payload_root = loaded.packages_dir.join("payloads");
    let pack_a = pack_apepkg(
        &manifest_root.join(PACKAGE_A).join("plugin.atom"),
        &payload_root.join(PACKAGE_A),
        &packed_dir.join(format!("{PACKAGE_A}.apepkg")),
    );
    let pack_b = pack_apepkg(
        &manifest_root.join(PACKAGE_B).join("plugin.atom"),
        &payload_root.join(PACKAGE_B),
        &packed_dir.join(format!("{PACKAGE_B}.apepkg")),
    );
    let a_json = pack_record(&pack_a);
    let b_json = pack_record(&pack_b);
    receipt["stages"][STAGE_ADMISSION] = serde_json::json!({
        "register_ok": register_ok,
        "pack_a": a_json,
        "pack_b": b_json,
        "minimal_manifest": loaded.manifests[PACKAGE_A],
    });
    match (pack_a, pack_b) {
        (Ok(()), Ok(())) => Ok(Admission::Accepted),
        (Err(e), _) | (_, Err(e)) => Ok(Admission::Rejected {
            error_debug: format!("{e:?}"),
            error_display: format!("{e}"),
        }),
    }
}

/// Control stage (runs in BOTH branches): the already-supported
/// `tool.command/v1` packs, installs and reads from the catalog, proving the
/// existing package API works. It can never close the new-point admission.
fn stage_tool_command_control(
    loaded: &Loaded,
    root: &Path,
    receipt: &mut serde_json::Value,
) -> Result<(), VerifyExit> {
    let packed_dir = root.join("packed");
    fs::create_dir_all(&packed_dir)
        .map_err(|e| VerifyExit::failed(STAGE_CONTROL, e.to_string()))?;
    let manifest_root = loaded.packages_dir.join("manifests");
    let payload_root = loaded.packages_dir.join("payloads");
    let repack_path = packed_dir.join(format!("{PACKAGE_CONTROL}.apepkg"));
    fail_if(
        pack_apepkg(
            &manifest_root.join(PACKAGE_CONTROL).join("plugin.atom"),
            &payload_root.join(PACKAGE_CONTROL),
            &repack_path,
        )
        .map_err(|e| format!("control pack rejected: {e}")),
        STAGE_CONTROL,
    )?;
    let repack_sha = fail_if(sha256_file(&repack_path), STAGE_CONTROL)?;
    let prepared_sha =
        value_str(&loaded.prepare["packages"][PACKAGE_CONTROL]["sha256"]);
    let repack_matches = !prepared_sha.is_empty() && repack_sha == prepared_sha;

    // Install the freshly packed control package into a dedicated host home
    // and read it back through the catalog.
    let home = root.join("control-home");
    let reg = registry_with(&[(CONTROL_POINT, &[Payload::Resource, Payload::Source, Payload::Abc])]);
    let sdk = fail_if(
        ApeHostSdk::open(HOST_ID, &home, reg).map_err(|e| format!("host open failed: {e}")),
        STAGE_CONTROL,
    )?;
    fail_if(
        sdk.sideload(&repack_path).map_err(|e| format!("control sideload rejected: {e}")),
        STAGE_CONTROL,
    )?;
    let (pkg, contrib, generation) = fail_if(
        sdk.select_contribution(CONTROL_POINT, SELECTOR_CONTROL)
            .map_err(|e| format!("control select rejected: {e}"))
            .and_then(|opt| opt.ok_or_else(|| "control contribution not selected".to_string())),
        STAGE_CONTROL,
    )?;
    let abc_control_sha = sha256_hex(&loaded.abc[PACKAGE_CONTROL]);
    let payload = fail_if(
        sdk.store()
            .read_contribution_payload(&pkg, &contrib)
            .map_err(|e| format!("control payload read failed: {e}")),
        STAGE_CONTROL,
    )?;
    let payload_sha = sha256_hex(&payload);
    let identity_ok = pkg.id() == PACKAGE_CONTROL
        && contrib.id == CONTRIBUTION_ID
        && contrib.point == CONTROL_POINT
        && contrib.digest == abc_control_sha
        && payload_sha == abc_control_sha
        && repack_matches;
    if !identity_ok {
        return Err(VerifyExit::failed(
            STAGE_CONTROL,
            format!(
                "control package identity mismatch: id={} contrib={} point={} digest={} payload_sha={payload_sha} repack_matches={repack_matches}",
                pkg.id(),
                contrib.id,
                contrib.point,
                contrib.digest == abc_control_sha
            ),
        ));
    }
    receipt["stages"][STAGE_CONTROL] = serde_json::json!({
        "ok": true,
        "repacked_sha256": repack_sha,
        "prepared_sha256": prepared_sha,
        "repack_matches_prepared": repack_matches,
        "package_id": pkg.id(),
        "contribution_id": contrib.id,
        "generation": generation,
        "contribution_digest": contrib.digest,
        "payload_matches_prepared": payload_sha == abc_control_sha,
        "note": "already-supported point control; proves the package API only",
    });
    receipt["artifacts"]["control_apepkg_prepared_sha256"] = serde_json::json!(prepared_sha);
    receipt["artifacts"]["control_apepkg_repacked_sha256"] = serde_json::json!(repack_sha);
    Ok(())
}

/// Selection + payload read with identity checks; the shared lens for stages
/// 3 and 4.
fn describe_selection(
    sdk: &ApeHostSdk,
    selector: &str,
    expected_abc_sha: &str,
) -> Result<serde_json::Value, String> {
    let (pkg, contrib, generation) = sdk
        .select_contribution(TOOL_POINT, selector)
        .map_err(|e| format!("select {selector} rejected: {e}"))?
        .ok_or_else(|| format!("select {selector} returned nothing"))?;
    let payload = sdk
        .store()
        .read_contribution_payload(&pkg, &contrib)
        .map_err(|e| format!("payload read {selector} failed: {e}"))?;
    let payload_sha = sha256_hex(&payload);
    Ok(serde_json::json!({
        "package_id": pkg.id(),
        "package_root_digest": pkg.digest(),
        "contribution_id": contrib.id,
        "point": contrib.point,
        "selector": selector,
        "generation": generation,
        "contribution_digest": contrib.digest,
        "digest_matches_prepared": contrib.digest == expected_abc_sha,
        "payload_sha256": payload_sha,
        "payload_matches_prepared": payload_sha == expected_abc_sha,
    }))
}

/// Stage `install_retrieve` (pass branch only).
fn stage_install_retrieve(
    loaded: &Loaded,
    root: &Path,
    receipt: &mut serde_json::Value,
) -> Result<(), VerifyExit> {
    let packed_dir = root.join("packed");
    let home = root.join("host-home");
    let reg = registry_with(&[(TOOL_POINT, &[Payload::Abc])]);
    let sdk = fail_if(
        ApeHostSdk::open(HOST_ID, &home, reg).map_err(|e| format!("host open failed: {e}")),
        STAGE_INSTALL,
    )?;
    fail_if(
        sdk.sideload(&packed_dir.join(format!("{PACKAGE_A}.apepkg")))
            .map_err(|e| format!("sideload A rejected: {e}")),
        STAGE_INSTALL,
    )?;
    fail_if(
        sdk.sideload(&packed_dir.join(format!("{PACKAGE_B}.apepkg")))
            .map_err(|e| format!("sideload B rejected: {e}")),
        STAGE_INSTALL,
    )?;

    let sha_a = sha256_hex(&loaded.abc[PACKAGE_A]);
    let sha_b = sha256_hex(&loaded.abc[PACKAGE_B]);

    // Fresh install: both packages selectable by their independent selectors.
    let fresh_a = fail_if(
        describe_selection(&sdk, SELECTOR_A, &sha_a),
        STAGE_INSTALL,
    )?;
    let fresh_b = fail_if(
        describe_selection(&sdk, SELECTOR_B, &sha_b),
        STAGE_INSTALL,
    )?;
    let fresh_ok = value_str(&fresh_a["package_id"]) == PACKAGE_A
        && value_str(&fresh_a["contribution_id"]) == CONTRIBUTION_ID
        && value_str(&fresh_b["package_id"]) == PACKAGE_B
        && value_str(&fresh_b["contribution_id"]) == CONTRIBUTION_ID
        && fresh_a["digest_matches_prepared"].as_bool() == Some(true)
        && fresh_b["digest_matches_prepared"].as_bool() == Some(true)
        && fresh_a["payload_matches_prepared"].as_bool() == Some(true)
        && fresh_b["payload_matches_prepared"].as_bool() == Some(true)
        // `generation` is the store's catalog revision counter (store.rs
        // apply_with bumps it per command), so the first fresh install in an
        // empty home gets 1 and the second gets 2 — not 1 for both. Expect the
        // monotonic install order instead.
        && fresh_a["generation"].as_u64() == Some(1)
        && fresh_b["generation"].as_u64() == Some(2);
    if !fresh_ok {
        return Err(VerifyExit::failed(
            STAGE_INSTALL,
            format!("fresh install identity mismatch: a={fresh_a} b={fresh_b}"),
        ));
    }

    // Revoke A: selection returns the permission rejection and no executable
    // contribution is obtainable; B stays untouched.
    fail_if(
        sdk.revoke(PACKAGE_A).map_err(|e| format!("revoke A failed: {e}")),
        STAGE_INSTALL,
    )?;
    let revoked_a = match sdk.select_contribution(TOOL_POINT, SELECTOR_A) {
        Err(e) => serde_json::json!({
            "ok": true,
            "error_debug": format!("{e:?}"),
            "error_display": format!("{e}"),
        }),
        Ok(Some(_)) => {
            serde_json::json!({"ok": false, "error": "revoked contribution still selectable"})
        }
        Ok(None) => serde_json::json!({
            "ok": false,
            "error": "revoked contribution vanished instead of reporting the rejection"
        }),
    };
    if revoked_a["ok"].as_bool() != Some(true) {
        return Err(VerifyExit::failed(
            STAGE_INSTALL,
            format!("revoked A is still obtainable: {revoked_a}"),
        ));
    }
    let b_while_revoked = fail_if(
        describe_selection(&sdk, SELECTOR_B, &sha_b),
        STAGE_INSTALL,
    )?;

    // Re-authorize A: selection works again.
    fail_if(
        sdk.authorize(PACKAGE_A).map_err(|e| format!("authorize A failed: {e}")),
        STAGE_INSTALL,
    )?;
    let reauth_a = fail_if(
        describe_selection(&sdk, SELECTOR_A, &sha_a),
        STAGE_INSTALL,
    )?;

    // Reopen the same host: a fresh SDK instance must still distinguish A and B.
    let reg2 = registry_with(&[(TOOL_POINT, &[Payload::Abc])]);
    let reopened = fail_if(
        ApeHostSdk::open(HOST_ID, &home, reg2).map_err(|e| format!("host reopen failed: {e}")),
        STAGE_INSTALL,
    )?;
    let reopened_a = fail_if(
        describe_selection(&reopened, SELECTOR_A, &sha_a),
        STAGE_INSTALL,
    )?;
    let reopened_b = fail_if(
        describe_selection(&reopened, SELECTOR_B, &sha_b),
        STAGE_INSTALL,
    )?;
    let reopened_ok = value_str(&reopened_a["package_id"]) == PACKAGE_A
        && value_str(&reopened_b["package_id"]) == PACKAGE_B
        && reopened_a["generation"].as_u64() == reauth_a["generation"].as_u64()
        && reopened_b["generation"].as_u64() == b_while_revoked["generation"].as_u64()
        && reopened_a["payload_matches_prepared"].as_bool() == Some(true)
        && reopened_b["payload_matches_prepared"].as_bool() == Some(true);
    if !reopened_ok {
        return Err(VerifyExit::failed(
            STAGE_INSTALL,
            format!("reopened host identity mismatch: a={reopened_a} b={reopened_b}"),
        ));
    }

    let ape_a_sha = fail_if(
        sha256_file(&packed_dir.join(format!("{PACKAGE_A}.apepkg"))),
        STAGE_INSTALL,
    )?;
    let ape_b_sha = fail_if(
        sha256_file(&packed_dir.join(format!("{PACKAGE_B}.apepkg"))),
        STAGE_INSTALL,
    )?;
    receipt["stages"][STAGE_INSTALL] = serde_json::json!({
        "ok": true,
        "fresh": {"a": fresh_a, "b": fresh_b},
        "revoke_a": revoked_a,
        "b_while_a_revoked": b_while_revoked,
        "reauthorized_a": reauth_a,
        "reopened": {"a": reopened_a, "b": reopened_b},
    });
    receipt["artifacts"]["package_a_apepkg_sha256"] = serde_json::json!(ape_a_sha);
    receipt["artifacts"]["package_b_apepkg_sha256"] = serde_json::json!(ape_b_sha);
    Ok(())
}

/// Stage `real_execution` (pass branch only): the installed bytes run through
/// the public bounded path; negative controls keep the execution count at the
/// recorded values.
fn stage_real_execution(
    loaded: &Loaded,
    root: &Path,
    receipt: &mut serde_json::Value,
) -> Result<(), VerifyExit> {
    let home = root.join("host-home");
    let reg = registry_with(&[(TOOL_POINT, &[Payload::Abc])]);
    let sdk = fail_if(
        ApeHostSdk::open(HOST_ID, &home, reg).map_err(|e| format!("host open failed: {e}")),
        STAGE_EXECUTION,
    )?;
    let mut executions: BTreeMap<String, u64> = BTreeMap::from([
        (PACKAGE_A.to_string(), 0),
        (PACKAGE_B.to_string(), 0),
    ]);

    // Dispatch = select on the current authorization -> read the installed
    // bytes -> admit through the public bounded path -> execute.
    let mut dispatch = |package: &str,
                    selector: &str,
                    expected: &str|
     -> Result<serde_json::Value, String> {
        let (pkg, contrib, generation) = sdk
            .select_contribution(TOOL_POINT, selector)
            .map_err(|e| format!("select {selector} rejected: {e}"))?
            .ok_or_else(|| format!("select {selector} returned nothing"))?;
        if pkg.id() != package {
            return Err(format!("select {selector} returned package {}", pkg.id()));
        }
        let bytes = sdk
            .store()
            .read_contribution_payload(&pkg, &contrib)
            .map_err(|e| format!("payload read {selector} failed: {e}"))?;
        let (output, steps) = run_public_path(&bytes, INPUT)?;
        if output != expected {
            return Err(format!("{package} executed {output:?}, expected {expected:?}"));
        }
        let entry = executions.entry(package.to_string()).or_insert(0);
        *entry += 1;
        Ok(serde_json::json!({
            "output": output,
            "steps": steps,
            "generation": generation,
            "payload_sha256": sha256_hex(&bytes),
            "payload_matches_prepared": sha256_hex(&bytes) == sha256_hex(&loaded.abc[package]),
        }))
    };

    let exec_a = fail_if(dispatch(PACKAGE_A, SELECTOR_A, EXPECTED_A), STAGE_EXECUTION)?;
    let exec_b = fail_if(dispatch(PACKAGE_B, SELECTOR_B, EXPECTED_B), STAGE_EXECUTION)?;

    // Negative control: an invalid payload must be rejected before execution.
    let mut corrupted = loaded.abc[PACKAGE_A].clone();
    let cut = corrupted.len() / 2;
    for byte in corrupted.iter_mut().skip(cut).take(32) {
        *byte = 0;
    }
    let invalid = if corrupted == loaded.abc[PACKAGE_A] {
        serde_json::json!({"ok": false, "error": "corruption produced identical bytes"})
    } else {
        match load_and_admit(&corrupted) {
            Err(e) => serde_json::json!({"ok": true, "error_debug": e}),
            Ok(_) => {
                serde_json::json!({"ok": false, "error": "invalid payload admitted by the public path"})
            }
        }
    };
    if invalid["ok"].as_bool() != Some(true) {
        return Err(VerifyExit::failed(
            STAGE_EXECUTION,
            format!("invalid payload was not rejected: {invalid}"),
        ));
    }

    // Negative control: dispatch after revoke must stop before execution.
    fail_if(
        sdk.revoke(PACKAGE_B).map_err(|e| format!("revoke B failed: {e}")),
        STAGE_EXECUTION,
    )?;
    let dispatch_after_revoke = match sdk.select_contribution(TOOL_POINT, SELECTOR_B) {
        Err(e) => serde_json::json!({
            "ok": true,
            "error_debug": format!("{e:?}"),
            "error_display": format!("{e}"),
            "executions_b": executions[PACKAGE_B],
        }),
        Ok(Some(_)) => serde_json::json!({"ok": false, "error": "dispatched although revoked"}),
        Ok(None) => serde_json::json!({
            "ok": false,
            "error": "revoked contribution vanished instead of reporting the rejection"
        }),
    };
    let revoke_ok = dispatch_after_revoke["ok"].as_bool() == Some(true)
        && dispatch_after_revoke["executions_b"].as_u64() == Some(1)
        && executions[PACKAGE_B] == 1
        && executions[PACKAGE_A] == 1;
    if !revoke_ok {
        return Err(VerifyExit::failed(
            STAGE_EXECUTION,
            format!("dispatch after revoke was not blocked: {dispatch_after_revoke}"),
        ));
    }

    receipt["stages"][STAGE_EXECUTION] = serde_json::json!({
        "ok": true,
        "a": exec_a,
        "b": exec_b,
        "executions": executions,
        "invalid_payload": invalid,
        "dispatch_after_revoke": dispatch_after_revoke,
        "note": "bytes read from the installed packages; public bounded load/execute with the fixture budgets",
    });
    Ok(())
}

fn run_stages(
    loaded: &Loaded,
    root: &Path,
    receipt: &mut serde_json::Value,
) -> Result<(), VerifyExit> {
    stage_real_generation(loaded, receipt)?;
    let packed_dir = root.join("packed");
    fs::create_dir_all(&packed_dir)
        .map_err(|e| VerifyExit::failed(STAGE_ADMISSION, e.to_string()))?;
    let admission = stage_new_point_admission(loaded, receipt, &packed_dir)?;
    stage_tool_command_control(loaded, root, receipt)?;
    match admission {
        Admission::Accepted => {
            stage_install_retrieve(loaded, root, receipt)?;
            stage_real_execution(loaded, root, receipt)?;
            Ok(())
        }
        Admission::Rejected { error_debug, error_display } => {
            receipt["diagnostic_debug"] = serde_json::json!(error_debug);
            receipt["diagnostic_display"] = serde_json::json!(error_display);
            receipt["minimal_manifest"] = serde_json::json!(loaded.manifests[PACKAGE_A]);
            let expected =
                error_debug.starts_with("Compatibility(") && error_debug.contains(TOOL_POINT);
            if expected {
                Err(VerifyExit::Blocked {
                    diagnostic_debug: error_debug,
                    diagnostic_display: error_display,
                    minimal_manifest: loaded.manifests[PACKAGE_A].clone(),
                })
            } else {
                Err(VerifyExit::failed(
                    STAGE_ADMISSION,
                    format!("unexpected rejection kind: {error_display}"),
                ))
            }
        }
    }
}

fn cmd_verify(root: &Path, packages: &Path) -> i32 {
    if let Err(e) = fs::create_dir_all(root) {
        eprintln!("verify: cannot create {}: {e}", root.display());
        return 2;
    }
    let mut receipt = new_receipt();
    let loaded = match load_prepared(packages) {
        Ok(loaded) => loaded,
        Err(reason) => {
            return finish_receipt(&mut receipt, root, "failed", None, Some(&reason));
        }
    };
    // Bind the receipt to the prepared evidence.
    for package in [PACKAGE_A, PACKAGE_B] {
        receipt["artifacts"][format!("source_{package}_sha256")] =
            loaded.prepare["sources"][package]["sha256"].clone();
        receipt["artifacts"][format!("abc_{package}_sha256")] =
            loaded.prepare["abc"][package]["sha256"].clone();
        receipt["artifacts"][format!("abc_{package}_size")] =
            loaded.prepare["abc"][package]["size"].clone();
    }
    match run_stages(&loaded, root, &mut receipt) {
        Ok(()) => finish_receipt(&mut receipt, root, "pass", None, None),
        Err(VerifyExit::Blocked {
            diagnostic_debug,
            diagnostic_display,
            minimal_manifest,
        }) => {
            receipt["diagnostic_debug"] = serde_json::json!(diagnostic_debug);
            receipt["diagnostic_display"] = serde_json::json!(diagnostic_display);
            receipt["minimal_manifest"] = serde_json::json!(minimal_manifest);
            finish_receipt(
                &mut receipt,
                root,
                "ape_public_path_blocked",
                Some(STAGE_ADMISSION),
                Some(&format!(
                    "the public package path blocks the {TOOL_POINT} declaration: {diagnostic_display}"
                )),
            )
        }
        Err(VerifyExit::Failed { stage, reason }) => {
            finish_receipt(&mut receipt, root, "failed", Some(stage), Some(&reason))
        }
    }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

fn parse_out(args: &[String]) -> Result<PathBuf, String> {
    match args {
        [flag, value] if flag == "--out" => Ok(PathBuf::from(value)),
        _ => Err("musk-ape-public-probe prepare --out <dir>".into()),
    }
}

fn parse_root_packages(args: &[String]) -> Result<(PathBuf, PathBuf), String> {
    match args {
        [r, root, p, packages] if r == "--root" && p == "--packages" => {
            Ok((PathBuf::from(root), PathBuf::from(packages)))
        }
        _ => Err("musk-ape-public-probe verify --root <home> --packages <dir>".into()),
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let exit = match args.get(1).map(String::as_str) {
        Some("prepare") => match parse_out(&args[2..]) {
            Ok(out) => match cmd_prepare(&out) {
                Ok(()) => 0,
                Err(reason) => {
                    eprintln!("prepare: {reason}");
                    1
                }
            },
            Err(usage) => {
                eprintln!("usage: {usage}");
                2
            }
        },
        Some("verify") => match parse_root_packages(&args[2..]) {
            Ok((root, packages)) => cmd_verify(&root, &packages),
            Err(usage) => {
                eprintln!("usage: {usage}");
                2
            }
        },
        _ => {
            eprintln!(
                "usage: musk-ape-public-probe prepare --out <dir> | verify --root <home> --packages <dir>"
            );
            2
        }
    };
    std::process::exit(exit);
}
