// PLAN-109: the host I/O service of `musk-next` (handwritten Rust).
//
// The Auto source owns the run loop, the model protocol, the event envelope
// and every committed fact. The PLAN-108 build chain (auto rust -> rustc, no
// Cargo, no external crate) gives Auto source files, environment, clock and
// console only: `std.net` / `std.http` are not assembled for that lane. This
// module is the platform seam the design allows Rust to carry: sockets and
// the console control signal. Auto code reaches it through request/response
// files in one run directory, so every exchanged byte is observable:
//
//   <run>/http/<n>.body      request body (UTF-8 JSON), written first
//   <run>/http/<n>.req       marker: first line is the URL; the body file
//                            belongs to the same request id
//   <run>/http/<n>.<k>.chunk hex text of the bytes of one socket read
//   <run>/http/<n>.error     `status:<code>` for a non-2xx response
//   <run>/http/<n>.end       why the stream stopped: eof | cancelled | io |
//                            refused | bad_request
//   <run>/http/<n>.close     Auto releases the connection early
//   <run>/ctl/cancel         the cancel control entry (fixture/test writes it)
//   <run>/ctl/cancelled      the shared cancel token, once observed
//
// One cancel token serves both entries: the control file and the console
// control signal (Ctrl-C / Ctrl-Break / close) observed by the host. The
// service publishes it as `ctl/cancelled` and releases every open stream;
// the Auto driver polls the same marker at each of its boundaries.
//
// Files that Auto reads are published by rename, so a reader never sees a
// partial chunk. Requests are loopback HTTP/1.1 only; this slice talks to
// local fixtures and holds no credentials.

use std::io::{Read, Write};
use std::net::{Shutdown, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const POLL: Duration = Duration::from_millis(1);
const READ_CHUNK: usize = 16 * 1024;
const CHUNK_PIECE: usize = 128;

#[derive(Clone)]
pub struct Cancel {
    pub flag: Arc<AtomicBool>,
}

impl Cancel {
    fn is_set(&self) -> bool {
        self.flag.load(Ordering::SeqCst)
    }
}

#[derive(Default)]
struct Streams {
    open: Mutex<Vec<TcpStream>>,
}

impl Streams {
    fn register(&self, stream: &TcpStream) {
        self.open.lock().expect("stream registry").push(stream.try_clone().expect("clone stream"));
    }

    fn release_all(&self) {
        for stream in self.open.lock().expect("stream registry").iter() {
            let _ = stream.shutdown(Shutdown::Both);
        }
    }
}

/// Publish a file atomically: write beside the target, then rename. The
/// only reader is this process (the Auto driver polls the final name), so
/// the write is not flushed to disk: a rename is the visibility barrier.
pub fn publish(path: &Path, content: &[u8]) {
    // A reader or a scanner may hold the temporary file for a moment; a
    // dropped chunk would reach the protocol layer as lost bytes.
    for _ in 0..16 {
        let tmp = path.with_extension("tmp");
        if tmp.write_all_and_sync(content).is_ok() && std::fs::rename(&tmp, path).is_ok() {
            return;
        }
        let _ = std::fs::remove_file(&tmp);
        std::thread::sleep(Duration::from_millis(2));
    }
}

trait PublishWrite {
    fn write_all_and_sync(&self, content: &[u8]) -> std::io::Result<()>;
}

impl PublishWrite for PathBuf {
    fn write_all_and_sync(&self, content: &[u8]) -> std::io::Result<()> {
        let mut file = std::fs::File::create(self)?;
        file.write_all(content)
    }
}

fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(DIGITS[(b >> 4) as usize] as char);
        out.push(DIGITS[(b & 15) as usize] as char);
    }
    out
}

