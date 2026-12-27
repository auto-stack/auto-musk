//! Boot-free config and schema dump helpers mirroring
//! `apps/cli/src/dump-config.ts` and `apps/cli/src/dump-config-schema.ts`.

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{json, Value};

const PROFILE_ROOT_FILENAME: &str = "cordis.yml";
const PROFILE_PATCH_FILENAME: &str = "cordis.patch.yml";

const SHIPPED_TEMPLATES: &[&str] = &["headless", "tui", "web", "sdk", "sdk-minimal", "acp"];

fn validate_template(from_default_profile: Option<&str>) -> Result<(), String> {
    if let Some(tpl) = from_default_profile {
        if !SHIPPED_TEMPLATES.contains(&tpl) {
            let expected = SHIPPED_TEMPLATES
                .iter()
                .map(|s| format!("\"{s}\""))
                .collect::<Vec<_>>()
                .join(", ");
            return Err(format!(
                "dsh: unknown default profile \"{tpl}\"; expected one of {expected}"
            ));
        }
    }
    Ok(())
}

fn bundle_label_for(profile: &str, from_default_profile: Option<&str>) -> String {
    let effective = from_default_profile.unwrap_or(profile);
    match effective {
        "headless" => "@deepseek-ai/dsh-headless".to_string(),
        "tui" => "@deepseek-ai/dsh-tui".to_string(),
        "web" => "@deepseek-ai/dsh-web-app".to_string(),
        "sdk" => "@deepseek-ai/dsh-sdk-app".to_string(),
        "sdk-minimal" => "@deepseek-ai/dsh-sdk-minimal".to_string(),
        "acp" => "@deepseek-ai/dsh-acp-app".to_string(),
        other => format!("profile:{other}"),
    }
}

pub struct DumpLayer {
    pub label: String,
    pub content: String,
}

pub fn collect_layers(
    home: &Path,
    profile: &str,
    default_only: bool,
    patches: &[String],
    from_default_profile: Option<&str>,
) -> Result<(PathBuf, Vec<DumpLayer>), String> {
    validate_template(from_default_profile)?;
    let profile_dir = home.join("profiles").join(profile);
    let root_path = profile_dir.join(PROFILE_ROOT_FILENAME);

    let mut layers = vec![DumpLayer {
        label: bundle_label_for(profile, from_default_profile),
        content: format!(
            "# default bundle layer for profile \"{profile}\"\n- name: {bundle}\n  engine: auto-native\n",
            bundle = bundle_label_for(profile, from_default_profile),
        ),
    }];

    if !default_only {
        let profile_patch = profile_dir.join(PROFILE_PATCH_FILENAME);
        if profile_patch.is_file() {
            let content = fs::read_to_string(&profile_patch)
                .map_err(|e| format!("dsh: failed to read {}: {e}", profile_patch.display()))?;
            layers.push(DumpLayer {
                label: profile_patch.display().to_string(),
                content,
            });
        }
        let home_patch = home.join(PROFILE_PATCH_FILENAME);
        if home_patch.is_file() {
            let content = fs::read_to_string(&home_patch)
                .map_err(|e| format!("dsh: failed to read {}: {e}", home_patch.display()))?;
            layers.push(DumpLayer {
                label: home_patch.display().to_string(),
                content,
            });
        }
        for file in patches {
            let p = PathBuf::from(file);
            let abs = if p.is_absolute() {
                p
            } else {
                std::env::current_dir().unwrap_or_default().join(p)
            };
            let content = fs::read_to_string(&abs)
                .map_err(|e| format!("dsh: failed to read patch {}: {e}", abs.display()))?;
            layers.push(DumpLayer {
                label: abs.display().to_string(),
                content,
            });
        }
    }

    Ok((root_path, layers))
}

pub fn render_config_dump(
    home: &Path,
    profile: &str,
    default_only: bool,
    patches: &[String],
    from_default_profile: Option<&str>,
) -> Result<String, String> {
    let (root_path, layers) =
        collect_layers(home, profile, default_only, patches, from_default_profile)?;
    let mut out = format!(
        "# dsh config dump (root: {})\n# profile: {profile}\n# defaultOnly: {default_only}\n",
        root_path.display()
    );
    for (idx, layer) in layers.iter().enumerate() {
        out.push_str(&format!("\n# layer {idx}: {}\n", layer.label));
        out.push_str(layer.content.trim_end());
        out.push('\n');
    }
    Ok(out)
}

pub fn render_config_schema_dump(
    home: &Path,
    profile: &str,
    patches: &[String],
    from_default_profile: Option<&str>,
) -> Result<String, String> {
    let (_root_path, layers) = collect_layers(home, profile, false, patches, from_default_profile)?;
    let layer_labels: Vec<Value> = layers.iter().map(|l| Value::String(l.label.clone())).collect();
    let schema = json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": format!("dsh profile config schema ({profile})"),
        "type": "object",
        "x-dsh-layers": layer_labels,
        "properties": {
            "provider": { "type": "string", "default": "deepseek-official" },
            "model": { "type": "string", "default": "deepseek-flash" },
            "baseURL": { "type": "string", "default": "https://api.deepseek.com/anthropic" },
            "apiKeyEnv": { "type": "string", "default": "DEEPSEEK_API_KEY" },
            "reasoningEffort": { "type": "string" },
            "json": { "type": "boolean", "default": false },
            "sessionId": { "type": "string" },
            "permissionMode": { "type": "string" },
            "approvalPolicy": { "type": "string" },
            "additionalWritableRoots": { "type": "array", "items": { "type": "string" } }
        }
    });
    let mut s = serde_json::to_string_pretty(&schema).map_err(|e| e.to_string())?;
    s.push('\n');
    Ok(s)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dump_default_and_overlay_layers() {
        let tmp = std::env::temp_dir().join(format!("dsh-dump-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        let patch = tmp.join("extra.yml");
        fs::write(&patch, "- key: custom\n  value: 1\n").unwrap();

        let def = render_config_dump(&tmp, "headless", true, &[], None).unwrap();
        assert!(def.contains("@deepseek-ai/dsh-headless"));
        assert!(def.contains("defaultOnly: true"));

        let full = render_config_dump(&tmp, "headless", false, &[patch.display().to_string()], None).unwrap();
        assert!(full.contains("extra.yml"));
        assert!(full.contains("key: custom"));

        let schema_str = render_config_schema_dump(&tmp, "headless", &[patch.display().to_string()], None).unwrap();
        let schema: Value = serde_json::from_str(&schema_str).unwrap();
        assert_eq!(schema["$schema"], "https://json-schema.org/draft/2020-12/schema");
        assert!(schema["properties"]["model"].is_object());
        assert!(schema["x-dsh-layers"].as_array().unwrap().len() == 2);

        let err = render_config_dump(&tmp, "rescue", true, &[], Some("bogus")).unwrap_err();
        assert!(err.contains("unknown default profile"));

        let _ = fs::remove_dir_all(&tmp);
    }
}
