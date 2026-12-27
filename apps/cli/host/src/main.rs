// Thin Rust host shell binary for CLI Slice C2 (`dsh-cli-host`).
// Embeds A2R-generated `a2x_runtime.rs` and `generated.rs` from `DSH_CLI_GEN_DIR`,
// parses CLI flags, writes `<run>/launch.json`, starts `IoService`, and runs
// `generated::fn_main()` on a 64 MiB stack thread.

#[allow(warnings)]
#[path = "io_service.rs"]
mod io_service;

#[allow(warnings)]
mod a2x_runtime {
    include!(concat!(env!("DSH_CLI_GEN_DIR"), "/a2x_runtime.rs"));
}

#[allow(warnings)]
mod generated {
    include!(concat!(env!("DSH_CLI_GEN_DIR"), "/generated.rs"));
}

use std::collections::BTreeMap;
use std::io::{IsTerminal, Read};
use std::path::PathBuf;

use serde_json::{json, Value};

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

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut json_mode = false;
    let mut session_id: Option<String> = None;
    let mut model: Option<String> = None;
    let mut provider: Option<String> = None;
    let mut base_url: Option<String> = None;
    let mut api_key_env: Option<String> = None;
    let mut sessions_dir: Option<String> = None;
    let mut cwd_opt: Option<String> = None;
    let mut reasoning_effort: Option<String> = None;
    let mut cancel_file: Option<PathBuf> = None;
    let mut task_arg: Option<String> = None;

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--json" => json_mode = true,
            "--session-id" => {
                i += 1;
                session_id = args.get(i).cloned();
            }
            "--model" => {
                i += 1;
                model = args.get(i).cloned();
            }
            "--provider" => {
                i += 1;
                provider = args.get(i).cloned();
            }
            "--base-url" => {
                i += 1;
                base_url = args.get(i).cloned();
            }
            "--api-key-env" => {
                i += 1;
                api_key_env = args.get(i).cloned();
            }
            "--sessions-dir" => {
                i += 1;
                sessions_dir = args.get(i).cloned();
            }
            "--cwd" => {
                i += 1;
                cwd_opt = args.get(i).cloned();
            }
            "--reasoning-effort" => {
                i += 1;
                reasoning_effort = args.get(i).cloned();
            }
            "--cancel-file" => {
                i += 1;
                cancel_file = args.get(i).map(PathBuf::from);
            }
            "--" => {
                if i + 1 < args.len() {
                    task_arg = Some(args[i + 1..].join(" "));
                }
                break;
            }
            other => {
                if task_arg.is_none() {
                    task_arg = Some(other.to_string());
                } else {
                    let prev = task_arg.take().unwrap_or_default();
                    task_arg = Some(format!("{prev} {other}"));
                }
            }
        }
        i += 1;
    }

    let stdin_is_tty = std::io::stdin().is_terminal();
    let needs_stdin = task_arg.is_none() || task_arg.as_deref() == Some("-");
    let mut stdin_text = String::new();
    if needs_stdin && !stdin_is_tty {
        let _ = std::io::stdin().read_to_string(&mut stdin_text);
    }

    let cwd = cwd_opt.unwrap_or_else(|| {
        std::env::current_dir()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|_| ".".to_string())
    });

    let mut env_map = BTreeMap::new();
    for (k, v) in std::env::vars() {
        env_map.insert(k, Value::String(v));
    }

    if std::env::var_os("A2X_RT_BUDGET").is_none() {
        unsafe { std::env::set_var("A2X_RT_BUDGET", RUNTIME_WORK_BUDGET) };
    }

    let (dir, own_dir) = io_service::IoService::prepare_run_dir();

    let mut launch = serde_json::Map::new();
    if let Some(t) = task_arg {
        launch.insert("task".to_string(), Value::String(t));
    }
    if let Some(s) = session_id {
        launch.insert("sessionId".to_string(), Value::String(s));
    }
    launch.insert("json".to_string(), Value::Bool(json_mode));
    if let Some(m) = model {
        launch.insert("model".to_string(), Value::String(m));
    }
    if let Some(p) = provider {
        launch.insert("provider".to_string(), Value::String(p));
    }
    if let Some(b) = base_url {
        launch.insert("baseUrl".to_string(), Value::String(b));
    }
    if let Some(a) = api_key_env {
        launch.insert("apiKeyEnv".to_string(), Value::String(a));
    }
    if let Some(sd) = sessions_dir {
        launch.insert("sessionsDir".to_string(), Value::String(sd));
    }
    if let Some(re) = reasoning_effort {
        launch.insert("reasoningEffort".to_string(), Value::String(re));
    }
    launch.insert("cwd".to_string(), Value::String(cwd));
    launch.insert("stdinText".to_string(), Value::String(stdin_text));
    launch.insert("stdinIsTty".to_string(), Value::Bool(stdin_is_tty));
    launch.insert("env".to_string(), json!(env_map));

    io_service::publish(
        &dir.join("launch.json"),
        Value::Object(launch).to_string().as_bytes(),
    );

    let mut service = io_service::IoService::start(dir, own_dir, cancel_file);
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
    std::process::exit(code);
}
