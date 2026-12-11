// PLAN-110: the disk session journal service.
//
// The journal of session `<id>` is `<home>/sessions/<id>/journal.jsonl`. Its
// first frame carries the header; the others are the committed event
// envelopes of PLAN-109. A frame is `{"body":<JSON>,"crc32c":"xxxxxxxx"}\n`
// where the CRC covers the raw bytes of `body`.
//
// This service is handwritten Rust because the Auto source of this build
// chain has no file lock, no sync and no CRC. The Auto driver sends one
// request file per operation and reads the answer file:
//
//   session/<op>.req   `op|argument|...`; `append` also writes `<op>.body`
//   session/<op>.ack   `ok ...` or `err <code>` (`list` answers JSON)
//   session/hist/<seq> the committed event `<seq>` of the opened journal
//
// Operations: open (create | resume | inspect), append, tool, stop, list.
// One process holds at most one session. A writer holds an exclusive lock
// and a reader a shared lock on the stable `journal.lock`; the lock lives
// as long as the handle, so a killed process releases it.
//
// `tool` is the fixture tool of the acceptance: it counts the call in a
// file of its own, synced before it answers. `stop` publishes a handshake
// file at a named point of the dispatch and parks: the acceptance kills
// the process there.

use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use crate::io_service::{publish, Cancel};

pub const MAX_LINE: usize = 1024 * 1024;

/// Frame checksum: CRC-32C (Castagnoli), reflected, init and xor 0xFFFFFFFF.
fn crc32c(data: &[u8]) -> u32 {
    static TABLE: OnceLock<[u32; 256]> = OnceLock::new();
    let t = TABLE.get_or_init(|| {
        let mut t = [0u32; 256];
        for i in 0..256 {
            let mut c = i as u32;
            for _ in 0..8 {
                c = if c & 1 != 0 { 0x82F63B78 ^ (c >> 1) } else { c >> 1 };
            }
            t[i] = c;
        }
        t
    });
    let mut c = !0u32;
    for b in data {
        c = t[((c ^ *b as u32) & 0xFF) as usize] ^ (c >> 8);
    }
    !c
}

/// A JSON string literal (the callers pass paths and identifiers).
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

fn frame_of(body: &str) -> String {
    format!("{{\"body\":{},\"crc32c\":\"{:08x}\"}}\n", body, crc32c(body.as_bytes()))
}

// ---- a small JSON reader that keeps the span of every value ----

#[derive(Debug)]
enum Json {
    Null,
    Bool(bool),
    Num(String),
    Str(String),
    Arr(Vec<Json>),
    Obj(Vec<(String, Json)>),
}

struct Reader<'a> {
    b: &'a [u8],
    at: usize,
}

impl<'a> Reader<'a> {
    fn ws(&mut self) {
        while self.at < self.b.len() && matches!(self.b[self.at], b' ' | b'\t' | b'\r' | b'\n') {
            self.at += 1;
        }
    }

    fn value(&mut self) -> Result<(Json, usize, usize), ()> {
        self.ws();
        let b = self.b;
        let start = self.at;
        if start >= b.len() {
            return Err(());
        }
        let v = match b[start] {
            b'n' if b[start..].starts_with(b"null") => {
                self.at += 4;
                Json::Null
            }
            b't' if b[start..].starts_with(b"true") => {
                self.at += 4;
                Json::Bool(true)
            }
            b'f' if b[start..].starts_with(b"false") => {
                self.at += 5;
                Json::Bool(false)
            }
            b'"' => Json::Str(self.string()?),
            b'[' => {
                self.at += 1;
                let mut items = Vec::new();
                self.ws();
                if self.b.get(self.at) == Some(&b']') {
                    self.at += 1;
                } else {
                    loop {
                        items.push(self.value()?.0);
                        self.ws();
                        match self.b.get(self.at) {
                            Some(b',') => self.at += 1,
                            Some(b']') => {
                                self.at += 1;
                                break;
                            }
                            _ => return Err(()),
                        }
                    }
                }
                Json::Arr(items)
            }
            b'{' => {
                self.at += 1;
                let mut items = Vec::new();
                self.ws();
                if self.b.get(self.at) == Some(&b'}') {
                    self.at += 1;
                } else {
                    loop {
                        self.ws();
                        if self.b.get(self.at) != Some(&b'"') {
                            return Err(());
                        }
                        let key = match self.value()?.0 {
                            Json::Str(s) => s,
                            _ => return Err(()),
                        };
                        self.ws();
                        if self.b.get(self.at) != Some(&b':') {
                            return Err(());
                        }
                        self.at += 1;
                        let item = self.value()?.0;
                        items.push((key, item));
                        self.ws();
                        match self.b.get(self.at) {
                            Some(b',') => self.at += 1,
                            Some(b'}') => {
                                self.at += 1;
                                break;
                            }
                            _ => return Err(()),
                        }
                    }
                }
                Json::Obj(items)
            }
            b'-' | b'0'..=b'9' => {
                while self.at < b.len()
                    && matches!(b[self.at], b'-' | b'+' | b'.' | b'e' | b'E' | b'0'..=b'9')
                {
                    self.at += 1;
                }
                Json::Num(String::from_utf8_lossy(&b[start..self.at]).to_string())
            }
            _ => return Err(()),
        };
        Ok((v, start, self.at))
    }

