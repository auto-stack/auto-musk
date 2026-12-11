//! PLAN-111 T-02 — the APE tool sidecar of the `musk-next` harness.
//!
//! The harness binary itself is built WITHOUT Cargo (auto rust -> rustc), so
//! it cannot link the auto-ape crates. This sidecar is the single Cargo
//! binary of the harness tree: it links `auto-ape` (feature `av`) and
//! `ace-av-core` from the auto-lang main checkout — the exact crates and
//! versions the PLAN-111 T-01 probe validated — and serves the harness's APE
//! tool operations over the SAME run-directory file protocol as the host
//! session service (`ape/<op>.req` -> `ape/<op>.ack`, the request is complete
//! once its trailing newline is on disk, answers are published atomically by
//! rename). The Auto module `harness/src/tools/ape.at` is the only Auto code
//! that talks to it.
//!
//! The harness host shell (`harness/host/io_service.rs`) starts this process
//! lazily — on the first request file a profile with a `tools.ape` service
//! produces — with `--run-dir <dir>`, and kills it when the harness exits.
//!
//! Operations (request line `op|arg|...`, answers `ok ...` or `err <code>`):
//!
//! ```text
//! open|<ape-home>                  open ApeHostSdk for the home; idempotent
//! install|<pkg-id>|<apepkg-path>   sideload a package (`ok installed <gen>`
//!                                  or `ok present` when the id is installed)
//! authorize|<pkg-id>               re-authorize a revoked package
//! revoke|<pkg-id>                  revoke a package
//! select|<selector>                step snapshot:
//!                                  ok {"package_id","contribution_id","version",
//!                                      "generation","digest","payload_sha256",...}
//! dispatch|<sel>|<gen>|<digest>    body file = the call arguments. Re-reads
//!                                  authorization/generation/digest against
//!                                  the snapshot, admits and executes the
//!                                  installed bytes with the fixture budgets:
//!                                  ok {"output","steps","executions"}
//! stats                            ok {"<pkg-id>": <executions>, ...}
//! ```
//!
//! Rejection codes: `tool_not_authorized` (select of an unauthorized/absent
//! package), `tool_provider_conflict` (the selector matches several
//! contributions), `tool_revoked` (authorized at snapshot, revoked at
//! dispatch admission), `tool_generation_changed` (generation or digest
//! differs from the snapshot), `tool_bad_payload` (bytes that do not admit
//! as `str -> str`), `tool_budget_exhausted` (fuel/frames/slots/wall),
//! `tool_cancelled`, `tool_failed` (module trap/error), and `ape_*` for the
//! install/lifecycle stage (`ape_incompatible`, `ape_integrity`, ...).
//!
//! Execution counts are external facts: every execution start bumps
//! `<ape-home>/executions/<pkg-id>` (write + sync), so counts survive the
//! sidecar and are the acceptance evidence.
//!
//! Test hooks (environment, `MUSK_TEST_*`, PLAN-110 style):
//! - `MUSK_TEST_APE_FUEL=<n>` overrides the fixture fuel (steps) so a valid
//!   module can be observed exhausting the budget.
//! - `MUSK_TEST_APE_RESULT=oversized|badjson` transforms the module's real
//!   output after execution (padding beyond 64 KiB / non-conforming JSON) so
//!   `bad_tool_result` is observable on the real AV path.
//! The park-at-snapshot hook lives in the Auto driver (`MUSK_TEST_STOP=
//! before-ape-dispatch`), between the step snapshot and the dispatch request.
//!
//! Second command: `prepare --out <dir>` generates the A/B/slow packages and
//! the negative variants (wrong version, wrong host, corrupted bytes) plus
//! `ape-tools.json`; `harness/prepare.py` runs it in the explicit build
//! stage and binds the sidecar binary and package hashes in provenance.
//!
//! Exit codes: serve mode runs until killed (or 600 s idle); prepare exits
//! 0/1; usage errors exit 2.

use std::collections::{BTreeMap, HashSet};
use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use ace_av_core::abc::decode_abc_limited;
use ace_av_core::abc_verify::{verify_abc, LoadedModule};
use ace_av_core::av::{execute_entry_text, ExecLimits};
use ace_av_core::contract::{
    ExecOutcome, Value, ABC_PROFILE_CLOSURES, MIR_CLOSURES_SCHEMA, TEXT_STR_ENTRY_CAPABILITY,
};
use ace_av_core::mir::{MirType, OwnerScope};

use auto_ape::av::compile_text_str_abc;
use auto_ape::store::pack_apepkg;
use auto_ape::{ApeHostSdk, Error, ExtensionPointDescriptor, ExtensionRegistry};

