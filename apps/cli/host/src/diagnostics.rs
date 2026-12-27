//! Startup diagnostics reporter mirroring
//! `D:/github/deepseek-harness/apps/cli/src/startup-diagnostics.ts`.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use chrono::Utc;
use serde_json::json;

/// Resolve `$DSH_HOME` matching `@deepseek-ai/dsh-home-paths` (`~/.dsh` fallback).
pub fn resolve_dsh_home() -> PathBuf {
    if let Ok(val) = std::env::var("DSH_HOME") {
        let trimmed = val.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Some(home) = dirs::home_dir() {
        return home.join(".dsh");
    }
    PathBuf::from(".dsh")
}

/// Write a startup failure diagnostic report under `<home>/logs/startup-<ts>-<pid>.log`,
/// returning the formatted terminal message (falls back to inline full report if unwritable).
pub fn format_startup_failure(error_msg: &str, home: &Path, version: &str, profile: &str) -> String {
    let now = Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    let safe_ts = now.replace(':', "-");
    let unique = format!(
        "{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.subsec_nanos())
            .unwrap_or(0)
    );
    let report_json = json!({
        "timestamp": now,
        "dshVersion": version,
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "profile": profile,
        "error": error_msg,
    });
    let report = format!(
        "WARNING: Raw diagnostics may contain configuration or credential values from plugin errors. Review before sharing.\n\n{}\n",
        serde_json::to_string_pretty(&report_json).unwrap_or_else(|_| report_json.to_string())
    );

    let log_dir = home.join("logs");
    let log_path = log_dir.join(format!("startup-{safe_ts}-{unique}.log"));

    let write_res = fs::create_dir_all(&log_dir).and_then(|()| {
        let mut f = OpenOptions::new().create_new(true).write(true).open(&log_path)?;
        f.write_all(report.as_bytes())?;
        Ok(())
    });

    match write_res {
        Ok(()) => format!("{error_msg}\n\nFull diagnostics: {}\n", log_path.display()),
        Err(e) => format!(
            "{error_msg}\n\ndsh: warning: could not write startup diagnostics: {e}\nFull diagnostics:\n{report}"
        ),
    }
}

pub fn report_startup_failure(error_msg: &str, home: &Path, version: &str, profile: &str) {
    let out = format_startup_failure(error_msg, home, version, profile);
    let _ = std::io::stderr().write_all(out.as_bytes());
    let _ = std::io::stderr().flush();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_startup_log_file() {
        let tmp = std::env::temp_dir().join(format!("dsh-diag-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        let msg = format_startup_failure("boom startup", &tmp, "0.2.2-rc.5", "headless");
        assert!(msg.contains("boom startup"));
        assert!(msg.contains("Full diagnostics:"));
        let entries: Vec<_> = fs::read_dir(tmp.join("logs"))
            .unwrap()
            .flatten()
            .collect();
        assert_eq!(entries.len(), 1);
        let content = fs::read_to_string(entries[0].path()).unwrap();
        assert!(content.contains("WARNING: Raw diagnostics"));
        assert!(content.contains("boom startup"));
        assert!(content.contains("headless"));
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn unwritable_home_falls_back_to_inline_report() {
        let tmp = std::env::temp_dir().join(format!("dsh-diag-file-{}", std::process::id()));
        // Create a regular file where the directory would go, forcing create_dir_all to fail.
        fs::write(&tmp, b"not-a-dir").unwrap();
        let msg = format_startup_failure("cannot boot", &tmp, "0.2.2-rc.5", "tui");
        assert!(msg.contains("could not write startup diagnostics"));
        assert!(msg.contains("Full diagnostics:"));
        assert!(msg.contains("cannot boot"));
        let _ = fs::remove_file(&tmp);
    }
}
