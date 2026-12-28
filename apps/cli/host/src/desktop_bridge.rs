//! Local loopback HTTP/1.1 bridge (`dsh --profile desktop-bridge`) connecting
//! `apps/desktop-ui` (AutoUI AV/Iced + Vue) directly to the real native Auto Musk
//! DSH engine (`dsh-cli-host --profile headless --json`), local workspace files,
//! `git diff`, persisted V4 `.v4.jsonl` sessions, and approved command execution.
//!
//! Zero extra Cargo dependencies: uses only `std`, `serde`, `serde_json`, `chrono`.

use std::collections::BTreeMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{mpsc, Arc};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

use crate::args::DSH_VERSION;
use crate::diagnostics::resolve_dsh_home;

const MAX_SCAN_DEPTH: usize = 4;
const MAX_SCAN_FILES: usize = 60;
const MAX_FILE_BYTES: usize = 64 * 1024;
const MAX_DIFF_LINES: usize = 200;
const MAX_CMD_BYTES: usize = 16 * 1024;
const CMD_TIMEOUT_SECS: u64 = 30;
const DEFAULT_PORT: u16 = 17320;

#[derive(Clone)]
struct BridgeConfig {
    port: u16,
    workspace_dir: PathBuf,
    canonical_ws: PathBuf,
    workspace_name: String,
    sessions_dir: PathBuf,
    model: String,
    base_url: Option<String>,
    api_key_env: String,
}

fn parse_config(args: &[String]) -> Result<BridgeConfig, String> {
    let mut port: u16 = std::env::var("DSH_DESKTOP_BRIDGE_PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(DEFAULT_PORT);
    let mut workspace: Option<String> = std::env::var("DSH_WORKSPACE_DIR")
        .ok()
        .filter(|s| !s.is_empty());
    let mut sessions_dir: Option<String> = std::env::var("DSH_SESSIONS_DIR")
        .ok()
        .filter(|s| !s.is_empty());
    let mut model: String = std::env::var("DSH_MODEL")
        .ok()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "deepseek-flash".to_string());
    let mut base_url: Option<String> = std::env::var("DEEPSEEK_BASE_URL")
        .ok()
        .filter(|s| !s.is_empty());
    let mut api_key_env: String = std::env::var("DSH_API_KEY_ENV")
        .ok()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "DEEPSEEK_API_KEY".to_string());

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--port" => {
                i += 1;
                let v = args.get(i).ok_or("--port requires a value")?;
                port = v.parse::<u16>().map_err(|_| format!("invalid --port: {v}"))?;
            }
            "--workspace" | "--cwd" => {
                i += 1;
                let v = args.get(i).ok_or("--workspace requires a directory")?;
                workspace = Some(v.clone());
            }
            "--sessions-dir" => {
                i += 1;
                let v = args.get(i).ok_or("--sessions-dir requires a directory")?;
                sessions_dir = Some(v.clone());
            }
            "--model" => {
                i += 1;
                let v = args.get(i).ok_or("--model requires a value")?;
                model = v.clone();
            }
            "--base-url" => {
                i += 1;
                let v = args.get(i).ok_or("--base-url requires a value")?;
                base_url = Some(v.clone());
            }
            "--api-key-env" => {
                i += 1;
                let v = args.get(i).ok_or("--api-key-env requires a value")?;
                api_key_env = v.clone();
            }
            "-h" | "--help" => {
                println!(
                    "Usage: dsh --profile desktop-bridge [--port N] [--workspace DIR] [--sessions-dir DIR] [--model M] [--base-url URL] [--api-key-env ENV]"
                );
                std::process::exit(0);
            }
            other => {
                return Err(format!("desktop-bridge: unknown option '{other}'"));
            }
        }
        i += 1;
    }

    let ws_path = match workspace {
        Some(w) => PathBuf::from(w),
        None => std::env::current_dir().map_err(|e| format!("current_dir: {e}"))?,
    };
    let canonical_ws = fs::canonicalize(&ws_path).unwrap_or_else(|_| ws_path.clone());
    let ws_name = canonical_ws
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "workspace".to_string());

    let sess_path = match sessions_dir {
        Some(s) => PathBuf::from(s),
        None => resolve_dsh_home().join("sessions"),
    };
    let _ = fs::create_dir_all(&sess_path);

    Ok(BridgeConfig {
        port,
        workspace_dir: canonical_ws.clone(),
        canonical_ws,
        workspace_name: ws_name,
        sessions_dir: sess_path,
        model,
        base_url,
        api_key_env,
    })
}

fn clean_display_path(p: &Path) -> String {
    let s = p.to_string_lossy().to_string();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        stripped.to_string()
    } else {
        s
    }
}

