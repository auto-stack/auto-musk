// Thin Rust OS host I/O service for CLI Slice C2 (`dsh-cli-host`).
// Provides:
//   - Real HTTPS/TLS + HTTP/1.1 streaming fetch (`tokio` + `reqwest`)
//   - Atomic durable filesystem RPC for DSH V4 `.v4.jsonl` session persistence
//   - Sequential byte-exact raw stdout/stderr draining
//   - Console control signal (Ctrl-C / Ctrl-Break / Ctrl-Close) + optional cancel file

use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Deserialize;
use serde_json::{json, Value};
use tokio::sync::watch;

const POLL: Duration = Duration::from_millis(1);
const CHUNK_PIECE: usize = 256;

#[derive(Deserialize)]
struct HttpReq {
    method: Option<String>,
    url: String,
    headers: Option<BTreeMap<String, String>>,
    body: Option<String>,
    redirect: Option<String>,
}

fn ctrl_flag() -> &'static AtomicBool {
    static FLAG: AtomicBool = AtomicBool::new(false);
    &FLAG
}

#[cfg(windows)]
fn set_timer_resolution(on: bool) {
    #[link(name = "winmm")]
    extern "system" {
        fn timeBeginPeriod(ms: u32) -> u32;
        fn timeEndPeriod(ms: u32) -> u32;
    }
    unsafe {
        if on {
            timeBeginPeriod(1);
        } else {
            timeEndPeriod(1);
        }
    }
}

#[cfg(not(windows))]
fn set_timer_resolution(_on: bool) {}

#[cfg(windows)]
fn install_console_handler() {
    extern "system" {
        fn SetConsoleCtrlHandler(handler: Option<extern "system" fn(u32) -> i32>, add: i32) -> i32;
    }
    extern "system" fn on_ctrl(kind: u32) -> i32 {
        if kind == 0 || kind == 1 || kind == 2 {
            ctrl_flag().store(true, Ordering::SeqCst);
            return 1;
        }
        0
    }
    unsafe {
        SetConsoleCtrlHandler(Some(on_ctrl), 1);
    }
}

#[cfg(not(windows))]
fn install_console_handler() {}

pub fn publish(path: &Path, content: &[u8]) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let tmp = path.with_extension("tmp");
    for _ in 0..16 {
        if fs::write(&tmp, content).is_ok() && fs::rename(&tmp, path).is_ok() {
            return;
        }
        let _ = fs::remove_file(&tmp);
        std::thread::sleep(Duration::from_millis(2));
    }
}

fn hex_encode(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(DIGITS[(b >> 4) as usize] as char);
        out.push(DIGITS[(b & 15) as usize] as char);
    }
    out
}

fn is_loopback_url(url: &str) -> bool {
    let after_scheme = match url.split_once("://") {
        Some((_, rest)) => rest,
        None => return false,
    };
    let authority = after_scheme.split('/').next().unwrap_or("");
    let authority = authority.split('?').next().unwrap_or("");
    let authority = authority.split('#').next().unwrap_or("");
    if authority.starts_with("[::1]") {
        return true;
    }
    let host = match authority.rsplit_once(':') {
        Some((h, _)) => h,
        None => authority,
    };
    host.eq_ignore_ascii_case("127.0.0.1") || host.eq_ignore_ascii_case("localhost")
}