/// `http://127.0.0.1:PORT/path` -> (host, port, path). Loopback only.
fn split_url(url: &str) -> Result<(String, u16, String), String> {
    let rest = url.strip_prefix("http://").ok_or("bad_request")?;
    let (authority, path) = match rest.find('/') {
        Some(i) => (&rest[..i], rest[i..].to_string()),
        None => (rest, "/".to_string()),
    };
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h.to_string(), p.parse::<u16>().map_err(|_| "bad_request")?),
        None => (authority.to_string(), 80),
    };
    if !(host == "127.0.0.1" || host == "localhost" || host == "[::1]") {
        return Err("bad_request".to_string());
    }
    Ok((host, port, path))
}

struct ResponseHead {
    status: u16,
    chunked: bool,
    body_at: usize,
}

fn read_head(stream: &mut TcpStream, cancel: &Cancel) -> Result<(Vec<u8>, ResponseHead), String> {
    let mut raw = Vec::new();
    let mut buf = [0u8; 4096];
    loop {
        if cancel.is_set() {
            return Err("cancelled".to_string());
        }
        // A read timeout is not an error: the peer may be slow to answer.
        let n = match stream.read(&mut buf) {
            Ok(n) => n,
            Err(ref e) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => continue,
            Err(_) => return Err("io".to_string()),
        };
        if n == 0 {
            return Err("io".to_string());
        }
        raw.extend_from_slice(&buf[..n]);
        if let Some(at) = find_head_end(&raw) {
            let head_text = String::from_utf8_lossy(&raw[..at]).to_string();
            let mut lines = head_text.split("\r\n");
            let status_line = lines.next().unwrap_or_default();
            let status = status_line
                .split_whitespace()
                .nth(1)
                .and_then(|s| s.parse::<u16>().ok())
                .ok_or("bad_request")?;
            let chunked = lines.any(|line| {
                let lower = line.to_ascii_lowercase();
                lower.starts_with("transfer-encoding:") && lower.contains("chunked")
            });
            return Ok((raw, ResponseHead { status, chunked, body_at: at }));
        }
        if raw.len() > 64 * 1024 {
            return Err("bad_request".to_string());
        }
    }
}

fn find_head_end(raw: &[u8]) -> Option<usize> {
    raw.windows(4).position(|w| w == b"\r\n\r\n").map(|i| i + 4)
}

fn read_request(http_dir: &Path, id: &str) -> Result<(String, Vec<u8>), String> {
    let marker = std::fs::read_to_string(http_dir.join(format!("{id}.req"))).map_err(|_| "bad_request")?;
    let url = marker.lines().next().unwrap_or("").trim().to_string();
    let body = std::fs::read(http_dir.join(format!("{id}.body"))).map_err(|_| "bad_request")?;
    Ok((url, body))
}