fn resolve_model_id(ui_model: &str, fallback: &str) -> String {
    let m = ui_model.trim();
    if m.is_empty() {
        return fallback.to_string();
    }
    match m {
        "DS V4.1 Flash High" | "DS V4.1 Flash" | "Flash" => "deepseek-flash".to_string(),
        "DS V4.1 Reasoner" | "Reasoner" => "deepseek-reasoner".to_string(),
        "DS V4.1 Chat" | "Chat" => "deepseek-chat".to_string(),
        other => other.to_string(),
    }
}

fn should_skip_dir(name: &str) -> bool {
    matches!(
        name,
        ".git" | "target" | "node_modules" | "__pycache__" | ".worktree" | ".wt" | "gen" | "tmp"
    )
}

fn is_binary_ext(path: &Path) -> bool {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        ext.as_str(),
        "exe" | "dll" | "pdb" | "rlib" | "so" | "dylib" | "o" | "obj" | "a" | "lib"
            | "png" | "jpg" | "jpeg" | "gif" | "webp" | "ico" | "bmp" | "svgz"
            | "zip" | "tar" | "gz" | "7z" | "rar" | "pdf" | "wasm" | "ttf" | "otf" | "woff" | "woff2"
    )
}

fn file_kind(path: &Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "rs" => "rust",
        "at" => "auto",
        "py" => "python",
        "ts" | "tsx" | "js" | "jsx" | "vue" => "code",
        "md" => "markdown",
        "toml" | "json" | "yaml" | "yml" => "config",
        _ => "text",
    }
}

fn read_text_preview(path: &Path) -> Result<String, String> {
    let mut f = fs::File::open(path).map_err(|e| format!("open failed: {e}"))?;
    let mut buf = vec![0u8; MAX_FILE_BYTES + 1];
    let n = f.read(&mut buf).map_err(|e| format!("read failed: {e}"))?;
    let truncated = n > MAX_FILE_BYTES;
    buf.truncate(n.min(MAX_FILE_BYTES));
    let mut text = String::from_utf8_lossy(&buf).to_string();
    if truncated {
        text.push_str("\n\n... [truncated at 64 KiB]");
    }
    Ok(text)
}

fn scan_workspace_files(root: &Path) -> Vec<Value> {
    let mut out_paths: Vec<PathBuf> = Vec::new();
    fn walk(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
        if depth > MAX_SCAN_DEPTH || out.len() >= MAX_SCAN_FILES {
            return;
        }
        let Ok(rd) = fs::read_dir(dir) else {
            return;
        };
        let mut dirs: Vec<PathBuf> = Vec::new();
        let mut files: Vec<PathBuf> = Vec::new();
        for entry in rd.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if p.is_dir() {
                if !should_skip_dir(&name) {
                    dirs.push(p);
                }
            } else if p.is_file() && !is_binary_ext(&p) {
                files.push(p);
            }
        }
        files.sort();
        dirs.sort();
        for f in files {
            if out.len() >= MAX_SCAN_FILES {
                return;
            }
            out.push(f);
        }
        for d in dirs {
            if out.len() >= MAX_SCAN_FILES {
                return;
            }
            walk(&d, depth + 1, out);
        }
    }
    walk(root, 0, &mut out_paths);

    let mut items = Vec::with_capacity(out_paths.len());
    for (idx, p) in out_paths.iter().enumerate() {
        let name = p
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        let disp = clean_display_path(p);
        let preview = if idx == 0 {
            read_text_preview(p).unwrap_or_default()
        } else {
            String::new()
        };
        items.push(json!({
            "id": format!("f-{idx}"),
            "name": name,
            "path": disp,
            "kind": file_kind(p),
            "preview": preview,
        }));
    }
    items
}

fn collect_git_diff(cwd: &Path) -> Vec<Value> {
    let mut cmd = Command::new("git");
    cmd.arg("-C").arg(cwd).arg("diff").arg("--no-color");
    cmd.stdout(Stdio::piped()).stderr(Stdio::null());
    let output = match cmd.output() {
        Ok(o) => o,
        Err(_) => {
            return vec![json!({
                "kind": "ctx",
                "text": "当前目录未检测到 git（无 diff 可展示）"
            })];
        }
    };
    let text = String::from_utf8_lossy(&output.stdout);
    let mut lines: Vec<Value> = Vec::new();
    for raw in text.lines().take(MAX_DIFF_LINES) {
        let kind = if raw.starts_with("@@") {
            "hunk"
        } else if raw.starts_with('+') && !raw.starts_with("+++") {
            "add"
        } else if raw.starts_with('-') && !raw.starts_with("---") {
            "del"
        } else {
            "ctx"
        };
        lines.push(json!({
            "kind": kind,
            "text": raw,
        }));
    }
    if lines.is_empty() {
        lines.push(json!({
            "kind": "ctx",
            "text": "工作区干净（无未暂存 git diff）"
        }));
    }
    lines
}

