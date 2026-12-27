//! Bounded, escalating process shutdown controller mirroring
//! `D:/github/deepseek-harness/apps/cli/src/process-shutdown.ts`.

use std::sync::{Arc, Mutex};
use std::time::Duration;

pub const PROCESS_SHUTDOWN_TIMEOUT_MS: u64 = 5_000;

struct State {
    started: bool,
    completed: bool,
    force_exited: bool,
}

#[derive(Clone)]
pub struct ProcessShutdown {
    state: Arc<Mutex<State>>,
    timeout: Duration,
}

impl ProcessShutdown {
    pub fn new(timeout_ms: u64) -> Self {
        Self {
            state: Arc::new(Mutex::new(State {
                started: false,
                completed: false,
                force_exited: false,
            })),
            timeout: Duration::from_millis(timeout_ms),
        }
    }

    pub fn default_grace() -> Self {
        Self::new(PROCESS_SHUTDOWN_TIMEOUT_MS)
    }

    /// Start or join graceful disposal; invokes `complete(code)` once if not force-exited.
    pub fn shutdown<D, F, C>(&self, code: i32, dispose: D, force_exit: F, complete: C)
    where
        D: FnOnce() -> Result<(), String> + Send + 'static,
        F: FnOnce(i32) + Send + 'static,
        C: FnOnce(i32) + Send + 'static,
    {
        self.start(code, false, dispose, force_exit, complete);
    }

    /// Start graceful disposal followed by forced exit, or force-exit immediately
    /// if shutdown is already in progress.
    pub fn interrupt<D, F, C>(&self, code: i32, dispose: D, force_exit: F, complete: C)
    where
        D: FnOnce() -> Result<(), String> + Send + 'static,
        F: FnOnce(i32) + Send + 'static,
        C: FnOnce(i32) + Send + 'static,
    {
        let already = self.state.lock().expect("shutdown lock").started;
        if already {
            let should_force = {
                let mut st = self.state.lock().expect("shutdown lock");
                if st.force_exited {
                    false
                } else {
                    st.force_exited = true;
                    true
                }
            };
            if should_force {
                force_exit(code);
            }
            return;
        }
        self.start(code, true, dispose, force_exit, complete);
    }

    fn start<D, F, C>(&self, code: i32, force_after: bool, dispose: D, force_exit: F, complete: C)
    where
        D: FnOnce() -> Result<(), String> + Send + 'static,
        F: FnOnce(i32) + Send + 'static,
        C: FnOnce(i32) + Send + 'static,
    {
        {
            let mut st = self.state.lock().expect("shutdown lock");
            if st.started {
                return;
            }
            st.started = true;
        }

        let (done_tx, done_rx) = std::sync::mpsc::channel();
        let st_bg = self.state.clone();
        std::thread::spawn(move || {
            let res = dispose();
            let _ = done_tx.send(res);
        });

        match done_rx.recv_timeout(self.timeout) {
            Ok(Ok(())) => {
                let mut st = st_bg.lock().expect("shutdown lock");
                if force_after {
                    if !st.force_exited {
                        st.force_exited = true;
                        drop(st);
                        force_exit(code);
                    }
                } else if !st.completed && !st.force_exited {
                    st.completed = true;
                    drop(st);
                    complete(code);
                }
            }
            Ok(Err(_)) | Err(_) => {
                let mut st = st_bg.lock().expect("shutdown lock");
                if !st.force_exited {
                    st.force_exited = true;
                    drop(st);
                    force_exit(code);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicI32, Ordering};

    #[test]
    fn normal_shutdown_completes_once() {
        let ctl = ProcessShutdown::new(500);
        let completed = Arc::new(AtomicI32::new(-1));
        let forced = Arc::new(AtomicI32::new(-1));
        let c1 = completed.clone();
        let f1 = forced.clone();
        ctl.shutdown(
            0,
            || Ok(()),
            move |code| f1.store(code, Ordering::SeqCst),
            move |code| c1.store(code, Ordering::SeqCst),
        );
        assert_eq!(completed.load(Ordering::SeqCst), 0);
        assert_eq!(forced.load(Ordering::SeqCst), -1);

        // Second call is coalesced (no-op).
        let c2 = completed.clone();
        ctl.shutdown(
            9,
            || Ok(()),
            |_| panic!("must not force"),
            move |code| c2.store(code, Ordering::SeqCst),
        );
        assert_eq!(completed.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn timeout_forces_exit() {
        let ctl = ProcessShutdown::new(40);
        let forced = Arc::new(AtomicI32::new(-1));
        let f1 = forced.clone();
        ctl.shutdown(
            130,
            || {
                std::thread::sleep(Duration::from_millis(300));
                Ok(())
            },
            move |code| f1.store(code, Ordering::SeqCst),
            |_| panic!("must not complete normally"),
        );
        assert_eq!(forced.load(Ordering::SeqCst), 130);
    }

    #[test]
    fn repeated_interrupt_escalates_immediately() {
        let ctl = ProcessShutdown::new(5_000);
        let ctl2 = ctl.clone();
        let forced = Arc::new(AtomicI32::new(-1));
        let f_first = forced.clone();
        let f_second = forced.clone();
        let t = std::thread::spawn(move || {
            ctl2.interrupt(
                2,
                || {
                    std::thread::sleep(Duration::from_millis(200));
                    Ok(())
                },
                move |code| f_first.store(code, Ordering::SeqCst),
                |_| {},
            );
        });
        std::thread::sleep(Duration::from_millis(20));
        ctl.interrupt(
            130,
            || Ok(()),
            move |code| f_second.store(code, Ordering::SeqCst),
            |_| {},
        );
        assert_eq!(forced.load(Ordering::SeqCst), 130);
        let _ = t.join();
    }
}