/// Decode a chunked body in place; returns (decoded, complete).
fn serve_stream(http_dir: PathBuf, id: String, cancel: Cancel, streams: Arc<Streams>) {
    let end = |reason: &str| {
        publish(&http_dir.join(format!("{id}.end")), reason.as_bytes());
    };
    let (url, body) = match read_request(&http_dir, id.as_str()) {
        Ok(v) => v,
        Err(code) => return end(&code),
    };
    let (host, port, path) = match split_url(&url) {
        Ok(v) => v,
        Err(code) => return end(&code),
    };
    let addr = match host.parse::<std::net::IpAddr>() {
        Ok(ip) => std::net::SocketAddr::new(ip, port),
        Err(_) => match std::net::ToSocketAddrs::to_socket_addrs(&(host.as_str(), port)) {
            Ok(mut addrs) => match addrs.next() {
                Some(a) => a,
                None => return end("refused"),
            },
            Err(_) => return end("refused"),
        },
    };
    let mut stream = match TcpStream::connect_timeout(&addr, Duration::from_secs(3)) {
        Ok(s) => s,
        Err(_) => return end("refused"),
    };
    let _ = stream.set_nodelay(true);
    let _ = stream.set_read_timeout(Some(Duration::from_millis(25)));
    let request = format!(
        "POST {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUser-Agent: musk-next/0.1\r\nAccept: text/event-stream\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    if stream.write_all(request.as_bytes()).is_err() || stream.write_all(&body).is_err() {
        return end("io");
    }
    streams.register(&stream);

    let (mut raw, head) = match read_head(&mut stream, &cancel) {
        Ok(v) => v,
        Err(code) => {
            let _ = stream.shutdown(Shutdown::Both);
            return end(&code);
        }
    };
    if !(200..300).contains(&head.status) {
        publish(
            &http_dir.join(format!("{id}.error")),
            format!("status:{}", head.status).as_bytes(),
        );
        let _ = stream.shutdown(Shutdown::Both);
        return end("status");
    }
    // Body bytes outlive one socket read: a chunked block or its size line
    // can be split across reads.
    let mut pending = raw.split_off(head.body_at);
    let mut decoder = ChunkDecoder::new(head.chunked);
    let mut chunk_index = 0u32;
    let mut buf = [0u8; READ_CHUNK];
    let mut reason = String::from("eof");
    loop {
        if !pending.is_empty() {
            pending = match decoder.push(pending) {
                Ok(decoded) => {
                    // Small pieces keep the hex text short: the Auto reader
                    // indexes text by character, a sequential scan there.
                    for part in decoded.chunks(CHUNK_PIECE) {
                        publish(
                            &http_dir.join(format!("{id}.{chunk_index}.chunk")),
                            hex(part).as_bytes(),
                        );
                        chunk_index += 1;
                    }
                    Vec::new()
                }
                Err(()) => {
                    reason = String::from("io");
                    Vec::new()
                }
            };
            if reason == "io" {
                break;
            }
        }
        if decoder.finished {
            break;
        }
        if cancel.is_set() {
            reason = String::from("cancelled");
            break;
        }
        if http_dir.join(format!("{id}.close")).exists() {
            break;
        }
        match stream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                if decoder.chunked {
                    pending.extend_from_slice(&buf[..n]);
                } else {
                    pending = buf[..n].to_vec();
                }
            }
            Err(ref e) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(_) => {
                if cancel.is_set() {
                    reason = String::from("cancelled");
                } else {
                    reason = String::from("io");
                }
                break;
            }
        }
    }
    if !decoder.finished {
        // A truncated stream still hands the protocol layer every byte read.
        let rest = decoder.leftover().to_vec();
        for part in rest.chunks(CHUNK_PIECE) {
            publish(
                &http_dir.join(format!("{id}.{chunk_index}.chunk")),
                hex(part).as_bytes(),
            );
            chunk_index += 1;
        }
    }
    let _ = stream.shutdown(Shutdown::Both);
    end(&reason);
}

/// Identity for a plain body; chunked transfer-coding is decoded per RFC 9112.
/// The decoder keeps bytes that do not yet form complete blocks, so a block
/// or its size line may be split across socket reads.
struct ChunkDecoder {
    chunked: bool,
    finished: bool,
    held: Vec<u8>,
    size: Option<usize>,
    after_data: bool,
}

/// Largest block the decoder holds while waiting for its tail.
const MAX_HELD: usize = 4 * 1024 * 1024;
/// Largest tolerated size line (with extensions).
const MAX_SIZE_LINE: usize = 4096;

impl ChunkDecoder {
    fn new(chunked: bool) -> Self {
        Self { chunked, finished: false, held: Vec::new(), size: None, after_data: false }
    }