fn extract_blocks_text(val: &Value) -> (String, String) {
    if let Some(s) = val.as_str() {
        return (s.to_string(), String::new());
    }
    if let Some(arr) = val.as_array() {
        let mut text_parts: Vec<String> = Vec::new();
        let mut think_parts: Vec<String> = Vec::new();
        for item in arr {
            let ty = item.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if ty == "thinking" || ty == "reasoning" {
                if let Some(t) = item.get("thinking").or_else(|| item.get("text")).and_then(|v| v.as_str()) {
                    if !t.is_empty() {
                        think_parts.push(t.to_string());
                    }
                }
            } else if let Some(t) = item.get("text").and_then(|v| v.as_str()) {
                if !t.is_empty() {
                    text_parts.push(t.to_string());
                }
            } else if let Some(s) = item.as_str() {
                text_parts.push(s.to_string());
            }
        }
        return (text_parts.join("\n"), think_parts.join("\n"));
    }
    if let Some(obj) = val.as_object() {
        if let Some(content) = obj.get("content") {
            return extract_blocks_text(content);
        }
        if let Some(msg) = obj.get("message") {
            return extract_blocks_text(msg);
        }
        if let Some(t) = obj.get("text").and_then(|v| v.as_str()) {
            return (t.to_string(), String::new());
        }
    }
    (String::new(), String::new())
}

fn format_relative_age(ts_ms: i64) -> String {
    if ts_ms <= 0 {
        return "历史".to_string();
    }
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(ts_ms);
    let diff_secs = ((now_ms - ts_ms).max(0)) / 1000;
    if diff_secs < 60 {
        "刚刚".to_string()
    } else if diff_secs < 3600 {
        format!("{}分", diff_secs / 60)
    } else if diff_secs < 86400 {
        format!("{}时", diff_secs / 3600)
    } else {
        format!("{}天", diff_secs / 86400)
    }
}

fn short_title(text: &str) -> String {
    let first = text.lines().next().unwrap_or("").trim();
    if first.is_empty() {
        return "新会话".to_string();
    }
    let chars: Vec<char> = first.chars().collect();
    if chars.len() <= 18 {
        first.to_string()
    } else {
        chars[..18].iter().collect::<String>() + "…"
    }
}

struct ParsedSession {
    id: String,
    title: String,
    cwd: String,
    model: String,
    updated_ms: i64,
    updated_label: String,
    messages: Vec<Value>,
}

fn parse_v4_session_file(path: &Path, default_ws_cwd: &str, default_model: &str) -> Option<ParsedSession> {
    let raw = fs::read_to_string(path).ok()?;
    let mut lines = raw.lines().filter(|l| !l.trim().is_empty());
    let hdr_line = lines.next()?;
    let hdr: Value = serde_json::from_str(hdr_line).ok()?;
    if hdr.get("type").and_then(|v| v.as_str()) != Some("session") {
        return None;
    }
    let id = hdr.get("id").and_then(|v| v.as_str())?.to_string();
    let cwd = hdr
        .get("cwd")
        .and_then(|v| v.as_str())
        .unwrap_or(default_ws_cwd)
        .to_string();
    let mut updated_ms = hdr.get("createdAt").and_then(|v| v.as_i64()).unwrap_or(0);
    let mut model = default_model.to_string();
    let mut messages: Vec<Value> = Vec::new();
    let mut title = String::new();
    let mut seq = 0usize;

    for ln in lines {
        let Ok(ev) = serde_json::from_str::<Value>(ln) else {
            continue;
        };
        if let Some(ts) = ev.get("timestamp").or_else(|| ev.get("ts")).and_then(|v| v.as_i64()) {
            if ts > updated_ms {
                updated_ms = ts;
            }
        }
        let ty = ev.get("type").and_then(|v| v.as_str()).unwrap_or("");
        if let Some(m) = ev
            .get("data")
            .and_then(|d| d.get("model"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
        {
            model = m.to_string();
        }
        match ty {
            "user/message" => {
                let data = ev.get("data").unwrap_or(&ev);
                let (content, _) = extract_blocks_text(data);
                if content.is_empty() {
                    continue;
                }
                if title.is_empty() {
                    title = short_title(&content);
                }
                seq += 1;
                messages.push(json!({
                    "id": format!("u-{seq}"),
                    "role": "user",
                    "content": content,
                    "command_banner": "",
                    "goal_banner": "",
                    "goal_time": "",
                    "step_summary": "",
                    "step_kind": "",
                    "step_detail": "",
                    "status_note": "",
                    "error_note": "",
                    "tokens": "",
                }));
            }
            "assistant/message" => {
                let data = ev.get("data").unwrap_or(&ev);
                let (content, thinking) = extract_blocks_text(data);
                if content.is_empty() && thinking.is_empty() {
                    continue;
                }
                seq += 1;
                let step_summary = if !thinking.is_empty() {
                    "思考过程（Reasoning）"
                } else {
                    ""
                };
                messages.push(json!({
                    "id": format!("a-{seq}"),
                    "role": "assistant",
                    "content": content,
                    "command_banner": "",
                    "goal_banner": "",
                    "goal_time": "",
                    "step_summary": step_summary,
                    "step_kind": if !thinking.is_empty() { "plan" } else { "" },
                    "step_detail": thinking,
                    "status_note": "",
                    "error_note": "",
                    "tokens": "",
                }));
            }
            _ => {}
        }
    }

    if let Ok(meta) = fs::metadata(path) {
        if let Ok(mtime) = meta.modified() {
            if let Ok(d) = mtime.duration_since(UNIX_EPOCH) {
                let m_ms = d.as_millis() as i64;
                if m_ms > updated_ms {
                    updated_ms = m_ms;
                }
            }
        }
    }

    if title.is_empty() {
        title = short_title(&id);
    }
    Some(ParsedSession {
        id,
        title,
        cwd,
        model,
        updated_ms,
        updated_label: format_relative_age(updated_ms),
        messages,
    })
}

fn find_v4_session_files(root: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    fn walk(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
        if depth > 5 {
            return;
        }
        let Ok(rd) = fs::read_dir(dir) else {
            return;
        };
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_dir() {
                walk(&p, depth + 1, out);
            } else if p.is_file() {
                if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                    if name.ends_with(".v4.jsonl") {
                        out.push(p);
                    }
                }
            }
        }
    }
    walk(root, 0, &mut out);
    out
}