    fn string(&mut self) -> Result<String, ()> {
        let b = self.b;
        self.at += 1;
        let mut out = String::new();
        loop {
            if self.at >= b.len() {
                return Err(());
            }
            match b[self.at] {
                b'"' => {
                    self.at += 1;
                    return Ok(out);
                }
                b'\\' => {
                    self.at += 1;
                    if self.at >= b.len() {
                        return Err(());
                    }
                    match b[self.at] {
                        b'"' => out.push('"'),
                        b'\\' => out.push('\\'),
                        b'/' => out.push('/'),
                        b'b' => out.push('\u{8}'),
                        b'f' => out.push('\u{c}'),
                        b'n' => out.push('\n'),
                        b'r' => out.push('\r'),
                        b't' => out.push('\t'),
                        b'u' => {
                            if self.at + 4 >= b.len() {
                                return Err(());
                            }
                            let hex = std::str::from_utf8(&b[self.at + 1..self.at + 5]).map_err(|_| ())?;
                            let cp = u32::from_str_radix(hex, 16).map_err(|_| ())?;
                            self.at += 4;
                            out.push(char::from_u32(cp).ok_or(())?);
                        }
                        _ => return Err(()),
                    }
                    self.at += 1;
                }
                byte => {
                    let rest = &b[self.at..];
                    let len = match byte {
                        0x00..=0x7F => 1,
                        0xC0..=0xDF => 2,
                        0xE0..=0xEF => 3,
                        0xF0..=0xF7 => 4,
                        _ => return Err(()),
                    };
                    if rest.len() < len {
                        return Err(());
                    }
                    let s = std::str::from_utf8(&rest[..len]).map_err(|_| ())?;
                    out.push_str(s);
                    self.at += len;
                }
            }
        }
    }
}

fn parse(b: &[u8]) -> Result<(Json, usize, usize), ()> {
    Reader { b, at: 0 }.value()
}

fn member<'a>(v: &'a Json, key: &str) -> Option<&'a Json> {
    match v {
        Json::Obj(items) => items.iter().rev().find(|(k, _)| k == key).map(|(_, v)| v),
        _ => None,
    }
}

fn text_of(v: &Json) -> Option<String> {
    match v {
        Json::Str(s) => Some(s.clone()),
        Json::Num(n) => Some(n.clone()),
        _ => None,
    }
}

// ---- the lock ----

#[cfg(windows)]
mod lock {
    use std::fs::File;
    use std::os::windows::io::AsRawHandle;

    #[link(name = "kernel32")]
    extern "system" {
        fn LockFileEx(h: *mut u8, flags: u32, reserved: u32, low: u32, high: u32, over: *mut u8) -> i32;
    }

    /// Non-blocking lock of the whole file; `false` when another process
    /// holds a conflicting lock.
    pub fn lock(file: &File, exclusive: bool) -> bool {
        let mut over = [0u8; 32];
        // LOCK_FAIL_IMMEDIATELY | LOCK_EXCLUSIVE
        let flags = 1 | if exclusive { 2 } else { 0 };
        let ok = unsafe {
            LockFileEx(file.as_raw_handle() as *mut u8, flags, 0, u32::MAX, 1, over.as_mut_ptr())
        };
        ok != 0
    }
}

