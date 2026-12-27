//! Interactive linear scrollback + dynamic tail TUI for `dsh tui` / `dsh --profile tui`,
//! adapted from `D:/autostack/auto-ai/crates/auto-ai-cli/src/linear/mod.rs` and
//! `D:/autostack/auto-shell/ash/ash/src/frontend/tail_chat.rs`.
//!
//! Each turn drives the exact same native Auto Musk engine binary in
//! `headless --json` mode sharing the same persisted DSH V4 `session.v4.jsonl`,
//! ensuring zero divergence between headless and interactive execution paths,
//! leak-free cancellation, and seamless `--resume <session-id>`.

pub mod render;
pub mod term;

use std::io::{self, BufRead, BufReader, IsTerminal, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use crossterm::event::{self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use serde_json::Value;
use tui_textarea::TextArea;

use crate::args::RunOptions;
use crate::diagnostics::resolve_dsh_home;

use render::*;
use term::LinearTerm;

const SPINNER_STRS: [&str; 3] = [".", "..", "..."];

pub struct LinearState {
    pub model: String,
    pub session_id: String,
    pub has_session_history: bool,
    pub reasoning_effort: Option<String>,
    pub input: TextArea<'static>,
    pub history: Vec<String>,
    pub history_idx: Option<usize>,
    pub is_streaming: bool,
    pub turn: u32,
    pub total_tokens: u64,
    pub active_thinking: String,
    pub active_answer: String,
    pub running_tool: Option<String>,
    pub tip: String,
    pub spinner_frame: usize,
    pub last_spinner_tick: Instant,
    pub quit_armed: bool,
    pub should_quit: bool,
    pub dirty: bool,
}

impl LinearState {
    fn new(model: String, session_id: String, has_session_history: bool, reasoning_effort: Option<String>) -> Self {
        Self {
            model,
            session_id,
            has_session_history,
            reasoning_effort,
            input: new_input_textarea(),
            history: Vec::new(),
            history_idx: None,
            is_streaming: false,
            turn: 0,
            total_tokens: 0,
            active_thinking: String::new(),
            active_answer: String::new(),
            running_tool: None,
            tip: String::new(),
            spinner_frame: 0,
            last_spinner_tick: Instant::now(),
            quit_armed: false,
            should_quit: false,
            dirty: true,
        }
    }

    pub fn spinner_str(&self) -> &'static str {
        SPINNER_STRS[self.spinner_frame % SPINNER_STRS.len()]
    }

    fn take_input(&mut self) -> String {
        let text = self.input.lines().join("\n");
        self.input = new_input_textarea();
        text
    }

    fn reset_streaming(&mut self) {
        self.is_streaming = false;
        self.running_tool = None;
        self.active_thinking.clear();
        self.active_answer.clear();
        self.quit_armed = false;
    }
}

fn new_input_textarea() -> TextArea<'static> {
    let mut input = TextArea::default();
    input.set_placeholder_text("Enter=发送 · Shift/Ctrl+Enter=换行 · Esc=取消运行");
    input.set_cursor_line_style(ratatui::style::Style::default());
    input.set_block(
        ratatui::widgets::Block::default()
            .borders(ratatui::widgets::Borders::ALL)
            .border_set(ratatui::symbols::border::ROUNDED)
            .title(" 输入 ")
            .border_style(ratatui::style::Style::default().fg(ratatui::style::Color::DarkGray))
            .padding(ratatui::widgets::Padding::left(1)),
    );
    input
}

fn generate_session_id() -> String {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("session-{stamp}-{}", std::process::id())
}

fn default_sessions_dir() -> String {
    resolve_dsh_home()
        .join("sessions")
        .to_string_lossy()
        .to_string()
}

fn effective_sessions_dir(opts: &RunOptions) -> String {
    opts.sessions_dir
        .clone()
        .or_else(|| std::env::var("DSH_SESSIONS_DIR").ok().filter(|s| !s.is_empty()))
        .unwrap_or_else(default_sessions_dir)
}

enum TurnMsg {
    Event(Value),
    Stderr(String),
    Finished(i32),
}

struct ActiveTurn {
    rx: mpsc::Receiver<TurnMsg>,
    cancel_file: PathBuf,
    child_pid: u32,
}