fn find_session_file_by_id(root: &Path, target_id: &str) -> Option<PathBuf> {
    for p in find_v4_session_files(root) {
        if let Ok(raw) = fs::read_to_string(&p) {
            if let Some(first) = raw.lines().next() {
                if let Ok(hdr) = serde_json::from_str::<Value>(first) {
                    if hdr.get("id").and_then(|v| v.as_str()) == Some(target_id) {
                        return Some(p);
                    }
                }
            }
        }
    }
    None
}

fn list_sessions(cfg: &BridgeConfig) -> Vec<ParsedSession> {
    let default_cwd = clean_display_path(&cfg.workspace_dir);
    let mut list: Vec<ParsedSession> = Vec::new();
    for p in find_v4_session_files(&cfg.sessions_dir) {
        if let Some(s) = parse_v4_session_file(&p, &default_cwd, &cfg.model) {
            list.push(s);
        }
    }
    list.sort_by(|a, b| b.updated_ms.cmp(&a.updated_ms));
    list.truncate(30);
    list
}

fn handle_bootstrap(cfg: &BridgeConfig) -> (u16, Value) {
    let cwd_str = clean_display_path(&cfg.workspace_dir);
    let files = scan_workspace_files(&cfg.workspace_dir);
    let diff_lines = collect_git_diff(&cfg.workspace_dir);
    let parsed_sessions = list_sessions(cfg);

    let sessions: Vec<Value> = parsed_sessions
        .iter()
        .map(|s| {
            json!({
                "id": s.id,
                "title": s.title,
                "workspace": cfg.workspace_name,
                "cwd": s.cwd,
                "model": s.model,
                "status": "idle",
                "tokens": "V4 JSONL",
                "updated": s.updated_label,
            })
        })
        .collect();

    let (active_session_id, active_title, messages) = if let Some(first) = parsed_sessions.first() {
        (first.id.clone(), first.title.clone(), first.messages.clone())
    } else {
        (String::new(), "新会话".to_string(), Vec::new())
    };

    let (sel_path, sel_name, sel_preview) = if let Some(first_file) = files.first() {
        (
            first_file.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            first_file.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            first_file.get("preview").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        )
    } else {
        (String::new(), "无文件".to_string(), String::new())
    };

    let base_url_str = cfg
        .base_url
        .clone()
        .unwrap_or_else(|| "https://api.deepseek.com/anthropic".to_string());

    let terminal_lines = vec![
        format!("$ dsh --profile desktop-bridge --port {}", cfg.port),
        format!("[live] workspace={} cwd={}", cfg.workspace_name, cwd_str),
        format!("[live] sessions_dir={} ({} persisted)", clean_display_path(&cfg.sessions_dir), sessions.len()),
        format!("[live] model={} api_key_env={}", cfg.model, cfg.api_key_env),
    ];

    (
        200,
        json!({
            "live": true,
            "version": DSH_VERSION,
            "workspace": cfg.workspace_name,
            "cwd": cwd_str,
            "model": cfg.model,
            "base_url": base_url_str,
            "api_key_env": cfg.api_key_env,
            "workspaces": [{
                "id": cfg.workspace_name,
                "name": cfg.workspace_name,
                "cwd": cwd_str,
            }],
            "sessions": sessions,
            "active_session_id": active_session_id,
            "active_title": active_title,
            "messages": messages,
            "files": files,
            "selected_file_path": sel_path,
            "selected_file_name": sel_name,
            "selected_file_preview": sel_preview,
            "diff_lines": diff_lines,
            "terminal_lines": terminal_lines,
        }),
    )
}