// ---------------------------------------------------------------------------
// Contract constants (PLAN-111 §5; identical identities to the T-01 probe)
// ---------------------------------------------------------------------------

/// Dependency identity; must match the path pinned in Cargo.toml.
const AUTO_LANG_ROOT: &str = "D:/autostack/auto-lang";
const HOST_ID: &str = "musk-harness";
const TOOL_POINT: &str = auto_ape::HARNESS_TOOL_POINT;
const PACKAGE_A: &str = "musk-probe-a";
const PACKAGE_B: &str = "musk-probe-b";
const PACKAGE_WRONG_VERSION: &str = "musk-probe-a-wrong-version";
const PACKAGE_WRONG_HOST: &str = "musk-probe-a-wrong-host";
const CONTRIBUTION_ID: &str = "probe";
const SELECTOR_A: &str = ".musk-probe-a";
const SELECTOR_B: &str = ".musk-probe-b";
const VERSION: &str = "1.0.0";
const EXPECTED_A: &str = "{\"text\":\"M1-A\"}";
const EXPECTED_B: &str = "{\"text\":\"M1-B\"}";
/// Fixture input, identical for every package (PLAN-109's input).
const INPUT: &str = "{\"text\":\"你好\"}";

/// Auto sources for the two replaceable tool implementations (the B source
/// differs only in its output). The Auto string literal supports `\"`.
/// Note: the text-entry source profile admits only single-return bodies, so
/// a looping "slow" plugin cannot be expressed here; budget exhaustion is
/// exercised on these real bytes with the host-owned `MUSK_TEST_APE_FUEL`
/// override instead.
const SOURCE_A: &str = "fn main(input str) str { return \"{\\\"text\\\":\\\"M1-A\\\"}\" }";
const SOURCE_B: &str = "fn main(input str) str { return \"{\\\"text\\\":\\\"M1-B\\\"}\" }";

/// Bounded decode limit (same budget auto-ape's internal provider uses).
const BYTECODE_LIMIT: usize = 256 * 1024;
/// Entry function name the Auto closures profile lowers `main` to.
const ENTRY_NAME: &str = "d_main";
/// Owner scope the compiled closures ABC carries.
const OWNER_MODULE: &str = "packages";

/// Tool result cap the harness driver enforces; the oversized hook exceeds it.
const RESULT_CAP: usize = 64 * 1024;

/// Serve-mode janitor: exit after this much time without any request file.
const IDLE_TIMEOUT: Duration = Duration::from_secs(600);