fn spawn_turn(
    opts: &RunOptions,
    sessions_dir: &str,
    session_id: &str,
    has_session_history: bool,
    model: &str,
    reasoning_effort: Option<&str>,
    prompt: &str,
) -> Result<ActiveTurn, String> {
    let exe = std::env::current_exe().map_err(|e| format!("current_exe: {e}"))?;
    let cancel_file = std::env::temp_dir().join(format!(
        "dsh-tui-cancel-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    let _ = std::fs::remove_file(&cancel_file);

    let mut cmd = Command::new(exe);
    cmd.arg("--profile")
        .arg("headless")
        .arg("--json")
        .arg("--sessions-dir")
        .arg(sessions_dir)
        .arg("--model")
        .arg(model)
        .arg("--cancel-file")
        .arg(&cancel_file);
    if has_session_history {
        cmd.arg("--session-id").arg(session_id);
    }
    if let Some(ref p) = opts.provider {
        cmd.arg("--provider").arg(p);
    }
    if let Some(ref u) = opts.base_url {
        cmd.arg("--base-url").arg(u);
    }
    if let Some(ref k) = opts.api_key_env {
        cmd.arg("--api-key-env").arg(k);
    }
    if let Some(ref c) = opts.cwd {
        cmd.arg("--cwd").arg(c);
    }
    if let Some(re) = reasoning_effort {
        cmd.arg("--reasoning-effort").arg(re);
    }
    cmd.arg("--").arg(prompt);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child: Child = cmd.spawn().map_err(|e| format!("spawn turn: {e}"))?;
    let child_pid = child.id();
    let (tx, rx) = mpsc::channel();

    if let Some(stdout) = child.stdout.take() {
        let tx_out = tx.clone();
        std::thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines().flatten() {
                if let Ok(val) = serde_json::from_str::<Value>(&line) {
                    if tx_out.send(TurnMsg::Event(val)).is_err() {
                        break;
                    }
                }
            }
        });
    }
    if let Some(stderr) = child.stderr.take() {
        let tx_err = tx.clone();
        std::thread::spawn(move || {
            let reader = BufReader::new(stderr);
            for line in reader.lines().flatten() {
                if !line.trim().is_empty() {
                    let _ = tx_err.send(TurnMsg::Stderr(line));
                }
            }
        });
    }

    let cf_cleanup = cancel_file.clone();
    std::thread::spawn(move || {
        let code = child.wait().ok().and_then(|s| s.code()).unwrap_or(1);
        let _ = std::fs::remove_file(&cf_cleanup);
        let _ = tx.send(TurnMsg::Finished(code));
    });

    Ok(ActiveTurn {
        rx,
        cancel_file,
        child_pid,
    })
}

fn handle_slash(cmd: &str, s: &mut LinearState, term: Option<&mut LinearTerm>) -> bool {
    let trimmed = cmd.trim();
    if trimmed == "/exit" || trimmed == "/quit" {
        s.should_quit = true;
        return true;
    }
    if trimmed == "/help" {
        let msg = "命令: /help · /session · /model [name] · /think [low|medium|high|off] · /clear · /exit";
        if let Some(t) = term {
            let _ = t.commit(vec![ratatui::text::Line::styled(
                msg.to_string(),
                ratatui::style::Style::default().fg(ratatui::style::Color::DarkGray),
            )]);
        } else {
            println!("{msg}");
        }
        return true;
    }
    if trimmed == "/session" {
        let msg = format!("session: {}", s.session_id);
        if let Some(t) = term {
            let _ = t.commit(vec![ratatui::text::Line::raw(msg)]);
        } else {
            println!("{msg}");
        }
        return true;
    }
    if let Some(rest) = trimmed.strip_prefix("/model") {
        let arg = rest.trim();
        if !arg.is_empty() {
            s.model = arg.to_string();
        }
        let msg = format!("model: {}", s.model);
        if let Some(t) = term {
            let _ = t.commit(vec![ratatui::text::Line::raw(msg)]);
        } else {
            println!("{msg}");
        }
        return true;
    }
    if let Some(rest) = trimmed.strip_prefix("/think") {
        let arg = rest.trim();
        if arg == "off" || arg == "none" {
            s.reasoning_effort = None;
        } else if !arg.is_empty() {
            s.reasoning_effort = Some(arg.to_string());
        }
        let cur = s.reasoning_effort.as_deref().unwrap_or("default");
        let msg = format!("reasoningEffort: {cur}");
        if let Some(t) = term {
            let _ = t.commit(vec![ratatui::text::Line::raw(msg)]);
        } else {
            println!("{msg}");
        }
        return true;
    }
    if trimmed == "/clear" {
        if let Some(t) = term {
            let _ = t.clear_screen();
        }
        return true;
    }
    false
}