async fn handle_http_request(
    http_dir: PathBuf,
    id: String,
    mut cancel_rx: watch::Receiver<bool>,
) {
    let end_path = http_dir.join(format!("{id}.end"));
    let head_path = http_dir.join(format!("{id}.head"));
    let close_path = http_dir.join(format!("{id}.close"));
    let req_json_path = http_dir.join(format!("{id}.json"));

    let raw = match fs::read_to_string(&req_json_path) {
        Ok(s) => s,
        Err(e) => {
            publish(&head_path, json!({ "networkError": format!("read request: {e}") }).to_string().as_bytes());
            publish(&end_path, b"io");
            return;
        }
    };
    let req: HttpReq = match serde_json::from_str(&raw) {
        Ok(r) => r,
        Err(e) => {
            publish(&head_path, json!({ "networkError": format!("bad request json: {e}") }).to_string().as_bytes());
            publish(&end_path, b"io");
            return;
        }
    };

    let mut builder = reqwest::Client::builder();
    if req.redirect.as_deref() == Some("error") {
        builder = builder.redirect(reqwest::redirect::Policy::none());
    }
    if is_loopback_url(&req.url) {
        builder = builder.no_proxy();
    }
    let client = match builder.build() {
        Ok(c) => c,
        Err(e) => {
            publish(&head_path, json!({ "networkError": format!("http client init: {e}") }).to_string().as_bytes());
            publish(&end_path, b"io");
            return;
        }
    };

    let method_str = req.method.unwrap_or_else(|| "GET".to_string());
    let method = match reqwest::Method::from_bytes(method_str.as_bytes()) {
        Ok(m) => m,
        Err(e) => {
            publish(&head_path, json!({ "networkError": format!("invalid method: {e}") }).to_string().as_bytes());
            publish(&end_path, b"io");
            return;
        }
    };

    let mut rb = client.request(method, &req.url);
    if let Some(hdrs) = req.headers {
        for (k, v) in hdrs {
            rb = rb.header(&k, &v);
        }
    }
    if let Some(body) = req.body {
        if !body.is_empty() {
            rb = rb.body(body);
        }
    }

    if *cancel_rx.borrow() || close_path.exists() {
        publish(&head_path, json!({ "networkError": "Request cancelled" }).to_string().as_bytes());
        publish(&end_path, b"cancelled");
        return;
    }

    let mut resp = tokio::select! {
        res = rb.send() => match res {
            Ok(r) => r,
            Err(e) => {
                publish(&head_path, json!({ "networkError": format!("{e}") }).to_string().as_bytes());
                publish(&end_path, b"io");
                return;
            }
        },
        _ = cancel_rx.changed() => {
            publish(&head_path, json!({ "networkError": "Request cancelled" }).to_string().as_bytes());
            publish(&end_path, b"cancelled");
            return;
        }
        _ = wait_for_file(close_path.clone()) => {
            publish(&head_path, json!({ "networkError": "Request closed" }).to_string().as_bytes());
            publish(&end_path, b"closed");
            return;
        }
    };

    let status = resp.status();
    let mut headers_map = serde_json::Map::new();
    for (name, val) in resp.headers().iter() {
        if let Ok(s) = val.to_str() {
            headers_map.insert(name.as_str().to_ascii_lowercase(), Value::String(s.to_string()));
        }
    }

    if !status.is_success() {
        let err_body = tokio::select! {
            res = resp.text() => res.unwrap_or_default(),
            _ = cancel_rx.changed() => {
                publish(&head_path, json!({ "networkError": "Request cancelled" }).to_string().as_bytes());
                publish(&end_path, b"cancelled");
                return;
            }
        };
        let head = json!({
            "ok": false,
            "status": status.as_u16(),
            "headers": Value::Object(headers_map),
            "errBody": err_body,
        });
        publish(&head_path, head.to_string().as_bytes());
        publish(&end_path, b"status");
        return;
    }

    let head = json!({
        "ok": true,
        "status": status.as_u16(),
        "headers": Value::Object(headers_map),
    });
    publish(&head_path, head.to_string().as_bytes());

    let mut chunk_idx: u32 = 0;
    let mut reason = "eof";
    loop {
        if *cancel_rx.borrow() {
            reason = "cancelled";
            break;
        }
        if close_path.exists() {
            reason = "closed";
            break;
        }
        tokio::select! {
            chunk_res = resp.chunk() => {
                match chunk_res {
                    Ok(Some(bytes)) => {
                        for part in bytes.chunks(CHUNK_PIECE) {
                            publish(
                                &http_dir.join(format!("{id}.{chunk_idx}.chunk")),
                                hex_encode(part).as_bytes(),
                            );
                            chunk_idx += 1;
                        }
                    }
                    Ok(None) => {
                        break;
                    }
                    Err(_) => {
                        reason = if *cancel_rx.borrow() { "cancelled" } else { "io" };
                        break;
                    }
                }
            }
            _ = cancel_rx.changed() => {
                reason = "cancelled";
                break;
            }
            _ = wait_for_file(close_path.clone()) => {
                reason = "closed";
                break;
            }
        }
    }
    publish(&end_path, reason.as_bytes());
}