    /// Consumes `piece` together with earlier held bytes and returns the
    /// decoded body bytes. `Err` means a malformed or oversized block.
    fn push(&mut self, mut piece: Vec<u8>) -> Result<Vec<u8>, ()> {
        if !self.chunked {
            return Ok(piece);
        }
        self.held.append(&mut piece);
        let mut out = Vec::new();
        loop {
            if self.after_data {
                if self.held.len() < 2 {
                    break;
                }
                if self.held[..2] != *b"\r\n" {
                    return Err(());
                }
                self.held.drain(..2);
                self.after_data = false;
            }
            let size = match self.size {
                Some(size) => size,
                None => {
                    let line_end = match self.held.windows(2).position(|w| w == b"\r\n") {
                        Some(i) => i,
                        None => {
                            if self.held.len() > MAX_SIZE_LINE {
                                return Err(());
                            }
                            break;
                        }
                    };
                    let line = String::from_utf8_lossy(&self.held[..line_end]).to_string();
                    let digits = line.split(';').next().unwrap_or("").trim().to_string();
                    let size = match usize::from_str_radix(&digits, 16) {
                        Ok(v) => v,
                        Err(_) => return Err(()),
                    };
                    self.held.drain(..line_end + 2);
                    if size == 0 {
                        self.finished = true;
                        self.held.clear();
                        break;
                    }
                    if size > MAX_HELD {
                        return Err(());
                    }
                    self.size = Some(size);
                    size
                }
            };
            if self.held.is_empty() {
                break;
            }
            let take = size.min(self.held.len());
            out.extend_from_slice(&self.held[..take]);
            self.held.drain(..take);
            // What is left of this block may arrive in a later read.
            self.size = Some(size - take);
            if take == size {
                self.size = None;
                self.after_data = true;
            }
        }
        Ok(out)
    }

    /// Body bytes of a block whose tail never arrived.
    fn leftover(&self) -> &[u8] {
        if self.size.is_some() {
            &self.held
        } else {
            &[]
        }
    }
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
    // The Auto driver polls published files with 1 ms sleeps; the default
    // Windows timer would turn each into a ~15 ms wait.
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
        // CTRL_C_EVENT, CTRL_BREAK_EVENT, CTRL_CLOSE_EVENT share the token
        // with the fixture control entry; the handler keeps the process
        // alive so the driver can publish its cancelled terminal event.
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

pub struct IoService {
    dir: PathBuf,
    own_dir: bool,
    stop: Arc<AtomicBool>,
    cancelled: Arc<AtomicBool>,
    workers: Arc<Mutex<Vec<JoinHandle<()>>>>,
    watcher: Option<JoinHandle<()>>,
    /// The APE tool sidecar with its kill-on-close job (Windows), spawned
    /// lazily on the first request file in `<run>/ape/` and killed here.
    /// `None` when the profile never talked to it or `MUSK_APE_TOOLS_EXE`
    /// was not set.
    sidecar: Arc<Mutex<Option<(std::process::Child, Option<sidecar_job::SidecarJob>)>>>,
}

impl IoService {
    /// Create the run directory, publish it to the Auto entry through the
    /// environment and start the watcher. A caller that already exported
    /// `MUSK_NEXT_RUN_DIR` (the acceptance fixture, which owns the cancel
    /// control entry) keeps its directory; a private one is removed on finish.
    pub fn start() -> IoService {
        let provided = std::env::var_os("MUSK_NEXT_RUN_DIR").filter(|v| !v.is_empty());
        let own_dir = provided.is_none();
        let dir = provided.map_or_else(
            || {
                let stamp = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_nanos())
                    .unwrap_or(0);
                std::env::temp_dir().join(format!("musk-next-run-{}-{}", std::process::id(), stamp))
            },
            PathBuf::from,
        );
        let _ = std::fs::create_dir_all(dir.join("http"));
        let _ = std::fs::create_dir_all(dir.join("ctl"));
        let _ = std::fs::create_dir_all(dir.join("session"));
        let _ = std::fs::create_dir_all(dir.join("ape"));
        // The request area belongs to one process: a directory handed over
        // by a caller may still hold the requests of an earlier run, and
        // those must never be sent again.
        if let Ok(entries) = std::fs::read_dir(dir.join("http")) {
            for entry in entries.flatten() {
                let _ = std::fs::remove_file(entry.path());
            }
        }
        for area in ["session", "ape"] {
            if let Ok(entries) = std::fs::read_dir(dir.join(area)) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_dir() {
                        let _ = std::fs::remove_dir_all(&path);
                    } else {
                        let _ = std::fs::remove_file(path);
                    }
                }
            }
        }
        let _ = std::fs::remove_file(dir.join("ctl").join("cancelled"));
        // SAFETY: set before any other thread reads the environment.
        unsafe { std::env::set_var("MUSK_NEXT_RUN_DIR", &dir) };
        install_console_handler();
        set_timer_resolution(true);

        let stop = Arc::new(AtomicBool::new(false));
        let cancelled = Arc::new(AtomicBool::new(false));
        let streams = Arc::new(Streams::default());
        let cancel = Cancel { flag: cancelled.clone() };
        let sidecar: Arc<Mutex<Option<(std::process::Child, Option<sidecar_job::SidecarJob>)>>> =
            Arc::default();

        let workers: Arc<Mutex<Vec<JoinHandle<()>>>> = Arc::default();
        let watcher = {
            let dir = dir.clone();
            let stop = stop.clone();
            let streams = streams.clone();
            let cancel = cancel.clone();
            let workers = workers.clone();
            let sidecar = sidecar.clone();
            std::thread::spawn(move || watcher_loop(dir, stop, cancel, streams, workers, sidecar))
        };
        IoService { dir, own_dir, stop, cancelled, workers, watcher: Some(watcher), sidecar }
    }

    /// Stop the watcher, release every stream, kill the sidecar and join
    /// the workers.
    pub fn finish(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        self.cancelled.store(true, Ordering::SeqCst);
        if let Some(watcher) = self.watcher.take() {
            let _ = watcher.join();
        }
        let joined: Vec<JoinHandle<()>> = self.workers.lock().expect("worker registry").drain(..).collect();
        for handle in joined {
            let _ = handle.join();
        }
        if let Some((child, _job)) = self.sidecar.lock().expect("sidecar registry").as_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
        if self.own_dir {
            let _ = std::fs::remove_dir_all(&self.dir);
        }
        set_timer_resolution(false);
    }
}

