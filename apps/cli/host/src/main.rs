// Native OS host & CLI shell binary for Auto Musk DSH CLI (`dsh-cli-host`).
// Completes R5 CLI route:
//   - C1: pure-Auto `@deepseek-ai/dsh-headless` (embedded via A2R `generated.rs`)
//   - C2: real HTTPS/TLS + HTTP/1.1 streaming SSE, durable V4 `.v4.jsonl`, Ctrl-C/cancel
//   - C3: upstream `apps/cli` observable contract (`args.rs`, `config_dump.rs`,
//         `diagnostics.rs`, `shutdown.rs`, `plugin` forwarder) + linear TUI
//         adapted from `auto-ai-cli` & `auto-shell` (`tui/`).

#[allow(warnings)]
mod args;
#[allow(warnings)]
mod config_dump;
#[allow(warnings)]
mod desktop_bridge;
#[allow(warnings)]
mod diagnostics;
#[allow(warnings)]
#[path = "io_service.rs"]
mod io_service;
#[allow(warnings)]
mod markdown;
#[allow(warnings)]
mod shutdown;
#[allow(warnings)]
mod tui;

#[allow(warnings)]
mod a2x_runtime {
    include!(concat!(env!("DSH_CLI_GEN_DIR"), "/a2x_runtime.rs"));
}

#[allow(warnings)]
mod generated {
    include!(concat!(env!("DSH_CLI_GEN_DIR"), "/generated.rs"));
}

use std::collections::BTreeMap;
use std::io::{IsTerminal, Read, Write};
use std::process::Command;

use serde_json::{json, Value};

use args::{parse_dsh_args, parse_run_args, DshInvocation, RunOptions, DSH_VERSION, HEADLESS_HELP, TUI_HELP};
use diagnostics::{report_startup_failure, resolve_dsh_home};

const RUNTIME_WORK_BUDGET: &str = "1073741824";
const AUTO_STACK: usize = 64 * 1024 * 1024;
const EXIT_PANIC: i32 = 71;

fn run_auto_entry() -> i32 {
    let init_res: Result<(), a2x_runtime::AutoTrap> = (|| {
        include!(concat!(env!("DSH_CLI_GEN_DIR"), "/init_globals.rs"));
        Ok(())
    })();
    if let Err(t) = init_res {
        eprintln!("dsh: host trap during init: {}", t.name());
        return 70;
    }
    match generated::fn_main() {
        Ok(v) => v,
        Err(t) => {
            eprintln!("dsh: host trap: {}", t.name());
            70
        }
    }
}

fn run_plugin_forwarder(profile: &str, pnpm_args: &[String]) -> i32 {
    let home = resolve_dsh_home();
    let profile_dir = home.join("profiles").join(profile);
    if let Err(e) = std::fs::create_dir_all(&profile_dir) {
        report_startup_failure(&format!("dsh: cannot initialize profile \"{profile}\": {e}"), &home, DSH_VERSION, profile);
        return 1;
    }
    let pnpm_bin = if cfg!(windows) { "pnpm.cmd" } else { "pnpm" };
    let status = Command::new(pnpm_bin)
        .args(pnpm_args)
        .current_dir(&profile_dir)
        .status();
    match status {
        Ok(s) => s.code().unwrap_or(1),
        Err(e) => {
            eprintln!("dsh: failed to execute {pnpm_bin}: {e}");
            1
        }
    }
}

fn run_headless(opts: RunOptions) -> i32 {
    let stdin_is_tty = std::io::stdin().is_terminal();
    let needs_stdin = opts.task.is_none() || opts.task.as_deref() == Some("-");
    let mut stdin_text = String::new();
    if needs_stdin && !stdin_is_tty {
        let _ = std::io::stdin().read_to_string(&mut stdin_text);
    }

    let cwd = opts.cwd.unwrap_or_else(|| {
        std::env::current_dir()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|_| ".".to_string())
    });

    let model = opts
        .model
        .or_else(|| std::env::var("DSH_MODEL").ok().filter(|s| !s.is_empty()));
    let provider = opts
        .provider
        .or_else(|| std::env::var("DSH_PROVIDER").ok().filter(|s| !s.is_empty()));
    let base_url = opts
        .base_url
        .or_else(|| std::env::var("DEEPSEEK_BASE_URL").ok().filter(|s| !s.is_empty()));
    let sessions_dir = opts
        .sessions_dir
        .or_else(|| std::env::var("DSH_SESSIONS_DIR").ok().filter(|s| !s.is_empty()));

    let mut env_map = BTreeMap::new();
    for (k, v) in std::env::vars() {
        env_map.insert(k, Value::String(v));
    }

    if std::env::var_os("A2X_RT_BUDGET").is_none() {
        unsafe { std::env::set_var("A2X_RT_BUDGET", RUNTIME_WORK_BUDGET) };
    }

    let (dir, own_dir) = io_service::IoService::prepare_run_dir();

    let mut launch = serde_json::Map::new();
    if let Some(t) = opts.task {
        launch.insert("task".to_string(), Value::String(t));
    }
    if let Some(s) = opts.session_id {
        launch.insert("sessionId".to_string(), Value::String(s));
    }
    launch.insert("json".to_string(), Value::Bool(opts.json_mode));
    if let Some(m) = model {
        launch.insert("model".to_string(), Value::String(m));
    }
    if let Some(p) = provider {
        launch.insert("provider".to_string(), Value::String(p));
    }
    if let Some(b) = base_url {
        launch.insert("baseUrl".to_string(), Value::String(b));
    }
    if let Some(a) = opts.api_key_env {
        launch.insert("apiKeyEnv".to_string(), Value::String(a));
    }
    if let Some(sd) = sessions_dir {
        launch.insert("sessionsDir".to_string(), Value::String(sd));
    }
    if let Some(re) = opts.reasoning_effort {
        launch.insert("reasoningEffort".to_string(), Value::String(re));
    }
    if let Some(pm) = opts.permission_mode {
        launch.insert("permissionMode".to_string(), Value::String(pm));
    }
    if let Some(ap) = opts.approval_policy {
        launch.insert("approvalPolicy".to_string(), Value::String(ap));
    }
    if !opts.add_dirs.is_empty() {
        launch.insert("additionalWritableRoots".to_string(), json!(opts.add_dirs));
    }
    launch.insert("cwd".to_string(), Value::String(cwd));
    launch.insert("stdinText".to_string(), Value::String(stdin_text));
    launch.insert("stdinIsTty".to_string(), Value::Bool(stdin_is_tty));
    launch.insert("env".to_string(), json!(env_map));

    io_service::publish(
        &dir.join("launch.json"),
        Value::Object(launch).to_string().as_bytes(),
    );

    let mut service = io_service::IoService::start(dir, own_dir, opts.cancel_file);
    let entry = std::thread::Builder::new()
        .stack_size(AUTO_STACK)
        .spawn(run_auto_entry);
    let code = match entry {
        Ok(handle) => match handle.join() {
            Ok(code) => code,
            Err(_) => {
                eprintln!("dsh: host panic in auto entry");
                EXIT_PANIC
            }
        },
        Err(_) => {
            eprintln!("dsh: host failed to spawn auto entry thread");
            EXIT_PANIC
        }
    };
    service.finish();
    code
}