#[cfg(not(windows))]
mod lock {
    use std::fs::File;
    pub fn lock(file: &File, exclusive: bool) -> bool {
        if exclusive {
            file.try_lock().is_ok()
        } else {
            file.try_lock_shared().is_ok()
        }
    }
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

/// The workspace is the canonical current directory of the process.
fn workspace_id() -> String {
    std::env::current_dir()
        .and_then(|p| p.canonicalize())
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default()
}

fn safe_name(text: &str) -> String {
    text.chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect()
}

fn effect_path(dir: &Path, turn: &str, step: &str, call_id: &str) -> PathBuf {
    dir.join("effects").join(format!("{}.{}.{}", turn, step, safe_name(call_id)))
}

fn read_count(path: &Path) -> u64 {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|t| t.trim().parse::<u64>().ok())
        .unwrap_or(0)
}

struct Session {
    dir: PathBuf,
    /// Held for the process lifetime: releasing happens by closing it.
    _lock: File,
    last_seq: u64,
    last_turn: u64,
    appends: u32,
}

struct Event {
    seq: u64,
    turn: u64,
    body: Vec<u8>,
}

pub struct SessionService {
    session: Mutex<Option<Session>>,
    /// Journal bytes read by the last `open` (inspect) or `list`.
    read_bytes: std::sync::atomic::AtomicU64,
    /// The shared lock of the last `inspect`, kept until the process exits.
    reader: Mutex<Option<File>>,
}

impl SessionService {
    pub fn new() -> SessionService {
        SessionService {
            session: Mutex::new(None),
            reader: Mutex::new(None),
            read_bytes: std::sync::atomic::AtomicU64::new(0),
        }
    }

    /// Serve one request file and publish its answer. `stop` has no answer.
    /// `false` while the request file is still being written (its line end
    /// is not on disk yet); the watcher asks again.
    pub fn serve(&self, run_dir: &Path, op: &str) -> bool {
        let text = std::fs::read_to_string(run_dir.join("session").join(format!("{op}.req"))).unwrap_or_default();
        if !text.ends_with('\n') {
            return false;
        }
        self.read_bytes.store(0, std::sync::atomic::Ordering::SeqCst);
        let f: Vec<&str> = text.trim_end_matches(['\r', '\n']).split('|').collect();
        let answer = match f.first().copied().unwrap_or("") {
            "open" if f.len() == 4 => self.open(run_dir, f[1], f[2], f[3]),
            "append" if f.len() == 2 => self.append(run_dir, op, f[1]),
            "tool" if f.len() == 4 => self.tool(f[1], f[2], f[3]),
            "stop" if f.len() == 6 => return self.stop(f[1], f[2], f[3], f[4], f[5]),
            "list" if f.len() == 2 => self.list(f[1]),
            _ => "err session_bad_request".to_string(),
        };
        publish(&run_dir.join("session").join(format!("{op}.ack")), answer.as_bytes());
        let read = self.read_bytes.load(std::sync::atomic::Ordering::SeqCst).to_string();
        publish(&run_dir.join("session").join("last_read"), read.as_bytes());
        true
    }