/// Entry point for `dsh tui` / `dsh --profile tui`.
/// Automatically uses linear TUI on a real TTY, or plain piped mode otherwise.
pub fn run_tui(opts: &RunOptions) -> i32 {
    if io::stdin().is_terminal() && io::stdout().is_terminal() {
        run_linear_chat(opts)
    } else {
        run_piped_chat(opts)
    }
}

/// Non-TTY fallback: reads one prompt per line from stdin (or runs `opts.task`
/// if given), driving the same persisted session across turns.
pub fn run_piped_chat(opts: &RunOptions) -> i32 {
    let sessions_dir = effective_sessions_dir(opts);
    let model = opts
        .model
        .clone()
        .or_else(|| std::env::var("DSH_MODEL").ok().filter(|s| !s.is_empty()))
        .unwrap_or_else(|| "deepseek-flash".to_string());
    let has_existing = opts.session_id.is_some();
    let mut session_id = opts.session_id.clone().unwrap_or_else(generate_session_id);
    let mut has_history = has_existing;
    let mut state = LinearState::new(model, session_id.clone(), has_existing, opts.reasoning_effort.clone());

    let prompts: Vec<String> = if let Some(ref t) = opts.task {
        vec![t.clone()]
    } else {
        let mut list = Vec::new();
        let stdin = io::stdin();
        for line in stdin.lock().lines().flatten() {
            let tr = line.trim();
            if !tr.is_empty() {
                list.push(tr.to_string());
            }
        }
        list
    };

    let mut exit_code = 0;
    for prompt in prompts {
        if prompt.starts_with('/') && handle_slash(&prompt, &mut state, None) {
            if state.should_quit {
                break;
            }
            continue;
        }
        let turn = match spawn_turn(
            opts,
            &sessions_dir,
            &session_id,
            has_history,
            &state.model,
            state.reasoning_effort.as_deref(),
            &prompt,
        ) {
            Ok(t) => t,
            Err(e) => {
                eprintln!("dsh: {e}");
                return 1;
            }
        };
        let mut final_text = String::new();
        let mut last_err = String::new();
        let mut turn_code = 0;
        while let Ok(msg) = turn.rx.recv() {
            match msg {
                TurnMsg::Event(ev) => {
                    let ty = ev.get("type").and_then(|v| v.as_str()).unwrap_or("");
                    match ty {
                        "session" => {
                            if let Some(sid) = ev.get("sessionId").and_then(|v| v.as_str()) {
                                session_id = sid.to_string();
                                state.session_id = session_id.clone();
                            }
                        }
                        "thinking" => {
                            if let Some(t) = ev.get("text").and_then(|v| v.as_str()) {
                                eprintln!("dsh: reasoning:\n{t}");
                            }
                        }
                        "final" => {
                            if let Some(sid) = ev.get("sessionId").and_then(|v| v.as_str()) {
                                session_id = sid.to_string();
                                state.session_id = session_id.clone();
                            }
                            if let Some(t) = ev.get("text").and_then(|v| v.as_str()) {
                                final_text = t.to_string();
                            }
                        }
                        "error" => {
                            if let Some(m) = ev.get("message").and_then(|v| v.as_str()) {
                                last_err = m.to_string();
                            }
                        }
                        _ => {}
                    }
                }
                TurnMsg::Stderr(line) => {
                    eprintln!("{line}");
                }
                TurnMsg::Finished(code) => {
                    turn_code = code;
                    break;
                }
            }
        }
        if turn_code != 0 {
            if !last_err.is_empty() {
                eprintln!("dsh: {last_err}");
            }
            exit_code = turn_code;
            break;
        }
        println!("{final_text}");
        let _ = io::stdout().flush();
        has_history = true;
        state.has_session_history = true;
    }
    exit_code
}