fn main() {
    let raw_args: Vec<String> = std::env::args().skip(1).collect();
    let manage_desktop = std::env::var("DSH_ALLOW_DESKTOP_PLUGIN")
        .map(|v| v == "1")
        .unwrap_or(false);
    let home = resolve_dsh_home();

    let exit_code = match parse_dsh_args(&raw_args, DSH_VERSION, manage_desktop) {
        DshInvocation::Exit {
            exit_code,
            stdout,
            stderr,
        } => {
            if !stdout.is_empty() {
                let _ = std::io::stdout().write_all(stdout.as_bytes());
                let _ = std::io::stdout().flush();
            }
            if !stderr.is_empty() {
                let _ = std::io::stderr().write_all(stderr.as_bytes());
                let _ = std::io::stderr().flush();
            }
            exit_code
        }
        DshInvocation::DumpConfig {
            profile,
            from_default_profile,
            default_only,
            patches,
        } => match config_dump::render_config_dump(
            &home,
            &profile,
            default_only,
            &patches,
            from_default_profile.as_deref(),
        ) {
            Ok(text) => {
                let _ = std::io::stdout().write_all(text.as_bytes());
                let _ = std::io::stdout().flush();
                0
            }
            Err(err) => {
                report_startup_failure(&err, &home, DSH_VERSION, &profile);
                1
            }
        },
        DshInvocation::DumpConfigSchema {
            profile,
            from_default_profile,
            patches,
        } => match config_dump::render_config_schema_dump(
            &home,
            &profile,
            &patches,
            from_default_profile.as_deref(),
        ) {
            Ok(text) => {
                let _ = std::io::stdout().write_all(text.as_bytes());
                let _ = std::io::stdout().flush();
                0
            }
            Err(err) => {
                report_startup_failure(&err, &home, DSH_VERSION, &profile);
                1
            }
        },
        DshInvocation::Plugin { profile, args } => run_plugin_forwarder(&profile, &args),
        DshInvocation::Profile {
            profile,
            from_default_profile,
            patches: _,
            args,
        } => {
            let effective = from_default_profile.as_deref().unwrap_or(profile.as_str());
            match effective {
                "headless" | "run" => match parse_run_args(&args, false) {
                    Ok(opts) if opts.help => {
                        let _ = std::io::stdout().write_all(HEADLESS_HELP.as_bytes());
                        let _ = std::io::stdout().flush();
                        0
                    }
                    Ok(opts) => run_headless(opts),
                    Err(msg) => {
                        eprintln!("{msg}");
                        1
                    }
                },
                "tui" | "chat" => match parse_run_args(&args, true) {
                    Ok(opts) if opts.help => {
                        let _ = std::io::stdout().write_all(TUI_HELP.as_bytes());
                        let _ = std::io::stdout().flush();
                        0
                    }
                    Ok(opts) => tui::run_tui(&opts),
                    Err(msg) => {
                        eprintln!("{msg}");
                        1
                    }
                },
                "desktop-bridge" => desktop_bridge::run_desktop_bridge(&args),
                "web" | "acp" | "sdk" | "sdk-minimal" => {
                    let msg = format!(
                        "dsh: profile \"{effective}\" is recognized by the CLI contract but awaits R6 gateway/adapter runtime integration"
                    );
                    report_startup_failure(&msg, &home, DSH_VERSION, &profile);
                    1
                }
                other => {
                    let msg = format!(
                        "dsh: unknown profile \"{other}\"; expected headless, tui, web, acp, sdk, or sdk-minimal"
                    );
                    report_startup_failure(&msg, &home, DSH_VERSION, &profile);
                    1
                }
            }
        }
    };

    std::process::exit(exit_code);
}
