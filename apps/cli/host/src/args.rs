//! Native Rust implementation of the upstream `apps/cli/src/args.ts` contract
//! (`parseDshArgs`), plus inner-app argument parsers for `headless` and `tui`
//! and backwards-compatible direct-flag invocation support for C2 callers.
//!
//! Per Design 014 §3.1, we preserve all observable DSH CLI contracts (flags,
//! launcher/app boundary, shorthand expansion, error exit codes, help/version
//! output) without porting Node `commander`.

use std::path::PathBuf;

pub const DSH_VERSION: &str = "0.2.2-rc.5";

pub const LAUNCHER_HELP: &str = "\
Usage: dsh [--profile] <name> [options] [app-args...]
       dsh plugin --profile <name> <pnpm-args...>

dsh: boot a DeepSeek Harness profile — an ordered stack of plugin-bundle patch layers under your own overrides.

Arguments:
  args...                         arguments for the booted profile's app (see: dsh --profile <name> --help)

Options:
  -V, --version                   output the version number
  --profile <name>                the profile under $DSH_HOME/profiles to boot
  --from-default-profile <name>   replace a custom profile with a fresh copy of a shipped profile template
  --patch <path>                  extra patch-list overlay applied after the profile layer (repeatable)
  --dump-config                   print the composed profile tree and exit
  --dump-config-schema            print JSON Schema for profile entries and patches without mounting
  --dump-default-config           print the profile tree without its user layer or --patch overlays and exit

Examples:
  dsh web                                   boot the web profile (same as: dsh --profile web)
  dsh rescue --from-default-profile web
                                            recreate rescue from the shipped web template, then boot it
  dsh headless \"run the tests\"              answer one task, print the result, and exit
  dsh tui --patch ./extra.yml               boot a custom profile with one extra overlay
  dsh tui --resume <session>                arguments after the launcher flags reach the app
  dsh web --help                            the web app's own flags and help
  dsh plugin --profile tui add <package>    install a plugin into the tui profile
";

pub const PLUGIN_HELP: &str = "\
Usage: dsh plugin [options] [args...]

manage a profile's plugins by forwarding the remaining arguments to pnpm in the profile directory

Arguments:
  args...             pnpm arguments, forwarded verbatim (add <pkg>, remove <pkg>, why <pkg>, ...)

Options:
  --profile <name>    the profile whose plugins to manage (initialized on first use)
  -h, --help          show this help
";

pub const HEADLESS_HELP: &str = "\
Usage: dsh headless [options] [task...]

Run one task through the native Auto Musk DSH engine, print the result, and exit.

Arguments:
  task...                         task prompt (or `-` / piped stdin when omitted)

Options:
  --json                          emit newline-delimited JSON stream events on stdout
  --session-id <id>               resume an existing persisted V4 session by id
  --permission-mode <mode>        permission preset mode for the run
  --approval-policy <policy>      approval policy override (ask, auto, never, ...)
  --add-dir <dir>                 additional writable root directory (repeatable)
  --model <model>                 override model id (default: deepseek-flash)
  --provider <provider>           override provider id (default: deepseek-official)
  --base-url <url>                override DeepSeek Messages API base URL
  --api-key-env <name>            override API key environment variable name
  --sessions-dir <dir>            persist V4 JSONL sessions under this directory
  --cwd <dir>                     override working directory recorded in session header
  --reasoning-effort <effort>     override reasoning effort level
  --cancel-file <path>            abort the active run when this file appears
  -h, --help                      display help for headless runner
";

pub const TUI_HELP: &str = "\
Usage: dsh tui [options] [task...]

Interactive linear scrollback + dynamic tail TUI (adapted from auto-ai-cli & auto-shell).
Falls back to plain linear streaming when stdin/stdout is not a TTY.

Options:
  --resume <id>                   resume an existing persisted V4 session
  --session-id <id>               alias for --resume
  --model <model>                 override model id (default: deepseek-flash)
  --provider <provider>           override provider id (default: deepseek-official)
  --base-url <url>                override DeepSeek Messages API base URL
  --api-key-env <name>            override API key environment variable name
  --sessions-dir <dir>            persist V4 JSONL sessions under this directory
  --cwd <dir>                     override working directory
  --reasoning-effort <effort>     override reasoning effort level
  --cancel-file <path>            abort the active run when this file appears
  -h, --help                      display help for tui
";