/// Spawns the APE tool sidecar the first time a request file appears in
/// `<run>/ape/` — that is, exactly when a profile selected a `tools.ape`
/// service. The path comes from `MUSK_APE_TOOLS_EXE` (the caller binds the
/// prepared binary); without it the Auto driver's calls time out and the
/// turn fails with `ape_unavailable`. The child inherits this process's
/// environment, so the `MUSK_TEST_APE_*` hooks reach it unchanged. On
/// Windows the child joins a kill-on-close Job Object: a killed or exited
/// harness never leaves the sidecar behind (the sidecar also exits by
/// itself after a long idle period as a second janitor).
#[cfg(windows)]
mod sidecar_job {
    pub struct SidecarJob {
        handle: *mut core::ffi::c_void,
    }

    const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x2000;
    const JOBOBJECT_EXTENDED_LIMIT_INFORMATION: u32 = 9;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateJobObjectW(attrs: *mut core::ffi::c_void, name: *const u16) -> *mut core::ffi::c_void;
        fn SetInformationJobObject(job: *mut core::ffi::c_void, class: u32, info: *mut u8, len: u32) -> i32;
        fn AssignProcessToJobObject(job: *mut core::ffi::c_void, proc: *mut core::ffi::c_void) -> i32;
        fn CloseHandle(handle: *mut core::ffi::c_void) -> i32;
    }

    impl SidecarJob {
        /// A job that terminates every process in it when the last handle
        /// (this process's) closes — normal exit and kill alike.
        pub fn new() -> Option<SidecarJob> {
            unsafe {
                let handle = CreateJobObjectW(std::ptr::null_mut(), std::ptr::null());
                if handle.is_null() {
                    return None;
                }
                // JOBOBJECT_EXTENDED_LIMIT_INFORMATION, zeroed except the
                // LimitFlags (offset 16: two LARGE_INTEGERs first).
                let mut info = [0u8; 144];
                info[16..20].copy_from_slice(&JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE.to_ne_bytes());
                let ok = SetInformationJobObject(
                    handle,
                    JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
                    info.as_mut_ptr(),
                    info.len() as u32,
                );
                if ok == 0 {
                    CloseHandle(handle);
                    return None;
                }
                Some(SidecarJob { handle })
            }
        }

        pub fn assign(&self, child: &std::process::Child) -> bool {
            use std::os::windows::io::AsRawHandle;
            unsafe {
                AssignProcessToJobObject(self.handle, child.as_raw_handle() as *mut core::ffi::c_void) != 0
            }
        }
    }

    impl Drop for SidecarJob {
        fn drop(&mut self) {
            unsafe {
                CloseHandle(self.handle);
            }
        }
    }

    // The job handle is only used through kernel32 calls; the ownership
    // stays inside the mutex, so moving the wrapper between threads is safe.
    unsafe impl Send for SidecarJob {}
}