    fn open(&self, run_dir: &Path, home: &str, id: &str, mode: &str) -> String {
        if !valid_id(id) {
            return "err session_bad_id".to_string();
        }
        let dir = PathBuf::from(home).join("sessions").join(id);
        let journal = dir.join("journal.jsonl");
        let writer = mode != "inspect";
        match mode {
            "create" if journal.exists() => return "err session_exists".to_string(),
            "resume" | "inspect" if !journal.exists() => return "err session_not_found".to_string(),
            "create" | "resume" | "inspect" => {}
            _ => return "err session_bad_request".to_string(),
        }
        if std::fs::create_dir_all(&dir).is_err() {
            return "err session_io_failed".to_string();
        }
        let lock = match OpenOptions::new().read(true).write(true).create(true).open(dir.join("journal.lock")) {
            Ok(file) => file,
            Err(_) => return "err session_io_failed".to_string(),
        };
        if !lock::lock(&lock, writer) {
            return "err session_busy".to_string();
        }
        if mode == "create" {
            let header = format!(
                "{{\"kind\":\"header\",\"format\":1,\"session_id\":{},\"workspace_id\":{}}}",
                json_quote(id),
                json_quote(&workspace_id())
            );
            let written = (|| -> std::io::Result<()> {
                let mut f = OpenOptions::new().write(true).create_new(true).open(&journal)?;
                f.write_all(frame_of(&header).as_bytes())?;
                f.sync_all()
            })();
            if written.is_err() {
                return "err session_io_failed".to_string();
            }
        }
        // Reading and the final checks happen inside the lock's lifetime.
        if !writer {
            let read = std::fs::metadata(&journal).map(|m| m.len()).unwrap_or(0);
            self.read_bytes.store(read, std::sync::atomic::Ordering::SeqCst);
        }
        let events = match load_journal(&journal, id, writer) {
            Err(code) => return format!("err {code}"),
            Ok(events) => events,
        };
        // Events are seq 1..N, so the count is the last seq; a fresh
        // journal has none and the next append is seq 1.
        let last_seq = events.len() as u64;
        let last_turn = events.last().map(|e| e.turn).unwrap_or(0);
        let hist = run_dir.join("session").join("hist");
        let _ = std::fs::create_dir_all(&hist);
        // Every event, including seq 1: the resume rebuilds the whole prefix.
        let published = events.iter().try_for_each(|e| {
            std::fs::write(hist.join(e.seq.to_string()), &e.body).map_err(|_| "session_io_failed")
        });
        if published.is_err() {
            return "err session_io_failed".to_string();
        }
        if writer {
            *self.session.lock().expect("session") = Some(Session {
                dir,
                _lock: lock,
                last_seq,
                last_turn,
                appends: 0,
            });
        } else {
            *self.reader.lock().expect("reader") = Some(lock);
        }
        format!("ok {last_seq} {last_turn}")
    }

    /// Generate the complete line, write it, sync it; only then is it a
    /// committed fact for the caller.
    fn append(&self, run_dir: &Path, op: &str, seq_text: &str) -> String {
        let mut guard = self.session.lock().expect("session");
        let s = match guard.as_mut() {
            Some(s) => s,
            None => return "err session_not_open".to_string(),
        };
        let body = std::fs::read(run_dir.join("session").join(format!("{op}.body"))).unwrap_or_default();
        if body.is_empty() || body.len() + 32 > MAX_LINE {
            return "err session_line_too_long".to_string();
        }
        let Ok(seq) = seq_text.parse::<u64>() else {
            return "err session_bad_seq".to_string();
        };
        if seq != s.last_seq + 1 {
            return "err session_bad_seq".to_string();
        }
        let Ok(body) = String::from_utf8(body) else {
            return "err session_bad_request".to_string();
        };
        let frame = frame_of(&body);
        let fail_at = std::env::var("MUSK_TEST_FAIL_SYNC").ok().and_then(|v| v.parse::<u32>().ok());
        let journal = s.dir.join("journal.jsonl");
        let written = OpenOptions::new().append(true).open(&journal).and_then(|mut f| {
            f.write_all(frame.as_bytes())?;
            s.appends += 1;
            if fail_at == Some(s.appends) {
                // Acceptance injection: the bytes are written, the sync is
                // not confirmed.
                return Err(std::io::Error::other("injected"));
            }
            f.sync_all()
        });
        if written.is_err() {
            return "err session_sync_failed".to_string();
        }
        s.last_seq = seq;
        if let Some(t) = turn_of(&body) {
            s.last_turn = t;
        }
        format!("ok {seq}")
    }

    /// The fixture tool: count the call in a file of its own, synced, then
    /// answer. The count is the external evidence that the effect happened.
    fn tool(&self, turn: &str, step: &str, call_id: &str) -> String {
        let dir = match self.session.lock().expect("session").as_ref() {
            Some(s) => s.dir.clone(),
            None => return "err session_not_open".to_string(),
        };
        let path = effect_path(&dir, turn, step, call_id);
        let count = read_count(&path) + 1;
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let written = File::create(&path).and_then(|mut f| {
            f.write_all(count.to_string().as_bytes())?;
            f.sync_all()
        });
        if written.is_err() {
            return "err session_io_failed".to_string();
        }
        "ok {\"text\":\"M1-A\"}".to_string()
    }

