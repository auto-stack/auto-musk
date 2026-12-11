// PLAN-108: the minimal Rust host shell for the A2R-generated harness.
//
// The generated platform runtime (a2x_runtime.rs) already bridges argv,
// environment, files and console I/O; this shell only links the generated
// modules and maps the Auto entry's integer result to the process exit code.
// A trap is a host-level failure: emit one diagnostic JSON line and exit 70.
//
// Build: rustc --edition 2021 host/main.rs -o build/musk-next.exe
// (see harness/prepare.py, which generates rust/src first and binds the
//  source/generated/binary hashes in build/provenance.json)
//
// PLAN-109: `run` also starts the host I/O service (sockets, the shared
// cancel token) for the lifetime of the Auto entry; see io_service.rs.

#[path = "../rust/src/a2x_runtime.rs"]
mod a2x_runtime;

#[path = "../rust/src/generated.rs"]
mod generated;

#[path = "io_service.rs"]
mod io_service;
#[path = "session_service.rs"]
mod session_service;

/// Work budget of the generated runtime, in work units (4 per call). The
/// runtime default (16 Mi units, about four million calls) is sized for
/// untrusted callbacks; a legitimate answer of the harness's own 256 KiB
/// text limit needs more. The harness bounds its work through its explicit
/// output limits, so the shell raises the default unless the caller set one.
const RUNTIME_WORK_BUDGET: &str = "1073741824";

/// Stack of the thread that runs the Auto entry, in bytes. The generated
/// code and the standard-library helpers it calls recurse per element for
/// some text operations and carry large frames; the default 1 MiB main
/// stack overflows on a string of about a thousand escaped characters.
const AUTO_STACK: usize = 64 * 1024 * 1024;

/// A panic inside the Auto entry (not an Auto trap, which is a value).
const EXIT_PANIC: i32 = 71;

fn run_auto_entry() -> i32 {
    match generated::fn_main() {
        Ok(v) => v,
        Err(t) => {
            eprintln!("{{\"code\":\"trap\",\"name\":\"{}\"}}", t.name());
            70
        }
    }
}

fn main() {
    if std::env::var_os("A2X_RT_BUDGET").is_none() {
        // SAFETY: set before any other thread reads the environment.
        unsafe { std::env::set_var("A2X_RT_BUDGET", RUNTIME_WORK_BUDGET) };
    }
    let wants_io = std::env::args().any(|a| a == "run" || a == "inspect" || a == "list");
    let mut service = if wants_io { Some(io_service::IoService::start()) } else { None };
    let entry = std::thread::Builder::new()
        .stack_size(AUTO_STACK)
        .spawn(run_auto_entry);
    let code = match entry {
        Ok(handle) => match handle.join() {
            Ok(code) => code,
            Err(_) => {
                eprintln!("{{\"code\":\"panic\",\"name\":\"auto-entry\"}}");
                EXIT_PANIC
            }
        },
        Err(_) => {
            eprintln!("{{\"code\":\"panic\",\"name\":\"entry-thread\"}}");
            EXIT_PANIC
        }
    };
    if let Some(service) = service.as_mut() {
        service.finish();
    }
    std::process::exit(code);
}