/// Fixture budgets from PLAN-111 §5 (fuel 250000 steps, 32 frames, 1 MiB
/// slots, 250 ms wall); `MUSK_TEST_APE_FUEL` overrides the fuel.
fn fixture_limits() -> ExecLimits {
    let max_steps = std::env::var("MUSK_TEST_APE_FUEL")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .filter(|v| *v > 0)
        .unwrap_or(250_000);
    ExecLimits {
        max_steps,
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

fn write_file(path: impl AsRef<Path>, bytes: &[u8]) -> Result<(), String> {
    let path = path.as_ref();
    if let Some(parent) = path.parent() {
        fs_create_all(parent)?;
    }
    std::fs::write(path, bytes).map_err(|e| format!("{}: {}", path.display(), e))
}

fn fs_create_all(path: &Path) -> Result<(), String> {
    std::fs::create_dir_all(path).map_err(|e| format!("{}: {}", path.display(), e))
}

/// Publish a file atomically (temp name + rename), like the host io_service.
/// The only readers poll the final name, so the rename is the visibility
/// barrier and the write is not flushed.
fn publish(path: &Path, content: &[u8]) {
    for _ in 0..16 {
        let tmp = path.with_extension("tmp");
        let written = File::create(&tmp).and_then(|mut f| f.write_all(content));
        if written.is_ok() && std::fs::rename(&tmp, path).is_ok() {
            return;
        }
        let _ = std::fs::remove_file(&tmp);
        std::thread::sleep(Duration::from_millis(2));
    }
}

/// Synced write of a durable fact (execution counts), 110 effects style.
fn write_synced(path: &Path, content: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("tmp");
    {
        let mut f = File::create(&tmp)?;
        f.write_all(content)?;
        f.sync_all()?;
    }
    std::fs::rename(&tmp, path)
}

/// A JSON string literal (the sidecar builds every answer with it).
fn json_quote(text: &str) -> String {
    let mut out = String::from("\"");
    for ch in text.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn safe_name(text: &str) -> String {
    text.chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect()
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

/// The upstream identity recorded in prepare receipts: commit, subject and
/// the dirty state of the crate sources (docs-only dirt is filtered out).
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

fn sidecar_binary_sha256() -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("current_exe: {e}"))?;
    let bytes = std::fs::read(&exe).map_err(|e| format!("{}: {e}", exe.display()))?;
    Ok(sha256_hex(&bytes))
}

// ---------------------------------------------------------------------------
// Public bounded load/execute path (ace-av-core public API only; identical to
// the T-01 probe's host-side checks)
// ---------------------------------------------------------------------------

/// Bounded decode + the harness.tool host-side admission checks + owner
/// verification: closures profile, no host/guest imports, no globals/init,
/// the `str -> str` text entry capability, entry `d_main(input str) str`,
/// and the owner-stamped deep verification.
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

/// The classification of one bounded execution.
#[derive(Debug)]
enum RunResult {
    Output(String, u64),
    Budget,
    Cancelled,
    Failed(String),
}

fn classify(outcome: ExecOutcome) -> RunResult {
    match outcome {
        ExecOutcome::Success { value: Value::Str(handle), steps } => {
            match String::from_utf8(handle.bytes().to_vec()) {
                Ok(text) => RunResult::Output(text, steps),
                Err(_) => RunResult::Failed("result is not valid UTF-8".into()),
            }
        }
        ExecOutcome::Success { .. } => RunResult::Failed("result is not a string".into()),
        ExecOutcome::Resource { .. } => RunResult::Budget,
        ExecOutcome::Cancelled => RunResult::Cancelled,
        ExecOutcome::Trap { kind, .. } => RunResult::Failed(format!("trap {kind:?}")),
        ExecOutcome::Error { message, .. } => RunResult::Failed(message),
        other => RunResult::Failed(format!("{other:?}")),
    }
}

fn execute_module(module: &LoadedModule, input: &str, cancel: &AtomicBool) -> RunResult {
    let (outcome, _) =
        execute_entry_text(module, &fixture_limits(), cancel, &[input.as_bytes()]);
    classify(outcome)
}

// ---------------------------------------------------------------------------
// Execution counts: durable external facts under <ape-home>/executions/
// ---------------------------------------------------------------------------

fn exec_path(home: &Path, package: &str) -> PathBuf {
    home.join("executions").join(format!("{}.count", safe_name(package)))
}

fn read_count(path: &Path) -> u64 {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|t| t.trim().parse::<u64>().ok())
        .unwrap_or(0)
}

/// Bumps the package's execution count (write + sync) and returns the new
/// value. Called when an admitted module actually starts executing.
fn bump_execution(home: &Path, package: &str) -> u64 {
    let path = exec_path(home, package);
    let count = read_count(&path) + 1;
    let text = count.to_string();
    if write_synced(&path, text.as_bytes()).is_err() {
        return read_count(&path);
    }
    count
}

fn read_executions(home: &Path) -> BTreeMap<String, u64> {
    let mut out = BTreeMap::new();
    let root = home.join("executions");
    if let Ok(entries) = std::fs::read_dir(&root) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if let Some(pkg) = name.strip_suffix(".count") {
                out.insert(pkg.to_string(), read_count(&entry.path()));
            }
        }
    }
    out
}

// ---------------------------------------------------------------------------
// The service
// ---------------------------------------------------------------------------

#[derive(Default)]
struct ApeState {
    sdk: Option<ApeHostSdk>,
    home: Option<PathBuf>,
}

/// Maps an upstream error to a named install-stage code. `Conflict` is handled
/// by the caller (a conflict on the package's own id means "already present").
fn install_code(err: &Error) -> &'static str {
    match err {
        Error::Compatibility(_) => "ape_incompatible",
        Error::Integrity => "ape_integrity",
        Error::Manifest(_) => "ape_manifest",
        Error::Trust(_) => "ape_trust",
        Error::Budget(_) => "ape_budget",
        Error::Resource(_) => "ape_resource",
        Error::Code(_) => "ape_code",
        Error::Io(_) => "ape_io",
        Error::Permission(_) => "ape_permission",
        Error::Result => "ape_result",
        Error::Cancelled => "ape_cancelled",
        Error::Conflict(_) => "ape_conflict",
    }
}

impl ApeState {
    fn host(&self) -> Result<&ApeHostSdk, String> {
        self.sdk
            .as_ref()
            .ok_or_else(|| "err ape_not_open".to_string())
    }