fn ensure_sidecar(
    dir: &Path,
    sidecar: &Arc<Mutex<Option<(std::process::Child, Option<sidecar_job::SidecarJob>)>>>,
) {
    let mut guard = sidecar.lock().expect("sidecar registry");
    if guard.is_some() {
        return;
    }
    let Some(exe) = std::env::var_os("MUSK_APE_TOOLS_EXE").filter(|v| !v.is_empty()) else {
        return;
    };
    let child = std::process::Command::new(exe)
        .arg("--run-dir")
        .arg(dir)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .ok();
    let Some(child) = child else {
        return;
    };
    #[cfg(windows)]
    let job = sidecar_job::SidecarJob::new().filter(|job| job.assign(&child));
    #[cfg(not(windows))]
    let job: Option<()> = None;
    *guard = Some((child, job));
}

fn watcher_loop(
    dir: PathBuf,
    stop: Arc<AtomicBool>,
    cancel: Cancel,
    streams: Arc<Streams>,
    workers: Arc<Mutex<Vec<JoinHandle<()>>>>,
    sidecar: Arc<Mutex<Option<(std::process::Child, Option<sidecar_job::SidecarJob>)>>>,
) {
    let http_dir = dir.join("http");
    let ctl_dir = dir.join("ctl");
    let session_dir = dir.join("session");
    let ape_dir = dir.join("ape");
    let _ = std::fs::create_dir_all(&session_dir);
    let sessions = crate::session_service::SessionService::new();
    let mut served: Vec<String> = Vec::new();
    loop {
        if !cancel.is_set() && (ctl_dir.join("cancel").exists() || ctrl_flag().load(Ordering::SeqCst)) {
            cancel.flag.store(true, Ordering::SeqCst);
            publish(&ctl_dir.join("cancelled"), b"1");
            streams.release_all();
        }
        if let Ok(entries) = std::fs::read_dir(&http_dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if let Some(id) = name.strip_suffix(".req").map(str::to_string) {
                    if !served.iter().any(|s| s == &id) {
                        served.push(id.clone());
                        let handle = std::thread::spawn({
                            let http_dir = http_dir.clone();
                            let cancel = cancel.clone();
                            let streams = streams.clone();
                            move || serve_stream(http_dir, id.to_string(), cancel, streams)
                        });
                        workers.lock().expect("worker registry").push(handle);
                    }
                }
            }
        }
        // Session operations are served in line: each one is short, and the
        // Auto driver waits for its answer file.
        if let Ok(entries) = std::fs::read_dir(&session_dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if let Some(op) = name.strip_suffix(".req").map(str::to_string) {
                    if !served.iter().any(|s| s == &op) {
                        if sessions.serve(&dir, &op) {
                            served.push(op);
                        }
                    }
                }
            }
        }
        // APE operations belong to the sidecar process; the host shell only
        // starts it once the first request file shows up.
        let ape_requests = std::fs::read_dir(&ape_dir)
            .map(|entries| {
                entries
                    .flatten()
                    .any(|e| e.file_name().to_string_lossy().ends_with(".req"))
            })
            .unwrap_or(false);
        if ape_requests {
            ensure_sidecar(&dir, &sidecar);
        }
        if stop.load(Ordering::SeqCst) {
            streams.release_all();
            return;
        }
        std::thread::sleep(POLL);
    }
}