fn handle_session_load(cfg: &BridgeConfig, body: &Value) -> (u16, Value) {
    let sid = body
        .get("session_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if sid.is_empty() {
        return (400, json!({ "ok": false, "error": "missing session_id" }));
    }
    let Some(path) = find_session_file_by_id(&cfg.sessions_dir, sid) else {
        return (
            404,
            json!({ "ok": false, "error": format!("session not found: {sid}"), "messages": [] }),
        );
    };
    let default_cwd = clean_display_path(&cfg.workspace_dir);
    let Some(parsed) = parse_v4_session_file(&path, &default_cwd, &cfg.model) else {
        return (500, json!({ "ok": false, "error": "failed to parse v4 session file" }));
    };
    (
        200,
        json!({
            "ok": true,
            "session_id": parsed.id,
            "title": parsed.title,
            "messages": parsed.messages,
        }),
    )
}

fn handle_read_file(cfg: &BridgeConfig, body: &Value) -> (u16, Value) {
    let req_path = body.get("path").and_then(|v| v.as_str()).unwrap_or("").trim();
    if req_path.is_empty() {
        return (400, json!({ "ok": false, "error": "missing path" }));
    }
    let raw = PathBuf::from(req_path);
    let candidate = if raw.is_absolute() {
        raw
    } else {
        cfg.canonical_ws.join(raw)
    };
    let canonical = match fs::canonicalize(&candidate) {
        Ok(c) => c,
        Err(e) => return (404, json!({ "ok": false, "error": format!("file not found: {e}") })),
    };
    if !canonical.starts_with(&cfg.canonical_ws) {
        return (403, json!({ "ok": false, "error": "path outside workspace" }));
    }
    if !canonical.is_file() {
        return (400, json!({ "ok": false, "error": "not a regular file" }));
    }
    match read_text_preview(&canonical) {
        Ok(preview) => {
            let name = canonical
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            (
                200,
                json!({
                    "ok": true,
                    "name": name,
                    "path": clean_display_path(&canonical),
                    "preview": preview,
                }),
            )
        }
        Err(e) => (500, json!({ "ok": false, "error": e })),
    }
}