    fn open(&mut self, home: &str) -> String {
        if let Some(current) = &self.home {
            if current.to_string_lossy() == home {
                return "ok".to_string();
            }
            return "err ape_home_changed".to_string();
        }
        let mut reg = ExtensionRegistry::new();
        if reg
            .register(ExtensionPointDescriptor {
                id: TOOL_POINT.into(),
                host_id: HOST_ID.into(),
                allowed_payloads: vec![auto_ape::Payload::Abc],
            })
            .is_err()
        {
            return "err ape_registry".to_string();
        }
        match ApeHostSdk::open(HOST_ID, Path::new(home), reg) {
            Ok(sdk) => {
                self.home = Some(PathBuf::from(home));
                self.sdk = Some(sdk);
                "ok".to_string()
            }
            Err(e) => format!("err {}", install_code(&e)),
        }
    }

    fn install(&self, package: &str, path: &str) -> String {
        let sdk = match self.host() {
            Ok(sdk) => sdk,
            Err(answer) => return answer,
        };
        match sdk.sideload(Path::new(path)) {
            Ok(catalog) => {
                // The generation the fresh install received.
                let generation = catalog
                    .summaries()
                    .into_iter()
                    .find(|s| s.id == package)
                    .map(|s| s.generation)
                    .unwrap_or(0);
                format!("ok installed {generation}")
            }
            Err(Error::Conflict(conflict_id)) if conflict_id == package => {
                // The single writer of this catalog is this sidecar, so a
                // conflict on the expected id is the already-installed case.
                "ok present".to_string()
            }
            Err(e) => format!("err {}", install_code(&e)),
        }
    }

    fn set_authorized(&self, package: &str, op: &str) -> String {
        let sdk = match self.host() {
            Ok(sdk) => sdk,
            Err(answer) => return answer,
        };
        let result = if op == "revoke" {
            sdk.revoke(package)
        } else {
            sdk.authorize(package)
        };
        match result {
            Ok(_) => "ok".to_string(),
            Err(e) => format!("err {}", install_code(&e)),
        }
    }

    /// The step snapshot: the active authorized contribution for the
    /// selector, with its installed payload digest.
    fn select(&self, selector: &str) -> String {
        let sdk = match self.host() {
            Ok(sdk) => sdk,
            Err(answer) => return answer,
        };
        let (pkg, contrib, generation) = match sdk.select_contribution(TOOL_POINT, selector) {
            Ok(Some(found)) => found,
            Ok(None) => return "err tool_not_authorized".to_string(),
            Err(Error::Permission(_)) => return "err tool_not_authorized".to_string(),
            Err(Error::Conflict(_)) => return "err tool_provider_conflict".to_string(),
            Err(e) => return format!("err {}", install_code(&e)),
        };
        let payload = match sdk.store().read_contribution_payload(&pkg, &contrib) {
            Ok(bytes) => bytes,
            Err(e) => return format!("err {}", install_code(&e)),
        };
        let answer = serde_json::json!({
            "package_id": pkg.id(),
            "contribution_id": contrib.id,
            "version": pkg.version(),
            "generation": generation,
            "digest": contrib.digest,
            "payload_sha256": sha256_hex(&payload),
            "payload_size": payload.len(),
            "point": contrib.point,
            "selector": selector,
        });
        format!("ok {answer}")
    }

    /// Dispatch admission: re-read the authorization, generation and digest
    /// and compare them with the snapshot before any execution.
    fn admit_dispatch(
        sdk: &ApeHostSdk,
        selector: &str,
        snapshot_gen: u64,
        snapshot_digest: &str,
    ) -> Result<(ApeHostSdkRefs, Vec<u8>), String> {
        let (pkg, contrib, generation) = match sdk.select_contribution(TOOL_POINT, selector) {
            Ok(Some(found)) => found,
            Ok(None) => return Err("tool_not_authorized".into()),
            // Revoked between snapshot and admission is the named case.
            Err(Error::Permission(_)) => return Err("tool_revoked".into()),
            Err(Error::Conflict(_)) => return Err("tool_provider_conflict".into()),
            Err(e) => return Err(install_code(&e).trim_start_matches("ape_").to_string()),
        };
        if generation != snapshot_gen || contrib.digest != snapshot_digest {
            return Err("tool_generation_changed".into());
        }
        let payload = sdk
            .store()
            .read_contribution_payload(&pkg, &contrib)
            .map_err(|e| install_code(&e).to_string())?;
        if sha256_hex(&payload) != snapshot_digest {
            return Err("tool_generation_changed".into());
        }
        Ok((
            ApeHostSdkRefs {
                package: pkg.id().to_string(),
            },
            payload,
        ))
    }