async fn wait_for_file(path: PathBuf) {
    loop {
        if path.exists() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

fn handle_fs_request(fs_dir: &Path, id: &str) {
    let req_path = fs_dir.join(format!("{id}.json"));
    let res_path = fs_dir.join(format!("{id}.res"));
    let raw = match fs::read_to_string(&req_path) {
        Ok(s) => s,
        Err(e) => {
            publish(&res_path, json!({ "ok": false, "error": format!("read fs req: {e}") }).to_string().as_bytes());
            return;
        }
    };
    let req: Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(e) => {
            publish(&res_path, json!({ "ok": false, "error": format!("bad fs req json: {e}") }).to_string().as_bytes());
            return;
        }
    };
    let op = req.get("op").and_then(|v| v.as_str()).unwrap_or("");
    let resp = match op {
        "write_atomic" => {
            let path = PathBuf::from(req.get("path").and_then(|v| v.as_str()).unwrap_or(""));
            let text = req.get("text").and_then(|v| v.as_str()).unwrap_or("");
            match (|| -> std::io::Result<()> {
                if let Some(parent) = path.parent() {
                    fs::create_dir_all(parent)?;
                }
                let tmp = path.with_extension("tmp");
                let mut f = fs::File::create(&tmp)?;
                f.write_all(text.as_bytes())?;
                f.sync_all()?;
                drop(f);
                fs::rename(&tmp, &path)?;
                Ok(())
            })() {
                Ok(()) => json!({ "ok": true }),
                Err(e) => json!({ "ok": false, "error": format!("{e}") }),
            }
        }
        "append_sync" => {
            let path = PathBuf::from(req.get("path").and_then(|v| v.as_str()).unwrap_or(""));
            let text = req.get("text").and_then(|v| v.as_str()).unwrap_or("");
            match (|| -> std::io::Result<()> {
                if let Some(parent) = path.parent() {
                    fs::create_dir_all(parent)?;
                }
                let mut f = OpenOptions::new().create(true).append(true).open(&path)?;
                f.write_all(text.as_bytes())?;
                f.sync_data()?;
                Ok(())
            })() {
                Ok(()) => json!({ "ok": true }),
                Err(e) => json!({ "ok": false, "error": format!("{e}") }),
            }
        }
        "read_text" => {
            let path = PathBuf::from(req.get("path").and_then(|v| v.as_str()).unwrap_or(""));
            if !path.exists() {
                json!({ "ok": true, "exists": false, "text": "" })
            } else {
                match fs::read_to_string(&path) {
                    Ok(text) => json!({ "ok": true, "exists": true, "text": text }),
                    Err(e) => json!({ "ok": false, "error": format!("{e}") }),
                }
            }
        }
        "find_session_file" => {
            let root = PathBuf::from(req.get("root").and_then(|v| v.as_str()).unwrap_or(""));
            let encoded_id = req.get("encodedId").and_then(|v| v.as_str()).unwrap_or("");
            let filename = req.get("filename").and_then(|v| v.as_str()).unwrap_or("session.v4.jsonl");
            let mut found: Option<String> = None;
            if let Ok(entries) = fs::read_dir(&root) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_dir() {
                        let candidate = p.join(encoded_id).join(filename);
                        if candidate.is_file() {
                            found = Some(candidate.to_string_lossy().to_string());
                            break;
                        }
                    }
                }
            }
            match found {
                Some(path) => json!({ "ok": true, "path": path }),
                None => json!({ "ok": true, "path": "" }),
            }
        }
        _ => json!({ "ok": false, "error": format!("unknown fs op: {op}") }),
    };
    publish(&res_path, resp.to_string().as_bytes());
}

fn drain_stdio(io_dir: &Path, prefix: &str, seq: &mut u64, is_err: bool) -> bool {
    let mut did_any = false;
    loop {
        let ready = io_dir.join(format!("{prefix}.{seq}.ready"));
        if !ready.exists() {
            break;
        }
        let data_path = io_dir.join(format!("{prefix}.{seq}.data"));
        if let Ok(bytes) = fs::read(&data_path) {
            if is_err {
                let mut err = std::io::stderr().lock();
                let _ = err.write_all(&bytes);
                let _ = err.flush();
            } else {
                let mut out = std::io::stdout().lock();
                let _ = out.write_all(&bytes);
                let _ = out.flush();
            }
        }
        let _ = fs::remove_file(&ready);
        let _ = fs::remove_file(&data_path);
        *seq += 1;
        did_any = true;
    }
    did_any
}