    /// Publish the handshake of a stop point, then park until the
    /// acceptance kills the process. There is no answer file; `true` only
    /// marks the request as taken.
    fn stop(&self, point: &str, handshake: &str, turn: &str, step: &str, call_id: &str) -> bool {
        let (dir, last_seq) = match self.session.lock().expect("session").as_ref() {
            Some(s) => (s.dir.clone(), s.last_seq),
            None => return false,
        };
        let count = read_count(&effect_path(&dir, turn, step, call_id));
        let note = format!(
            "{{\"point\":\"{point}\",\"count\":{count},\"last_seq\":{last_seq},\"pid\":{}}}\n",
            std::process::id()
        );
        let target = PathBuf::from(handshake);
        std::thread::spawn(move || {
            publish(&target, note.as_bytes());
            loop {
                std::thread::sleep(std::time::Duration::from_secs(3600));
            }
        });
        true
    }

    /// Sessions whose first frame is a complete valid header. Only the
    /// first frame of each journal is read: the immutable metadata of the
    /// listing stays readable while the rest is corrupt, and the read
    /// accounting of `list` stays at the header line.
    fn list(&self, home: &str) -> String {
        let root = PathBuf::from(home).join("sessions");
        let mut names: Vec<String> = std::fs::read_dir(&root)
            .map(|entries| entries.flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect())
            .unwrap_or_default();
        names.sort();
        let mut out = String::from("[");
        let mut read_total = 0u64;
        for name in names.iter().filter(|n| valid_id(n)) {
            let mut bytes = Vec::new();
            if read_first_line(&root.join(name).join("journal.jsonl"), &mut bytes).is_err() {
                continue;
            }
            read_total += bytes.len() as u64;
            let Some(end) = bytes.iter().position(|b| *b == b'\n') else {
                continue;
            };
            bytes.truncate(end + 1);
            if read_frames(&bytes, name).is_err() {
                continue;
            }
            let Ok((start, stop)) = check_frame(&bytes[..end]) else {
                continue;
            };
            let Ok((header, _, _)) = parse(&bytes[start..stop]) else {
                continue;
            };
            let workspace = member(&header, "workspace_id").and_then(text_of).unwrap_or_default();
            out.push_str(&format!("{{\"session_id\":{},\"workspace_id\":{}}},", json_quote(name), json_quote(&workspace)));
        }
        if out.ends_with(',') {
            out.pop();
        }
        self.read_bytes.store(read_total, std::sync::atomic::Ordering::SeqCst);
        out + "]"
    }
}

/// The first line of a file, bounded by the frame cap. A journal longer
/// than one line still costs one small read for `list`.
fn read_first_line(path: &Path, out: &mut Vec<u8>) -> std::io::Result<()> {
    let mut f = File::open(path)?;
    let mut buf = [0u8; 4096];
    loop {
        let n = f.read(&mut buf)?;
        if n == 0 {
            return Ok(());
        }
        match buf[..n].iter().position(|b| *b == b'\n') {
            Some(at) => {
                out.extend_from_slice(&buf[..at + 1]);
                return Ok(());
            }
            None => {
                out.extend_from_slice(&buf[..n]);
                if out.len() > MAX_LINE {
                    // Over the cap it can never be a valid header.
                    return Ok(());
                }
            }
        }
    }
}

fn turn_of(body: &str) -> Option<u64> {
    let (v, _, _) = parse(body.as_bytes()).ok()?;
    member(&v, "turn").and_then(text_of).and_then(|t| t.parse().ok())
}

/// Read the journal, validate every complete frame and return the header
/// and the events. A writer drops a trailing incomplete frame (synced); a
/// reader leaves the file alone and returns the valid prefix.
fn load_journal(journal: &Path, id: &str, writer: bool) -> Result<Vec<Event>, String> {
    let mut bytes = Vec::new();
    File::open(journal)
        .and_then(|mut f| f.read_to_end(&mut bytes))
        .map_err(|_| "session_io_failed".to_string())?;
    let complete = bytes.iter().rposition(|b| *b == b'\n').map(|at| at + 1).unwrap_or(0);
    if writer && complete != bytes.len() {
        let file = OpenOptions::new().write(true).open(journal)
            .map_err(|_| "session_io_failed".to_string())?;
        file.set_len(complete as u64).map_err(|_| "session_io_failed".to_string())?;
        file.sync_all().map_err(|_| "session_io_failed".to_string())?;
    }
    bytes.truncate(complete);
    read_frames(&bytes, id)
}