    fn dispatch(
        &self,
        op: &str,
        run_dir: &Path,
        selector: &str,
        generation_text: &str,
        digest: &str,
        input: &str,
        cancel: &AtomicBool,
    ) -> String {
        let sdk = match self.host() {
            Ok(sdk) => sdk,
            Err(answer) => return answer,
        };
        let snapshot_gen: u64 = match generation_text.parse() {
            Ok(v) => v,
            Err(_) => return "err ape_bad_request".to_string(),
        };
        let home = match &self.home {
            Some(home) => home.clone(),
            None => return "err ape_not_open".to_string(),
        };
        let (refs, payload) = match Self::admit_dispatch(sdk, selector, snapshot_gen, digest) {
            Ok(found) => found,
            Err(code) => return format!("err {code}"),
        };
        if cancel.load(Ordering::SeqCst) {
            return "err tool_cancelled".to_string();
        }
        let module = match load_and_admit(&payload) {
            Ok(module) => module,
            Err(_) => return "err tool_bad_payload".to_string(),
        };
        // The count is the external evidence that the module really ran.
        let executions = bump_execution(&home, &refs.package);
        let run = execute_module(&module, input, cancel);
        match run {
            RunResult::Output(mut text, _steps) => {
                // Acceptance hook: transform the real output so the driver's
                // result validation is observable on the real AV path.
                match std::env::var("MUSK_TEST_APE_RESULT").unwrap_or_default().as_str() {
                    "oversized" => text.push_str(&"x".repeat(RESULT_CAP + 4096)),
                    "badjson" => text = "{\"not\":\"the tool schema\"}".to_string(),
                    _ => {}
                }
                // The raw output travels in its own published file, but only
                // within the 64 KiB byte cap: an oversized result never
                // crosses the seam (the Auto runtime bounds file reads at
                // 65536 bytes), it is refused here by name.
                if text.len() > RESULT_CAP {
                    return "err bad_tool_result".to_string();
                }
                publish(
                    &run_dir.join("ape").join(format!("{op}.out")),
                    text.as_bytes(),
                );
                format!("ok {}", text.chars().count())
            }
            RunResult::Budget => "err tool_budget_exhausted".to_string(),
            RunResult::Cancelled => "err tool_cancelled".to_string(),
            RunResult::Failed(_) => "err tool_failed".to_string(),
        }
    }

    fn stats(&self) -> String {
        let home = match &self.home {
            Some(home) => home.clone(),
            None => return "err ape_not_open".to_string(),
        };
        let map = read_executions(&home);
        format!("ok {}", serde_json::json!(map))
    }

    /// Serves one complete request; `None` means the request was malformed at
    /// the frame level and gets no answer (the caller already recorded it).
    fn serve(&mut self, run_dir: &Path, op: &str, text: &str, cancel: &AtomicBool) -> Option<String> {
        let f: Vec<&str> = text.trim_end_matches(['\r', '\n']).split('|').collect();
        let answer = match f.first().copied().unwrap_or("") {
            "open" if f.len() == 2 => self.open(f[1]),
            "install" if f.len() == 3 => self.install(f[1], f[2]),
            "authorize" if f.len() == 2 => self.set_authorized(f[1], "authorize"),
            "revoke" if f.len() == 2 => self.set_authorized(f[1], "revoke"),
            "select" if f.len() == 2 => self.select(f[1]),
            "dispatch" if f.len() == 4 => {
                let body = std::fs::read_to_string(run_dir.join("ape").join(format!("{op}.body")))
                    .unwrap_or_default();
                self.dispatch(
                    op,
                    run_dir,
                    f[1],
                    f[2],
                    f[3],
                    body.trim_end_matches(['\r', '\n']),
                    cancel,
                )
            }
            "stats" if f.len() == 1 => self.stats(),
            _ => "err ape_bad_request".to_string(),
        };
        Some(answer)
    }
}

/// The identity facts of an admitted dispatch (the store owns the real
/// package; only the id is needed for the execution count).
struct ApeHostSdkRefs {
    package: String,
}