pub struct IoService {
    pub dir: PathBuf,
    own_dir: bool,
    stop: Arc<AtomicBool>,
    watcher: Option<JoinHandle<()>>,
    runtime: Option<tokio::runtime::Runtime>,
}

impl IoService {
    pub fn prepare_run_dir() -> (PathBuf, bool) {
        let provided = std::env::var_os("DSH_HOST_RUN_DIR").filter(|v| !v.is_empty());
        let own_dir = provided.is_none();
        let dir = provided.map_or_else(
            || {
                let stamp = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_nanos())
                    .unwrap_or(0);
                std::env::temp_dir().join(format!("dsh-cli-c2-{}-{}", std::process::id(), stamp))
            },
            PathBuf::from,
        );
        for sub in ["http", "fs", "io", "ctl"] {
            let _ = fs::create_dir_all(dir.join(sub));
        }
        let _ = fs::remove_file(dir.join("ctl").join("cancelled"));
        unsafe { std::env::set_var("DSH_HOST_RUN_DIR", &dir) };
        (dir, own_dir)
    }

    pub fn start(dir: PathBuf, own_dir: bool, cancel_file: Option<PathBuf>) -> IoService {
        install_console_handler();
        set_timer_resolution(true);

        let runtime = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
            .expect("tokio runtime");
        let rt_handle = runtime.handle().clone();

        let stop = Arc::new(AtomicBool::new(false));
        let (cancel_tx, cancel_rx) = watch::channel(false);

        let watcher = {
            let dir = dir.clone();
            let stop = stop.clone();
            std::thread::spawn(move || {
                let http_dir = dir.join("http");
                let fs_dir = dir.join("fs");
                let io_dir = dir.join("io");
                let ctl_dir = dir.join("ctl");
                let mut served_http: Vec<String> = Vec::new();
                let mut served_fs: Vec<String> = Vec::new();
                let mut next_out: u64 = 0;
                let mut next_err: u64 = 0;
                let mut cancelled = false;

                loop {
                    drain_stdio(&io_dir, "out", &mut next_out, false);
                    drain_stdio(&io_dir, "err", &mut next_err, true);

                    let external_cancel = cancel_file
                        .as_ref()
                        .map(|p| p.exists())
                        .unwrap_or(false);
                    if !cancelled
                        && (ctrl_flag().load(Ordering::SeqCst)
                            || ctl_dir.join("cancel").exists()
                            || external_cancel)
                    {
                        cancelled = true;
                        publish(&ctl_dir.join("cancelled"), b"1");
                        let _ = cancel_tx.send(true);
                    }

                    if let Ok(entries) = fs::read_dir(&http_dir) {
                        for entry in entries.flatten() {
                            let name = entry.file_name().to_string_lossy().to_string();
                            if let Some(id) = name.strip_suffix(".req").map(str::to_string) {
                                if !served_http.iter().any(|s| s == &id) {
                                    served_http.push(id.clone());
                                    let hd = http_dir.clone();
                                    let crx = cancel_rx.clone();
                                    rt_handle.spawn(async move {
                                        handle_http_request(hd, id, crx).await;
                                    });
                                }
                            }
                        }
                    }

                    if let Ok(entries) = fs::read_dir(&fs_dir) {
                        for entry in entries.flatten() {
                            let name = entry.file_name().to_string_lossy().to_string();
                            if let Some(id) = name.strip_suffix(".req").map(str::to_string) {
                                if !served_fs.iter().any(|s| s == &id) {
                                    handle_fs_request(&fs_dir, &id);
                                    served_fs.push(id);
                                }
                            }
                        }
                    }

                    if stop.load(Ordering::SeqCst) {
                        drain_stdio(&io_dir, "out", &mut next_out, false);
                        drain_stdio(&io_dir, "err", &mut next_err, true);
                        let _ = cancel_tx.send(true);
                        return;
                    }
                    std::thread::sleep(POLL);
                }
            })
        };

        IoService {
            dir,
            own_dir,
            stop,
            watcher: Some(watcher),
            runtime: Some(runtime),
        }
    }

    pub fn finish(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(watcher) = self.watcher.take() {
            let _ = watcher.join();
        }
        if let Some(rt) = self.runtime.take() {
            rt.shutdown_timeout(Duration::from_secs(2));
        }
        if self.own_dir {
            let _ = fs::remove_dir_all(&self.dir);
        }
        set_timer_resolution(false);
    }
}