fn handle_chat(cfg: &BridgeConfig, body: &Value) -> (u16, Value) {
    let prompt = body.get("prompt").and_then(|v| v.as_str()).unwrap_or("").trim();
    if prompt.is_empty() {
        return (400, json!({ "ok": false, "error": "empty prompt" }));
    }
    let req_sid = body
        .get("session_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let req_model = body.get("model").and_then(|v| v.as_str()).unwrap_or("");
    let resolved_model = resolve_model_id(req_model, &cfg.model);
    let effective_cwd = body
        .get("cwd")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| cfg.workspace_dir.clone());

    let exists_on_disk = !req_sid.is_empty() && find_session_file_by_id(&cfg.sessions_dir, req_sid).is_some();

    let exe = match std::env::current_exe() {
        Ok(e) => e,
        Err(e) => return (500, json!({ "ok": false, "error": format!("current_exe: {e}") })),
    };

    let mut cmd = Command::new(exe);
    cmd.arg("--profile")
        .arg("headless")
        .arg("--json")
        .arg("--sessions-dir")
        .arg(&cfg.sessions_dir)
        .arg("--cwd")
        .arg(&effective_cwd)
        .arg("--model")
        .arg(&resolved_model);
    if let Some(ref base) = cfg.base_url {
        cmd.arg("--base-url").arg(base);
    }
    cmd.arg("--api-key-env").arg(&cfg.api_key_env);
    if exists_on_disk {
        cmd.arg("--session-id").arg(req_sid);
    }
    cmd.arg("--").arg(prompt);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let started = Instant::now();
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            let msg = format!("无法启动原生 DSH 引擎：{e}");
            return (
                500,
                json!({
                    "ok": false,
                    "session_id": req_sid,
                    "title": short_title(prompt),
                    "error": msg,
                    "telemetry_turns": "Live · 启动失败",
                    "telemetry_cache": format!("模型 {resolved_model}"),
                    "telemetry_ctx": "错误",
                    "terminal_line": format!("[chat err] spawn failed: {msg}"),
                    "assistant": {
                        "id": "err-spawn",
                        "role": "assistant",
                        "content": msg,
                        "command_banner": "",
                        "goal_banner": "",
                        "goal_time": "",
                        "step_summary": "引擎启动失败",
                        "step_kind": "cmd",
                        "step_detail": msg,
                        "status_note": "",
                        "error_note": msg,
                        "tokens": "",
                    }
                }),
            );
        }
    };

    let stdout_handle = child.stdout.take().map(|out| {
        thread::spawn(move || {
            let mut lines = Vec::new();
            for line in BufReader::new(out).lines().flatten() {
                if !line.trim().is_empty() {
                    lines.push(line);
                }
            }
            lines
        })
    });
    let stderr_handle = child.stderr.take().map(|err| {
        thread::spawn(move || {
            let mut lines = Vec::new();
            for line in BufReader::new(err).lines().flatten() {
                if !line.trim().is_empty() {
                    lines.push(line);
                }
            }
            lines
        })
    });

    let exit_code = child.wait().ok().and_then(|s| s.code()).unwrap_or(1);
    let elapsed_ms = started.elapsed().as_millis();
    let stdout_lines = stdout_handle.and_then(|h| h.join().ok()).unwrap_or_default();
    let stderr_lines = stderr_handle.and_then(|h| h.join().ok()).unwrap_or_default();

    let mut session_id = req_sid.to_string();
    let mut thinking = String::new();
    let mut final_text = String::new();
    let mut error_msg = String::new();

    for ln in &stdout_lines {
        if let Ok(ev) = serde_json::from_str::<Value>(ln) {
            if let Some(sid) = ev.get("sessionId").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                session_id = sid.to_string();
            }
            match ev.get("type").and_then(|v| v.as_str()).unwrap_or("") {
                "thinking" => {
                    if let Some(t) = ev.get("text").and_then(|v| v.as_str()) {
                        if !thinking.is_empty() {
                            thinking.push('\n');
                        }
                        thinking.push_str(t);
                    }
                }
                "final" => {
                    if let Some(t) = ev.get("text").and_then(|v| v.as_str()) {
                        final_text = t.to_string();
                    }
                }
                "error" => {
                    if let Some(m) = ev.get("message").and_then(|v| v.as_str()) {
                        error_msg = m.to_string();
                    }
                }
                _ => {}
            }
        }
    }

    if error_msg.is_empty() && exit_code != 0 {
        error_msg = stderr_lines.join("\n");
        if error_msg.trim().is_empty() {
            error_msg = format!("dsh-cli-host exited with code {exit_code}");
        }
    }

    let ok = exit_code == 0 && error_msg.is_empty();
    let seq_stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    let (content, step_summary, step_detail, error_note) = if ok {
        let sum = if !thinking.is_empty() {
            format!("思考过程 · {elapsed_ms} ms")
        } else {
            format!("原生 DSH 引擎响应 · {elapsed_ms} ms")
        };
        let det = if !thinking.is_empty() {
            thinking.clone()
        } else {
            format!("model={resolved_model} · session={session_id} · V4 JSONL persisted")
        };
        (final_text.clone(), sum, det, String::new())
    } else {
        let friendly = if error_msg.contains("MISSING_CREDENTIAL") || error_msg.contains("API key") {
            format!(
                "调用失败：缺少有效的 API 密钥（环境变量 `{}`）。\n\n原始诊断：`{}`",
                cfg.api_key_env,
                error_msg.trim()
            )
        } else {
            format!("调用失败（exit {exit_code}）：{}", error_msg.trim())
        };
        (
            friendly,
            format!("引擎返回错误（exit {exit_code}）"),
            error_msg.clone(),
            error_msg.clone(),
        )
    };

    let terminal_line = if ok {
        format!("[chat ok] model={resolved_model} sid={session_id} elapsed={elapsed_ms}ms")
    } else {
        format!("[chat err] exit={exit_code} model={resolved_model} elapsed={elapsed_ms}ms")
    };

    let status = if ok { 200 } else { 200 };
    (
        status,
        json!({
            "ok": ok,
            "session_id": session_id,
            "title": short_title(prompt),
            "error": error_note,
            "telemetry_turns": format!("Live · {elapsed_ms} ms"),
            "telemetry_cache": format!("模型 {resolved_model}"),
            "telemetry_ctx": if ok { "已落盘" } else { "错误" },
            "terminal_line": terminal_line,
            "assistant": {
                "id": format!("a-live-{seq_stamp}"),
                "role": "assistant",
                "content": content,
                "command_banner": "",
                "goal_banner": "",
                "goal_time": "",
                "step_summary": step_summary,
                "step_kind": "plan",
                "step_detail": step_detail,
                "status_note": "",
                "error_note": error_note,
                "tokens": format!("{elapsed_ms} ms"),
            },
        }),
    )
}

fn cap_utf8_bytes(bytes: &[u8], limit: usize) -> String {
    if bytes.len() <= limit {
        return String::from_utf8_lossy(bytes).to_string();
    }
    let mut s = String::from_utf8_lossy(&bytes[..limit]).to_string();
    s.push_str("\n... [output truncated at 16 KiB]");
    s
}