pub fn run_linear_chat(opts: &RunOptions) -> i32 {
    term::install_panic_hook();
    let mut term = match LinearTerm::new() {
        Ok(t) => t,
        Err(e) => {
            eprintln!("dsh: failed to start linear TUI ({e}); falling back to piped mode");
            return run_piped_chat(opts);
        }
    };

    let sessions_dir = effective_sessions_dir(opts);
    let model = opts
        .model
        .clone()
        .or_else(|| std::env::var("DSH_MODEL").ok().filter(|s| !s.is_empty()))
        .unwrap_or_else(|| "deepseek-flash".to_string());
    let has_existing = opts.session_id.is_some();
    let session_id = opts.session_id.clone().unwrap_or_else(generate_session_id);
    let mut state = LinearState::new(model, session_id, has_existing, opts.reasoning_effort.clone());
    let mut active: Option<ActiveTurn> = None;

    let _ = term.commit(vec![ratatui::text::Line::styled(
        format!(
            "dsh {} │ model: {} │ session: {} │ /help 查看命令",
            crate::args::DSH_VERSION,
            state.model,
            state.session_id
        ),
        ratatui::style::Style::default().fg(ratatui::style::Color::DarkGray),
    )]);

    if let Some(ref initial) = opts.task {
        let _ = term.commit(user_lines(initial, "> "));
        state.turn += 1;
        state.is_streaming = true;
        match spawn_turn(
            opts,
            &sessions_dir,
            &state.session_id,
            state.has_session_history,
            &state.model,
            state.reasoning_effort.as_deref(),
            initial,
        ) {
            Ok(t) => active = Some(t),
            Err(e) => {
                let _ = term.commit(error_lines(&e));
                state.reset_streaming();
            }
        }
    }

    while !state.should_quit {
        if let Some(ref turn) = active {
            let mut finished: Option<i32> = None;
            while let Ok(msg) = turn.rx.try_recv() {
                state.dirty = true;
                match msg {
                    TurnMsg::Event(ev) => {
                        let ty = ev.get("type").and_then(|v| v.as_str()).unwrap_or("");
                        match ty {
                            "session" => {
                                if let Some(sid) = ev.get("sessionId").and_then(|v| v.as_str()) {
                                    state.session_id = sid.to_string();
                                }
                            }
                            "status" => {
                                if let Some(usage) = ev.get("usage") {
                                    if let Some(tot) = usage.get("totalTokens").and_then(|v| v.as_u64()) {
                                        state.total_tokens += tot;
                                    }
                                }
                            }
                            "thinking" => {
                                if let Some(t) = ev.get("text").and_then(|v| v.as_str()) {
                                    state.active_thinking = t.to_string();
                                    let _ = term.commit(thinking_lines(t));
                                    state.active_thinking.clear();
                                }
                            }
                            "text" => {
                                if let Some(t) = ev.get("text").and_then(|v| v.as_str()) {
                                    state.active_answer = t.to_string();
                                }
                            }
                            "tool_call" => {
                                let name = ev.get("tool").and_then(|v| v.as_str()).unwrap_or("tool");
                                state.running_tool = Some(name.to_string());
                            }
                            "tool_result" => {
                                let status = ev.get("status").and_then(|v| v.as_str()).unwrap_or("completed");
                                let res = ev.get("result").and_then(|v| v.as_str()).unwrap_or("");
                                let name = state.running_tool.take().unwrap_or_else(|| "tool".into());
                                let short: String = res.lines().next().unwrap_or("").chars().take(80).collect();
                                let _ = term.commit(tool_line(&name, status, &short));
                            }
                            "final" => {
                                if let Some(sid) = ev.get("sessionId").and_then(|v| v.as_str()) {
                                    state.session_id = sid.to_string();
                                }
                                if let Some(t) = ev.get("text").and_then(|v| v.as_str()) {
                                    if !t.is_empty() {
                                        let _ = term.commit(answer_lines(t));
                                    }
                                }
                            }
                            "error" => {
                                if let Some(m) = ev.get("message").and_then(|v| v.as_str()) {
                                    let _ = term.commit(error_lines(m));
                                }
                            }
                            _ => {}
                        }
                    }
                    TurnMsg::Stderr(line) => {
                        state.tip = line;
                    }
                    TurnMsg::Finished(code) => {
                        finished = Some(code);
                        break;
                    }
                }
            }
            if let Some(code) = finished {
                active = None;
                state.reset_streaming();
                if code == 0 {
                    state.has_session_history = true;
                }
                state.dirty = true;
            }
        }

        if state.is_streaming && state.last_spinner_tick.elapsed() >= Duration::from_millis(400) {
            state.spinner_frame = (state.spinner_frame + 1) % SPINNER_STRS.len();
            state.last_spinner_tick = Instant::now();
            state.dirty = true;
        }

        if state.dirty {
            draw_tail(&mut term.terminal, &state);
            state.dirty = false;
        }

        if event::poll(POLL_MS).unwrap_or(false) {
            if let Ok(Event::Key(key)) = event::read() {
                if key.kind != KeyEventKind::Press {
                    continue;
                }
                state.dirty = true;
                handle_key(key, &mut state, &mut active, &mut term, opts, &sessions_dir);
            }
        }
    }

    if let Some(turn) = active.take() {
        let _ = std::fs::write(&turn.cancel_file, b"1");
        let _ = turn.child_pid;
    }
    term.restore();
    println!("\nResume with: dsh tui --resume {}", state.session_id);
    0
}