/// The resolved `dsh` invocation, mirroring upstream `DshInvocation`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DshInvocation {
    Profile {
        profile: String,
        from_default_profile: Option<String>,
        patches: Vec<String>,
        args: Vec<String>,
    },
    DumpConfig {
        profile: String,
        from_default_profile: Option<String>,
        default_only: bool,
        patches: Vec<String>,
    },
    DumpConfigSchema {
        profile: String,
        from_default_profile: Option<String>,
        patches: Vec<String>,
    },
    Plugin {
        profile: String,
        args: Vec<String>,
    },
    Exit {
        exit_code: i32,
        stdout: String,
        stderr: String,
    },
}

fn exit_err(msg: impl Into<String>) -> DshInvocation {
    let m = msg.into();
    DshInvocation::Exit {
        exit_code: 1,
        stdout: String::new(),
        stderr: if m.ends_with('\n') { m } else { format!("{m}\n") },
    }
}

fn exit_ok(out: impl Into<String>) -> DshInvocation {
    DshInvocation::Exit {
        exit_code: 0,
        stdout: out.into(),
        stderr: String::new(),
    }
}

fn is_desktop_profile(profile: &str) -> bool {
    profile.eq_ignore_ascii_case("desktop")
}

/// Check whether `flag` takes a single value and extract it from either
/// `--flag=value` or `--flag value` (at `argv[i]`).
/// Returns `Some(Ok((val, consumed_extra)))` or `Some(Err(missing_msg))`.
fn take_opt(argv: &[String], i: usize, name: &str) -> Option<Result<(String, bool), String>> {
    let tok = &argv[i];
    if tok == name {
        if i + 1 < argv.len() {
            return Some(Ok((argv[i + 1].clone(), true)));
        }
        return Some(Err(format!("error: option '{name} <value>' argument missing")));
    }
    let prefix = format!("{name}=");
    if let Some(rest) = tok.strip_prefix(&prefix) {
        return Some(Ok((rest.to_string(), false)));
    }
    None
}

fn is_c2_direct_flag(tok: &str) -> bool {
    matches!(
        tok,
        "--json"
            | "--session-id"
            | "--model"
            | "--provider"
            | "--base-url"
            | "--api-key-env"
            | "--sessions-dir"
            | "--cwd"
            | "--reasoning-effort"
            | "--cancel-file"
    ) || tok.starts_with("--session-id=")
        || tok.starts_with("--model=")
        || tok.starts_with("--provider=")
        || tok.starts_with("--base-url=")
        || tok.starts_with("--api-key-env=")
        || tok.starts_with("--sessions-dir=")
        || tok.starts_with("--cwd=")
        || tok.starts_with("--reasoning-effort=")
        || tok.starts_with("--cancel-file=")
}