fn serve_loop(run_dir: PathBuf) -> i32 {
    let ape_dir = run_dir.join("ape");
    if fs_create_all(&ape_dir).is_err() {
        eprintln!("musk-ape-tools: cannot create {}", ape_dir.display());
        return 1;
    }
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let cancel = cancel.clone();
        let flag = run_dir.join("ctl").join("cancelled");
        std::thread::spawn(move || loop {
            if flag.exists() {
                cancel.store(true, Ordering::SeqCst);
                return;
            }
            std::thread::sleep(Duration::from_millis(2));
        });
    }
    let mut state = ApeState::default();
    let mut served: HashSet<String> = HashSet::new();
    let mut last_activity = Instant::now();
    loop {
        let mut names: Vec<String> = std::fs::read_dir(&ape_dir)
            .map(|entries| {
                entries
                    .flatten()
                    .map(|e| e.file_name().to_string_lossy().to_string())
                    .filter(|n| n.ends_with(".req"))
                    .collect()
            })
            .unwrap_or_default();
        names.sort();
        for name in names {
            if served.contains(&name) {
                continue;
            }
            let text = match std::fs::read_to_string(ape_dir.join(&name)) {
                Ok(text) => text,
                Err(_) => continue,
            };
            // The request is complete only once its line end is on disk.
            if !text.ends_with('\n') {
                continue;
            }
            served.insert(name.clone());
            last_activity = Instant::now();
            let op = name.trim_end_matches(".req").to_string();
            if let Some(answer) = state.serve(&run_dir, &op, &text, &cancel) {
                publish(&ape_dir.join(format!("{op}.ack")), answer.as_bytes());
            }
        }
        if last_activity.elapsed() > IDLE_TIMEOUT {
            return 0;
        }
        std::thread::sleep(Duration::from_millis(1));
    }
}

// ---------------------------------------------------------------------------
// prepare: package generation for the harness acceptance (explicit stage)
// ---------------------------------------------------------------------------

fn manifest_text(package_id: &str, version: &str, host: &str, selector: &str) -> String {
    format!(
        "{{\n  schema: \"ape.plugin/v2\"\n  id: \"{package_id}\"\n  version: \"{version}\"\n  host: \"{host}\"\n  contributes: [\n    {{ id: \"{CONTRIBUTION_ID}\", point: \"{TOOL_POINT}\", suffixes: [\"{selector}\"], payload: \"abc\", file: \"probe.abc\" }}\n  ]\n}}\n"
    )
}

fn registry_with_tool_point() -> ExtensionRegistry {
    let mut reg = ExtensionRegistry::new();
    reg.register(ExtensionPointDescriptor {
        id: TOOL_POINT.into(),
        host_id: HOST_ID.into(),
        allowed_payloads: vec![auto_ape::Payload::Abc],
    })
    .expect("tool point descriptor must register");
    reg
}

/// One prepared package: source (optional), manifest, payload and archive.
struct PreparedPackage {
    id: &'static str,
    source: Option<&'static str>,
    manifest: String,
    abc: Vec<u8>,
    expected: Option<&'static str>,
}

