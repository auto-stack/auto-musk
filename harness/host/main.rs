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

#[path = "../rust/src/a2x_runtime.rs"]
mod a2x_runtime;

#[path = "../rust/src/generated.rs"]
mod generated;

fn main() {
    let code = match generated::fn_main() {
        Ok(v) => v,
        Err(t) => {
            eprintln!("{{\"code\":\"trap\",\"name\":\"{}\"}}", t.name());
            70
        }
    };
    std::process::exit(code);
}