fn handle_key(
    key: KeyEvent,
    s: &mut LinearState,
    active: &mut Option<ActiveTurn>,
    term: &mut LinearTerm,
    opts: &RunOptions,
    sessions_dir: &str,
) {
    match key.code {
        KeyCode::Char('c') if key.modifiers.contains(KeyModifiers::CONTROL) => {
            if s.is_streaming {
                if s.quit_armed {
                    s.should_quit = true;
                } else {
                    s.quit_armed = true;
                    s.tip = "再次按 Ctrl-C 退出".to_string();
                }
            } else {
                s.should_quit = true;
            }
        }
        KeyCode::Esc => {
            if let Some(ref turn) = active {
                let _ = std::fs::write(&turn.cancel_file, b"1");
                s.tip = "正在取消当前回合...".to_string();
            } else {
                s.quit_armed = false;
            }
        }
        KeyCode::Enter
            if key.modifiers.contains(KeyModifiers::SHIFT)
                || key.modifiers.contains(KeyModifiers::CONTROL) =>
        {
            s.input.insert_newline();
        }
        KeyCode::Enter => {
            if s.is_streaming {
                s.tip = "当前回合进行中，按 Esc 可取消".to_string();
                return;
            }
            let text = s.take_input();
            let trimmed = text.trim();
            if trimmed.is_empty() {
                return;
            }
            s.history.push(text.clone());
            s.history_idx = None;
            s.tip.clear();
            if trimmed.starts_with('/') && handle_slash(trimmed, s, Some(term)) {
                return;
            }
            let _ = term.commit(user_lines(&text, "> "));
            s.turn += 1;
            s.is_streaming = true;
            match spawn_turn(
                opts,
                sessions_dir,
                &s.session_id,
                s.has_session_history,
                &s.model,
                s.reasoning_effort.as_deref(),
                trimmed,
            ) {
                Ok(t) => *active = Some(t),
                Err(e) => {
                    let _ = term.commit(error_lines(&e));
                    s.reset_streaming();
                }
            }
        }
        KeyCode::Up if s.input.lines().len() <= 1 && !s.history.is_empty() => {
            let next = match s.history_idx {
                None => s.history.len() - 1,
                Some(0) => 0,
                Some(i) => i - 1,
            };
            s.history_idx = Some(next);
            let item = s.history[next].clone();
            s.input = new_input_textarea();
            s.input.insert_str(item);
        }
        KeyCode::Down if s.input.lines().len() <= 1 => {
            if let Some(i) = s.history_idx {
                if i + 1 < s.history.len() {
                    s.history_idx = Some(i + 1);
                    let item = s.history[i + 1].clone();
                    s.input = new_input_textarea();
                    s.input.insert_str(item);
                } else {
                    s.history_idx = None;
                    s.input = new_input_textarea();
                }
            }
        }
        _ => {
            s.quit_armed = false;
            s.input.input(key);
        }
    }
}