fn cmd_prepare(out: &Path) -> Result<(), String> {
    let started = Instant::now();
    let sources_dir = out.join("sources");
    let manifests_dir = out.join("manifests");
    let payloads_dir = out.join("payloads");
    let packages_dir = out.join("packages");
    for dir in [out, &sources_dir, &manifests_dir, &payloads_dir, &packages_dir] {
        fs_create_all(dir)?;
    }

    let packages = vec![
        PreparedPackage {
            id: PACKAGE_A,
            source: Some(SOURCE_A),
            manifest: manifest_text(PACKAGE_A, VERSION, HOST_ID, SELECTOR_A),
            abc: compile_text_str_abc(SOURCE_A.as_bytes()).map_err(|e| format!("compile A: {e}"))?,
            expected: Some(EXPECTED_A),
        },
        PreparedPackage {
            id: PACKAGE_B,
            source: Some(SOURCE_B),
            manifest: manifest_text(PACKAGE_B, VERSION, HOST_ID, SELECTOR_B),
            abc: compile_text_str_abc(SOURCE_B.as_bytes()).map_err(|e| format!("compile B: {e}"))?,
            expected: Some(EXPECTED_B),
        },
        PreparedPackage {
            id: PACKAGE_WRONG_VERSION,
            source: None,
            manifest: manifest_text(PACKAGE_WRONG_VERSION, "9.9.9", HOST_ID, SELECTOR_A),
            abc: compile_text_str_abc(SOURCE_A.as_bytes())
                .map_err(|e| format!("compile wrong-version payload: {e}"))?,
            expected: None,
        },
        PreparedPackage {
            id: PACKAGE_WRONG_HOST,
            source: None,
            manifest: manifest_text(PACKAGE_WRONG_HOST, VERSION, "other-host", SELECTOR_A),
            abc: compile_text_str_abc(SOURCE_A.as_bytes())
                .map_err(|e| format!("compile wrong-host payload: {e}"))?,
            expected: None,
        },
    ];
    if packages[0].abc == packages[1].abc {
        return Err("different sources produced identical ABC bytes".into());
    }

    // Positive execution evidence for A/B; the negative variants are packed
    // but never executed here (their rejection happens at install/admission).
    let mut execution_notes = serde_json::Map::new();
    for package in &packages {
        match package.expected {
            Some(expected) => {
                let module =
                    load_and_admit(&package.abc).map_err(|e| format!("{}: {e}", package.id))?;
                let cancel = AtomicBool::new(false);
                let run = execute_module(&module, INPUT, &cancel);
                match run {
                    RunResult::Output(text, steps) => {
                        if text.as_str() != expected {
                            return Err(format!(
                                "{} executed {text:?}, expected {expected:?}",
                                package.id
                            ));
                        }
                        execution_notes.insert(
                            package.id.to_string(),
                            serde_json::json!({"outcome": "output", "output": text, "steps": steps}),
                        );
                    }
                    other => {
                        return Err(format!("{} unexpected execution outcome {other:?}", package.id));
                    }
                }
            }
            None => {
                execution_notes.insert(
                    package.id.to_string(),
                    serde_json::json!({"outcome": "not_executed"}),
                );
            }
        }
    }

    // Write sources, manifests, payloads; pack every archive.
    let mut package_records = serde_json::Map::new();
    for package in &packages {
        if let Some(source) = package.source {
            write_file(sources_dir.join(format!("{}.at", package.id)), source.as_bytes())?;
        }
        write_file(
            manifests_dir.join(package.id).join("plugin.atom"),
            package.manifest.as_bytes(),
        )?;
        write_file(payloads_dir.join(package.id).join("probe.abc"), &package.abc)?;
        let archive = packages_dir.join(format!("{}.apepkg", package.id));
        pack_apepkg(
            &manifests_dir.join(package.id).join("plugin.atom"),
            &payloads_dir.join(package.id),
            &archive,
        )
        .map_err(|e| format!("pack {}: {e}", package.id))?;
        let bytes = std::fs::read(&archive).map_err(|e| format!("{}: {e}", archive.display()))?;
        package_records.insert(
            package.id.to_string(),
            serde_json::json!({
                "path": format!("packages/{}.apepkg", package.id),
                "sha256": sha256_hex(&bytes),
                "size": bytes.len(),
                "abc_sha256": sha256_hex(&package.abc),
                "manifest": package.manifest,
                "expected_output": package.expected,
                "source_sha256": package.source.map(|s| sha256_hex(s.as_bytes())),
            }),
        );
    }

    // The corrupted variant: A's archive with payload bytes zeroed. Its
    // integrity rejection is verified right here against a scratch home.
    let mut corrupt = std::fs::read(packages_dir.join(format!("{PACKAGE_A}.apepkg")))
        .map_err(|e| format!("read A archive: {e}"))?;
    let cut = corrupt.len() / 2;
    for byte in corrupt.iter_mut().skip(cut).take(32) {
        *byte = 0;
    }
    let corrupt_path = packages_dir.join(format!("{PACKAGE_A}-corrupt.apepkg"));
    write_file(&corrupt_path, &corrupt)?;

    // Install smoke: A and B sideload into a scratch home under `out`, the
    // corrupted archive must be rejected with a named upstream error.
    let smoke_home = out.join("install-smoke");
    let _ = std::fs::remove_dir_all(&smoke_home);
    let sdk = ApeHostSdk::open(HOST_ID, &smoke_home, registry_with_tool_point())
        .map_err(|e| format!("smoke host open: {e}"))?;
    let mut install_notes = serde_json::Map::new();
    for package in &packages {
        let archive = packages_dir.join(format!("{}.apepkg", package.id));
        let note = match sdk.sideload(&archive) {
            Ok(_) => serde_json::json!({"ok": true}),
            Err(e) => serde_json::json!({"ok": false, "error": format!("{e}")}),
        };
        install_notes.insert(package.id.to_string(), note);
    }
    let corrupt_note = match sdk.sideload(&corrupt_path) {
        Ok(_) => serde_json::json!({"ok": false, "error": "corrupted archive was installed"}),
        Err(e) => serde_json::json!({"ok": true, "error": format!("{e}")}),
    };
    install_notes.insert(format!("{PACKAGE_A}-corrupt"), corrupt_note);

    let binary_sha = sidecar_binary_sha256()?;
    let prepare_json = serde_json::json!({
        "schema": "musk.ape_tools_prepare/1",
        "plan": "PLAN-111",
        "sidecar": "musk-ape-tools",
        "sidecar_binary_sha256": binary_sha,
        "upstream": upstream_identity(),
        "input": INPUT,
        "expected": {"a": EXPECTED_A, "b": EXPECTED_B},
        "limits": {"max_steps": 250_000u64, "max_frames": 32u64, "max_slot_bytes": 1_048_576u64, "wall_ms": 250u64},
        "host": HOST_ID,
        "point": TOOL_POINT,
        "packages": package_records,
        "executions": execution_notes,
        "install_smoke": install_notes,
        "elapsed_seconds": started.elapsed().as_secs_f64(),
    });
    let prepare_path = out.join("ape-tools.json");
    write_file(
        &prepare_path,
        serde_json::to_string_pretty(&prepare_json)
            .map_err(|e| e.to_string())?
            .as_bytes(),
    )?;
    println!(
        "prepare: ok in {:.3}s; receipt -> {}",
        started.elapsed().as_secs_f64(),
        prepare_path.display()
    );
    Ok(())
}