/// Parse `argv` (excluding binary name) according to upstream `parseDshArgs`.
/// Also keeps C2 direct headless flags working when passed directly at `argv[0]`.
pub fn parse_dsh_args(argv: &[String], version: &str, manage_desktop_profile: bool) -> DshInvocation {
    // Backwards compatibility for C2 callers (`dsh-cli-host --base-url ... "task"`).
    if let Some(first) = argv.first() {
        if is_c2_direct_flag(first) {
            return DshInvocation::Profile {
                profile: "headless".to_string(),
                from_default_profile: None,
                patches: Vec::new(),
                args: argv.to_vec(),
            };
        }
    }

    let first = argv.first().map(|s| s.as_str());

    // Leading `plugin` subcommand.
    if first == Some("plugin") {
        return parse_plugin_args(&argv[1..], manage_desktop_profile);
    }

    // Shorthand: `dsh <name> ...` -> `dsh --profile <name> ...`.
    let expanded: Vec<String> = match first {
        Some(f) if !f.starts_with('-') => {
            let mut v = Vec::with_capacity(argv.len() + 1);
            v.push("--profile".to_string());
            v.extend_from_slice(argv);
            v
        }
        _ => argv.to_vec(),
    };

    let mut profile: Option<String> = None;
    let mut from_default_profile: Option<String> = None;
    let mut patches: Vec<String> = Vec::new();
    let mut dump_config = false;
    let mut dump_default_config = false;
    let mut dump_config_schema = false;
    let mut inner_args: Vec<String> = Vec::new();

    let mut i = 0;
    while i < expanded.len() {
        let tok = expanded[i].as_str();

        // Launcher flags end at the first unknown token or `--`.
        if tok == "--" {
            inner_args.extend_from_slice(&expanded[i..]);
            break;
        }
        if tok == "-V" || tok == "--version" {
            return exit_ok(format!("{version}\n"));
        }
        if let Some(res) = take_opt(&expanded, i, "--profile") {
            match res {
                Ok((val, extra)) => {
                    if profile.is_some() {
                        return exit_err("error: select a profile only once");
                    }
                    profile = Some(val);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
                Err(msg) => return exit_err(msg),
            }
        }
        if let Some(res) = take_opt(&expanded, i, "--from-default-profile") {
            match res {
                Ok((val, extra)) => {
                    from_default_profile = Some(val);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
                Err(msg) => return exit_err(msg),
            }
        }
        if let Some(res) = take_opt(&expanded, i, "--patch") {
            match res {
                Ok((val, extra)) => {
                    patches.push(val);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
                Err(msg) => return exit_err(msg),
            }
        }
        if tok == "--dump-config" {
            dump_config = true;
            i += 1;
            continue;
        }
        if tok == "--dump-default-config" {
            dump_default_config = true;
            i += 1;
            continue;
        }
        if tok == "--dump-config-schema" {
            dump_config_schema = true;
            i += 1;
            continue;
        }
        // First unrecognized token starts inner app args verbatim.
        inner_args.extend_from_slice(&expanded[i..]);
        break;
    }

    let Some(prof) = profile else {
        if inner_args.iter().any(|a| a == "-h" || a == "--help") {
            return exit_ok(LAUNCHER_HELP);
        }
        // Match upstream Commander error for unknown leading flags when no profile given.
        if let Some(first_unknown) = inner_args.first() {
            if first_unknown == "--config" || first_unknown == "-p" {
                return exit_err(format!("error: unknown option '{first_unknown}'"));
            }
            if first_unknown.starts_with('-') && first_unknown != "--" {
                return exit_err(format!("error: --profile <name> is required (got '{first_unknown}')"));
            }
        }
        return exit_err("error: --profile <name> is required");
    };

    if prof.is_empty() {
        return exit_err("error: --profile needs a name");
    }
    if is_desktop_profile(&prof) {
        return exit_err("error: profile \"desktop\" is managed exclusively by the Electron application");
    }
    if patches.iter().any(|p| p.is_empty()) {
        return exit_err("error: --patch needs a path");
    }
    if from_default_profile.as_deref() == Some("") {
        return exit_err("error: --from-default-profile needs a name");
    }

    let dump_count =
        usize::from(dump_config) + usize::from(dump_default_config) + usize::from(dump_config_schema);
    if dump_count == 0 {
        return DshInvocation::Profile {
            profile: prof,
            from_default_profile,
            patches,
            args: inner_args,
        };
    }
    if dump_count > 1 {
        return exit_err(
            "error: --dump-config, --dump-default-config, and --dump-config-schema are mutually exclusive",
        );
    }
    if !inner_args.is_empty() {
        let joined = inner_args
            .iter()
            .map(|a| serde_json::to_string(a).unwrap_or_else(|_| format!("\"{a}\"")))
            .collect::<Vec<_>>()
            .join(" ");
        return exit_err(format!("error: config dumps take no app arguments, got {joined}"));
    }
    if dump_config_schema {
        return DshInvocation::DumpConfigSchema {
            profile: prof,
            from_default_profile,
            patches,
        };
    }
    if dump_default_config && !patches.is_empty() {
        return exit_err("error: --dump-default-config prints the bundle layers and takes no --patch");
    }
    DshInvocation::DumpConfig {
        profile: prof,
        from_default_profile,
        default_only: dump_default_config,
        patches,
    }
}

fn parse_plugin_args(argv: &[String], manage_desktop_profile: bool) -> DshInvocation {
    let mut profile: Option<String> = None;
    let mut rest: Vec<String> = Vec::new();
    let mut i = 0;
    while i < argv.len() {
        let tok = argv[i].as_str();
        if tok == "--" {
            rest.extend_from_slice(&argv[i + 1..]);
            break;
        }
        if tok == "-h" || tok == "--help" {
            return exit_ok(PLUGIN_HELP);
        }
        if let Some(res) = take_opt(argv, i, "--profile") {
            match res {
                Ok((val, extra)) => {
                    if profile.is_some() {
                        return exit_err("error: select a profile only once");
                    }
                    profile = Some(val);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
                Err(msg) => return exit_err(msg),
            }
        }
        // First non-plugin option starts forwarded pnpm args verbatim.
        rest.extend_from_slice(&argv[i..]);
        break;
    }

    let Some(prof) = profile else {
        return exit_err("error: required option '--profile <name>' not specified");
    };
    if prof.is_empty() {
        return exit_err("error: --profile needs a name");
    }
    if is_desktop_profile(&prof) && !manage_desktop_profile {
        return exit_err("error: profile \"desktop\" is managed exclusively by the Electron application");
    }
    if rest.is_empty() {
        return exit_err("error: plugin needs pnpm arguments to forward (e.g. add <package>)");
    }
    let normalized = if is_desktop_profile(&prof) {
        "desktop".to_string()
    } else {
        prof
    };
    DshInvocation::Plugin {
        profile: normalized,
        args: rest,
    }
}

/// Parsed options shared by `headless` and `tui` run modes.
#[derive(Debug, Default, Clone)]
pub struct RunOptions {
    pub help: bool,
    pub json_mode: bool,
    pub session_id: Option<String>,
    pub permission_mode: Option<String>,
    pub approval_policy: Option<String>,
    pub add_dirs: Vec<String>,
    pub model: Option<String>,
    pub provider: Option<String>,
    pub base_url: Option<String>,
    pub api_key_env: Option<String>,
    pub sessions_dir: Option<String>,
    pub cwd: Option<String>,
    pub reasoning_effort: Option<String>,
    pub cancel_file: Option<PathBuf>,
    pub task: Option<String>,
}

/// Parse inner arguments for `dsh --profile headless` / `dsh --profile tui`.
pub fn parse_run_args(argv: &[String], is_tui: bool) -> Result<RunOptions, String> {
    let mut opts = RunOptions::default();
    let mut positionals: Vec<String> = Vec::new();
    let mut i = 0;
    let mut after_dd = false;

    while i < argv.len() {
        let tok = argv[i].as_str();
        if !after_dd {
            if tok == "--" {
                after_dd = true;
                i += 1;
                continue;
            }
            if tok == "-h" || tok == "--help" {
                opts.help = true;
                return Ok(opts);
            }
            if !is_tui && tok == "--json" {
                opts.json_mode = true;
                i += 1;
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--session-id") {
                let (v, extra) = res?;
                opts.session_id = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if is_tui {
                if let Some(res) = take_opt(argv, i, "--resume") {
                    let (v, extra) = res?;
                    opts.session_id = Some(v);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
            }
            if !is_tui {
                if let Some(res) = take_opt(argv, i, "--permission-mode") {
                    let (v, extra) = res?;
                    opts.permission_mode = Some(v);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
                if let Some(res) = take_opt(argv, i, "--approval-policy") {
                    let (v, extra) = res?;
                    opts.approval_policy = Some(v);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
                if let Some(res) = take_opt(argv, i, "--add-dir") {
                    let (v, extra) = res?;
                    opts.add_dirs.push(v);
                    i += if extra { 2 } else { 1 };
                    continue;
                }
            }
            if let Some(res) = take_opt(argv, i, "--model") {
                let (v, extra) = res?;
                opts.model = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--provider") {
                let (v, extra) = res?;
                opts.provider = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--base-url") {
                let (v, extra) = res?;
                opts.base_url = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--api-key-env") {
                let (v, extra) = res?;
                opts.api_key_env = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--sessions-dir") {
                let (v, extra) = res?;
                opts.sessions_dir = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--cwd") {
                let (v, extra) = res?;
                opts.cwd = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--reasoning-effort") {
                let (v, extra) = res?;
                opts.reasoning_effort = Some(v);
                i += if extra { 2 } else { 1 };
                continue;
            }
            if let Some(res) = take_opt(argv, i, "--cancel-file") {
                let (v, extra) = res?;
                opts.cancel_file = Some(PathBuf::from(v));
                i += if extra { 2 } else { 1 };
                continue;
            }
            if tok.starts_with('-') && tok != "-" {
                return Err(format!("error: unknown option '{tok}'"));
            }
        }
        positionals.push(tok.to_string());
        i += 1;
    }

    if !positionals.is_empty() {
        opts.task = Some(positionals.join(" "));
    }
    Ok(opts)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn svec(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| s.to_string()).collect()
    }

    fn parse(items: &[&str]) -> DshInvocation {
        parse_dsh_args(&svec(items), "1.2.3", false)
    }

    fn parse_desktop(items: &[&str]) -> DshInvocation {
        parse_dsh_args(&svec(items), "1.2.3", true)
    }

    fn expect_exit(items: &[&str], code: i32) {
        match parse(items) {
            DshInvocation::Exit { exit_code, .. } => assert_eq!(exit_code, code, "argv={items:?}"),
            other => panic!("expected Exit({code}) for {items:?}, got {other:?}"),
        }
    }

    #[test]
    fn routes_profile_boots_and_shorthand() {
        assert_eq!(
            parse(&["--profile", "tui"]),
            DshInvocation::Profile {
                profile: "tui".into(),
                from_default_profile: None,
                patches: vec![],
                args: vec![],
            }
        );
        assert_eq!(
            parse(&["--profile", "tui", "--patch", "a.yml", "--patch", "b.yml"]),
            DshInvocation::Profile {
                profile: "tui".into(),
                from_default_profile: None,
                patches: vec!["a.yml".into(), "b.yml".into()],
                args: vec![],
            }
        );
        assert_eq!(
            parse(&["--profile", "rescue", "--from-default-profile", "web"]),
            DshInvocation::Profile {
                profile: "rescue".into(),
                from_default_profile: Some("web".into()),
                patches: vec![],
                args: vec![],
            }
        );
        assert_eq!(parse(&["web"]), parse(&["--profile", "web"]));
        assert_eq!(parse(&["web", "--patch", "web.yml"]), parse(&["--profile", "web", "--patch", "web.yml"]));
    }

    #[test]
    fn ends_launcher_flags_at_first_unknown_token() {
        assert_eq!(
            parse(&["--profile", "tui", "--resume", "abc"]),
            DshInvocation::Profile {
                profile: "tui".into(),
                from_default_profile: None,
                patches: vec![],
                args: svec(&["--resume", "abc"]),
            }
        );
        assert_eq!(
            parse(&["--profile", "web", "-h"]),
            DshInvocation::Profile {
                profile: "web".into(),
                from_default_profile: None,
                patches: vec![],
                args: svec(&["-h"]),
            }
        );
        assert_eq!(
            parse(&["--profile", "tui", "--patch", "a.yml", "--resume", "b", "--patch", "late.yml"]),
            DshInvocation::Profile {
                profile: "tui".into(),
                from_default_profile: None,
                patches: svec(&["a.yml"]),
                args: svec(&["--resume", "b", "--patch", "late.yml"]),
            }
        );
        assert_eq!(
            parse(&["web", "task", "--profile", "tui"]),
            DshInvocation::Profile {
                profile: "web".into(),
                from_default_profile: None,
                patches: vec![],
                args: svec(&["task", "--profile", "tui"]),
            }
        );
    }

    #[test]
    fn expands_shorthand_profiles_uniformly() {
        for p in ["web", "headless", "sdk", "sdk-minimal", "acp", "tui", "custom", "run", "help"] {
            for rest in [
                vec![],
                vec!["task", "words"],
                vec!["--help"],
                vec!["-h"],
                vec!["--patch", "a.yml", "--patch", "b.yml"],
                vec!["--dump-config"],
                vec!["--dump-default-config"],
                vec!["--dump-config-schema"],
                vec!["--", "--help"],
                vec!["plugin"],
            ] {
                let mut a = vec![p];
                a.extend(rest.iter().copied());
                let mut b = vec!["--profile", p];
                b.extend(rest.iter().copied());
                assert_eq!(parse(&a), parse(&b), "profile={p} rest={rest:?}");
            }
        }
    }

    #[test]
    fn version_and_help() {
        for flag in ["-V", "--version"] {
            for argv in [
                vec![flag],
                vec!["custom", flag],
                vec!["--profile", "sdk", "--dump-default-config", flag],
            ] {
                match parse(&argv) {
                    DshInvocation::Exit { exit_code, stdout, .. } => {
                        assert_eq!(exit_code, 0);
                        assert_eq!(stdout, "1.2.3\n");
                    }
                    other => panic!("expected version exit for {argv:?}, got {other:?}"),
                }
            }
        }
        match parse(&["--help"]) {
            DshInvocation::Exit { exit_code, stdout, .. } => {
                assert_eq!(exit_code, 0);
                assert!(!stdout.contains("help [command]"));
                assert!(stdout.contains("Usage: dsh"));
            }
            other => panic!("expected help exit, got {other:?}"),
        }
        expect_exit(&["-h"], 0);
    }

    #[test]
    fn plugin_forwarder_and_desktop_guard() {
        assert_eq!(
            parse(&["plugin", "--profile", "tui", "add", "turtle-ui"]),
            DshInvocation::Plugin {
                profile: "tui".into(),
                args: svec(&["add", "turtle-ui"]),
            }
        );
        assert_eq!(
            parse(&["plugin", "--profile", "tui", "add", "-h", "--profile", "x"]),
            DshInvocation::Plugin {
                profile: "tui".into(),
                args: svec(&["add", "-h", "--profile", "x"]),
            }
        );
        assert_eq!(
            parse_desktop(&["plugin", "--profile", "Desktop", "add", "example-plugin"]),
            DshInvocation::Plugin {
                profile: "desktop".into(),
                args: svec(&["add", "example-plugin"]),
            }
        );
        match parse(&["plugin", "--help"]) {
            DshInvocation::Exit { exit_code, stdout, .. } => {
                assert_eq!(exit_code, 0);
                assert!(stdout.contains("Usage: dsh plugin [options] [args...]"));
            }
            other => panic!("expected plugin help, got {other:?}"),
        }
        expect_exit(&["plugin", "add", "x"], 1);
        expect_exit(&["plugin", "--profile", "tui"], 1);
        expect_exit(&["plugin", "--profile", ""], 1);
        expect_exit(&["plugin", "add", "x", "--profile", "tui"], 1);
        expect_exit(&["plugin", "--profile", "desktop", "add", "x"], 1);
        expect_exit(&["plugin", "--profile", "Desktop", "add", "x"], 1);
        match parse_desktop(&["desktop"]) {
            DshInvocation::Exit { exit_code, .. } => assert_eq!(exit_code, 1),
            other => panic!("desktop boot must stay refused, got {other:?}"),
        }
    }

    #[test]
    fn rejects_invalid_forms_and_competing_dumps() {
        for bad in [
            vec![],
            vec![""],
            vec!["desktop"],
            vec!["Desktop"],
            vec!["DESKTOP"],
            vec!["--config", "c.yml"],
            vec!["-p", "task"],
            vec!["--profile", ""],
            vec!["--profile", "x", "--from-default-profile="],
            vec!["--profile", "x", "--from-default-profile"],
            vec!["--profile", "x", "--patch="],
            vec!["--dump-config"],
            vec!["--dump-config-schema"],
            vec!["--profile", "x", "--dump-config", "--dump-default-config"],
            vec!["--profile", "x", "--dump-config", "--dump-config-schema"],
            vec!["--profile", "x", "--dump-default-config", "--dump-config-schema"],
            vec!["--profile", "x", "--dump-default-config", "--patch", "p.yml"],
            vec!["--profile", "x", "--dump-config", "task"],
            vec!["--profile", "web", "--dump-config", "-h"],
            vec!["--profile", "web", "--dump-config-schema", "task"],
            vec!["--bogus"],
            vec!["web", "--profile", "tui"],
            vec!["--profile", "web", "--profile", "tui"],
            vec!["--profile=web", "--profile=web"],
            vec!["--patch", "a.yml", "tui"],
            vec!["--", "tui"],
        ] {
            expect_exit(&bad, 1);
        }
    }

    #[test]
    fn routes_config_and_schema_dumps() {
        assert_eq!(
            parse(&["--profile", "web", "--dump-config"]),
            DshInvocation::DumpConfig {
                profile: "web".into(),
                from_default_profile: None,
                default_only: false,
                patches: vec![],
            }
        );
        assert_eq!(
            parse(&["--profile", "web", "--dump-default-config"]),
            DshInvocation::DumpConfig {
                profile: "web".into(),
                from_default_profile: None,
                default_only: true,
                patches: vec![],
            }
        );
        assert_eq!(
            parse(&["rescue", "--from-default-profile", "web", "--patch", "first.yml", "--dump-config-schema", "--patch", "second.json"]),
            DshInvocation::DumpConfigSchema {
                profile: "rescue".into(),
                from_default_profile: Some("web".into()),
                patches: svec(&["first.yml", "second.json"]),
            }
        );
    }

    #[test]
    fn parses_c2_direct_flags_as_headless() {
        match parse(&["--base-url", "http://127.0.0.1:8080/anthropic", "--model", "deepseek-flash", "Say hi"]) {
            DshInvocation::Profile { profile, args, .. } => {
                assert_eq!(profile, "headless");
                let r = parse_run_args(&args, false).unwrap();
                assert_eq!(r.base_url.as_deref(), Some("http://127.0.0.1:8080/anthropic"));
                assert_eq!(r.model.as_deref(), Some("deepseek-flash"));
                assert_eq!(r.task.as_deref(), Some("Say hi"));
            }
            other => panic!("expected headless profile, got {other:?}"),
        }
    }
}