fn handle_command(cfg: &BridgeConfig, body: &Value) -> (u16, Value) {
    let command = body.get("command").and_then(|v| v.as_str()).unwrap_or("").trim();
    if command.is_empty() {
        return (400, json!({ "ok": false, "error": "missing command" }));
    }
    let effective_cwd = body
        .get("cwd")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| cfg.workspace_dir.clone());

    let mut cmd = if cfg!(windows) {
        let mut c = Command::new("pwsh");
        c.arg("-NoProfile").arg("-Command").arg(command);
        c
    } else {
        let mut c = Command::new("sh");
        c.arg("-c").arg(command);
        c
    };
    cmd.current_dir(&effective_cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let started = Instant::now();
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            let msg = format!("spawn command: {e}");
            return (
                500,
                json!({
                    "ok": false,
                    "exit_code": -1,
                    "stdout": "",
                    "stderr": msg,
                    "diff_lines": [],
                    "terminal_line": format!("$ {command} -> spawn error: {e}"),
                    "assistant": {
                        "id": "gate-err-spawn",
                        "role": "assistant",
                        "content": format!("命令启动失败：`{e}`"),
                        "command_banner": "",
                        "goal_banner": "",
                        "goal_time": "",
                        "step_summary": "命令启动失败",
                        "step_kind": "cmd",
                        "step_detail": msg,
                        "status_note": "",
                        "error_note": msg,
                        "tokens": "",
                    }
                }),
            );
        }
    };

    let (tx, rx) = mpsc::channel();
    let out_pipe = child.stdout.take();
    let err_pipe = child.stderr.take();
    let out_h = thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut p) = out_pipe {
            let _ = p.read_to_end(&mut buf);
        }
        buf
    });
    let err_h = thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut p) = err_pipe {
            let _ = p.read_to_end(&mut buf);
        }
        buf
    });
    thread::spawn(move || {
        let deadline = Duration::from_secs(CMD_TIMEOUT_SECS);
        let start = Instant::now();
        loop {
            match child.try_wait() {
                Ok(Some(st)) => {
                    let _ = tx.send(Some(st.code().unwrap_or(1)));
                    return;
                }
                Ok(None) => {
                    if start.elapsed() >= deadline {
                        let _ = child.kill();
                        let _ = child.wait();
                        let _ = tx.send(None);
                        return;
                    }
                    thread::sleep(Duration::from_millis(25));
                }
                Err(_) => {
                    let _ = tx.send(Some(1));
                    return;
                }
            }
        }
    });

    let wait_res = rx.recv_timeout(Duration::from_secs(CMD_TIMEOUT_SECS + 5)).ok().flatten();
    let elapsed_ms = started.elapsed().as_millis();
    let stdout = cap_utf8_bytes(&out_h.join().unwrap_or_default(), MAX_CMD_BYTES);
    let stderr = cap_utf8_bytes(&err_h.join().unwrap_or_default(), MAX_CMD_BYTES);
    let (ok, exit_code, timed_out) = match wait_res {
        Some(c) => (c == 0, c, false),
        None => (false, -1, true),
    };

    let diff_lines = collect_git_diff(&effective_cwd);
    let mut detail = String::new();
    if !stdout.trim().is_empty() {
        detail.push_str(stdout.trim_end());
    }
    if !stderr.trim().is_empty() {
        if !detail.is_empty() {
            detail.push_str("\n--- stderr ---\n");
        }
        detail.push_str(stderr.trim_end());
    }
    if detail.is_empty() {
        detail = "(无输出)".to_string();
    }

    let content = if timed_out {
        format!("命令超时（>{CMD_TIMEOUT_SECS}s）：`{command}`")
    } else {
        format!(
            "已执行 `{command}`（exit `{exit_code}`, {elapsed_ms} ms）：\n\n```text\n{detail}\n```"
        )
    };
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    (
        200,
        json!({
            "ok": ok,
            "exit_code": exit_code,
            "stdout": stdout,
            "stderr": stderr,
            "diff_lines": diff_lines,
            "terminal_line": format!("$ {command} -> exit {exit_code} ({elapsed_ms} ms)"),
            "assistant": {
                "id": format!("gate-live-{stamp}"),
                "role": "assistant",
                "content": content,
                "command_banner": "",
                "goal_banner": "",
                "goal_time": "",
                "step_summary": format!("执行了命令（exit {exit_code} · {elapsed_ms} ms）"),
                "step_kind": "cmd",
                "step_detail": detail,
                "status_note": "",
                "error_note": if ok { "" } else { stderr.trim() },
                "tokens": format!("{elapsed_ms} ms"),
            }
        }),
    )
}