/// The valid prefix of the journal. An unterminated tail is not a frame.
fn read_frames(bytes: &[u8], id: &str) -> Result<Vec<Event>, String> {
    let bad = || "session_bad_frame".to_string();
    // The header is a frame of its own and is not an event.
    let mut events: Vec<Event> = Vec::new();
    let mut at = 0;
    let mut first = true;
    while at < bytes.len() {
        let end = match bytes[at..].iter().position(|b| *b == b'\n') {
            Some(i) => at + i,
            None => break,
        };
        let line = &bytes[at..end];
        at = end + 1;
        if line.len() > MAX_LINE {
            return Err(bad());
        }
        let Ok((start, stop)) = check_frame(line) else {
            return Err(bad());
        };
        let body = &line[start..stop];
        let (value, _, _) = parse(body).map_err(|_| bad())?;
        if first {
            first = false;
            check_header(&value, id)?;
            continue;
        }
        let version = member(&value, "v").and_then(text_of).ok_or_else(bad)?;
        if version != "1" {
            return Err("session_bad_version".to_string());
        }
        let seq = member(&value, "seq").and_then(text_of).and_then(|t| t.parse::<u64>().ok())
            .ok_or_else(bad)?;
        // Sequence gaps are their own diagnosis; a repeated or out-of-order
        // number is a gap as well.
        if seq != events.len() as u64 + 1 {
            return Err("session_bad_seq".to_string());
        }
        if member(&value, "event").and_then(text_of).is_none() {
            return Err(bad());
        }
        let turn = member(&value, "turn").and_then(text_of).and_then(|t| t.parse::<u64>().ok())
            .ok_or_else(bad)?;
        events.push(Event { seq, turn, body: body.to_vec() });
    }
    if first {
        return Err(bad());
    }
    Ok(events)
}

fn check_header(value: &Json, id: &str) -> Result<(), String> {
    let kind = member(value, "kind").and_then(text_of).unwrap_or_default();
    if kind != "header" {
        return Err("session_bad_frame".to_string());
    }
    let format = member(value, "format").and_then(text_of).unwrap_or_default();
    if format != "1" {
        return Err("session_bad_version".to_string());
    }
    if member(value, "session_id").and_then(text_of).as_deref() != Some(id) {
        return Err("session_bad_frame".to_string());
    }
    if member(value, "workspace_id").and_then(text_of).as_deref() != Some(&workspace_id()) {
        return Err("session_workspace_mismatch".to_string());
    }
    Ok(())
}

/// The span of the raw `body` value of a frame line and its checksum check.
fn check_frame(line: &[u8]) -> Result<(usize, usize), ()> {
    let mut r = Reader { b: line, at: 0 };
    let (frame, _, _) = r.value()?;
    if r.at != line.len() {
        return Err(());
    }
    let mut body: Option<(usize, usize)> = None;
    let mut crc: Option<String> = None;
    if let Json::Obj(items) = &frame {
        for (key, item) in items {
            if key == "crc32c" {
                crc = match item {
                    Json::Str(c) => Some(c.clone()),
                    _ => None,
                };
            }
        }
    }
    // A second pass gives the span of `body` as written, not as parsed.
    let mut at = 1;
    loop {
        let mut key_reader = Reader { b: line, at };
        key_reader.ws();
        let (key, _, _) = key_reader.value()?;
        let key = match key {
            Json::Str(k) => k,
            _ => return Err(()),
        };
        at = key_reader.at;
        let mut colon = Reader { b: line, at };
        colon.ws();
        if colon.b.get(colon.at) != Some(&b':') {
            return Err(());
        }
        let mut value_reader = Reader { b: line, at: colon.at + 1 };
        let (_, start, stop) = value_reader.value()?;
        at = value_reader.at;
        if key == "body" {
            body = Some((start, stop));
        }
        let mut next = Reader { b: line, at };
        next.ws();
        match next.b.get(next.at) {
            Some(b',') => at = next.at + 1,
            Some(b'}') => break,
            _ => return Err(()),
        }
    }
    let (start, stop) = body.ok_or(())?;
    let crc = crc.filter(|c| c.len() == 8 && c.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)))
        .ok_or(())?;
    if format!("{:08x}", crc32c(&line[start..stop])) != crc {
        return Err(());
    }
    Ok((start, stop))
}