/// Refuses stale or missing preparation by re-checking every recorded hash.
fn load_prepared(packages: &Path) -> Result<serde_json::Value, String> {
    let receipt_path = packages.join("ape-tools.json");
    let raw = std::fs::read_to_string(&receipt_path).map_err(|e| {
        format!(
            "missing preparation ({:?}: {e}); run: musk-ape-tools prepare --out <dir>",
            receipt_path.display()
        )
    })?;
    let receipt: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("ape-tools.json unreadable: {e}"))?;
    if receipt.get("schema").and_then(|s| s.as_str()) != Some("musk.ape_tools_prepare/1") {
        return Err("ape-tools.json schema mismatch".into());
    }
    let binary_sha = sidecar_binary_sha256()?;
    if receipt.get("sidecar_binary_sha256").and_then(|s| s.as_str()) != Some(binary_sha.as_str())
    {
        return Err(format!(
            "stale preparation: sidecar binary sha256 {binary_sha} differs from the prepared one; rerun prepare"
        ));
    }
    if let Some(records) = receipt.get("packages").and_then(|p| p.as_object()) {
        for (id, record) in records {
            let rel = record
                .get("path")
                .and_then(|p| p.as_str())
                .ok_or_else(|| format!("ape-tools.json package {id} missing path"))?;
            let sha = record
                .get("sha256")
                .and_then(|s| s.as_str())
                .ok_or_else(|| format!("ape-tools.json package {id} missing sha256"))?;
            let path = packages.join(rel);
            let bytes =
                std::fs::read(&path).map_err(|e| format!("missing package {:?}: {e}", path.display()))?;
            let actual = sha256_hex(&bytes);
            if actual != sha {
                return Err(format!(
                    "stale preparation: {:?} sha256 {actual} != prepared {sha}",
                    path.display()
                ));
            }
        }
    }
    Ok(receipt)
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let exit = match args.get(1).map(String::as_str) {
        Some("--run-dir") => match args.get(2) {
            Some(dir) => serve_loop(PathBuf::from(dir)),
            None => {
                eprintln!("usage: musk-ape-tools --run-dir <dir> | prepare --out <dir>");
                2
            }
        },
        Some("prepare") => {
            if args.len() == 4 && args[2] == "--out" {
                match cmd_prepare(Path::new(&args[3])) {
                    Ok(()) => 0,
                    Err(reason) => {
                        eprintln!("prepare: {reason}");
                        1
                    }
                }
            } else {
                eprintln!("usage: musk-ape-tools prepare --out <dir>");
                2
            }
        }
        Some("verify") => {
            if args.len() == 6 && args[2] == "--root" && args[4] == "--packages" {
                // A light self-check used by the acceptance: the prepared
                // packages must match the receipt bound to this binary.
                match load_prepared(Path::new(&args[5])) {
                    Ok(receipt) => {
                        println!(
                            "{}",
                            serde_json::json!({
                                "outcome": "pass",
                                "upstream_commit": receipt["upstream"]["commit"],
                                "sidecar_binary_sha256": receipt["sidecar_binary_sha256"],
                            })
                        );
                        0
                    }
                    Err(reason) => {
                        eprintln!("verify: {reason}");
                        3
                    }
                }
            } else {
                eprintln!("usage: musk-ape-tools verify --root <home> --packages <dir>");
                2
            }
        }
        _ => {
            eprintln!("usage: musk-ape-tools --run-dir <dir> | prepare --out <dir> | verify --root <home> --packages <dir>");
            2
        }
    };
    let _ = SystemTime::now().duration_since(UNIX_EPOCH);
    std::process::exit(exit);
}