fn read_http_request(stream: &mut TcpStream) -> Option<(String, String, Value)> {
    let mut reader = BufReader::new(stream.try_clone().ok()?);
    let mut req_line = String::new();
    if reader.read_line(&mut req_line).ok()? == 0 {
        return None;
    }
    let mut parts = req_line.split_whitespace();
    let method = parts.next()?.to_string();
    let raw_target = parts.next()?.to_string();
    let path = raw_target
        .split('?')
        .next()
        .unwrap_or(&raw_target)
        .to_string();

    let mut headers: BTreeMap<String, String> = BTreeMap::new();
    loop {
        let mut line = String::new();
        let n = reader.read_line(&mut line).ok()?;
        if n == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }

    let content_len = headers
        .get("content-length")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(0);
    let mut body_bytes = vec![0u8; content_len];
    if content_len > 0 {
        reader.read_exact(&mut body_bytes).ok()?;
    }

    // Normalize both direct JSON objects (AV/Rust) and JSON-stringified objects (Vue).
    let parsed_body = if body_bytes.is_empty() {
        json!({})
    } else {
        let v: Value = serde_json::from_slice(&body_bytes).unwrap_or_else(|_| json!({}));
        match v {
            Value::String(inner) => serde_json::from_str::<Value>(&inner).unwrap_or_else(|_| json!({})),
            other => other,
        }
    };

    Some((method, path, parsed_body))
}

fn send_http_response(stream: &mut TcpStream, status: u16, body: Option<&Value>) {
    let reason = match status {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        _ => "Internal Server Error",
    };
    let payload = body
        .map(|v| v.to_string().into_bytes())
        .unwrap_or_default();
    let header = format!(
        "HTTP/1.1 {status} {reason}\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
         Access-Control-Allow-Headers: Content-Type\r\n\
         Content-Type: application/json; charset=utf-8\r\n\
         Content-Length: {}\r\n\
         Connection: close\r\n\r\n",
        payload.len()
    );
    let _ = stream.write_all(header.as_bytes());
    if !payload.is_empty() {
        let _ = stream.write_all(&payload);
    }
    let _ = stream.flush();
}

fn handle_client(mut stream: TcpStream, cfg: Arc<BridgeConfig>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(120)));

    let Some((method, path, body)) = read_http_request(&mut stream) else {
        return;
    };

    if method == "OPTIONS" {
        send_http_response(&mut stream, 204, None);
        return;
    }

    let (status, resp) = match (method.as_str(), path.as_str()) {
        ("GET", "/api/desktop/health") => (
            200,
            json!({
                "ok": true,
                "mode": "live",
                "version": DSH_VERSION,
                "workspace": cfg.workspace_name,
                "cwd": clean_display_path(&cfg.workspace_dir),
                "sessions_dir": clean_display_path(&cfg.sessions_dir),
                "model": cfg.model,
            }),
        ),
        ("GET", "/api/desktop/bootstrap") => handle_bootstrap(&cfg),
        ("GET", "/api/desktop/diff") => (
            200,
            json!({
                "ok": true,
                "diff_lines": collect_git_diff(&cfg.workspace_dir),
            }),
        ),
        ("POST", "/api/desktop/session/load") => handle_session_load(&cfg, &body),
        ("POST", "/api/desktop/file") => handle_read_file(&cfg, &body),
        ("POST", "/api/desktop/chat") => handle_chat(&cfg, &body),
        ("POST", "/api/desktop/command") => handle_command(&cfg, &body),
        _ => (404, json!({ "ok": false, "error": format!("unknown route: {method} {path}") })),
    };

    send_http_response(&mut stream, status, Some(&resp));
}

pub fn run_desktop_bridge(args: &[String]) -> i32 {
    let cfg = match parse_config(args) {
        Ok(c) => Arc::new(c),
        Err(e) => {
            eprintln!("dsh: {e}");
            return 1;
        }
    };

    let addr = ("127.0.0.1", cfg.port);
    let listener = match TcpListener::bind(addr) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("dsh: desktop-bridge bind 127.0.0.1:{} failed: {e}", cfg.port);
            return 1;
        }
    };

    println!(
        "{}",
        json!({
            "type": "ready",
            "mode": "desktop-bridge",
            "url": format!("http://127.0.0.1:{}", cfg.port),
            "workspace": cfg.workspace_name,
            "cwd": clean_display_path(&cfg.workspace_dir),
            "sessions_dir": clean_display_path(&cfg.sessions_dir),
            "model": cfg.model,
        })
    );
    let _ = std::io::stdout().flush();

    for incoming in listener.incoming() {
        match incoming {
            Ok(stream) => {
                let c = Arc::clone(&cfg);
                thread::spawn(move || handle_client(stream, c));
            }
            Err(e) => {
                eprintln!("dsh: desktop-bridge accept error: {e}");
            }
        }
    }
    0
}
