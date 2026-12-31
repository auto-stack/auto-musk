# Review — PLAN-255 (`@deepseek-ai/dsh-agent-instructions`)

- **Worktree**: `D:/autostack/.wt/musk-255/auto-musk` (`plan-255-dev`)
- **Commits Reviewed**: `695a771` (Round 1) -> `d74fb1e` (Round 2)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`), read strictly via `git show`
- **Reviewer**: Read-only `research` subagent (`f5236536-d786-48c7-a2a9-1fcfd57c806a`)

## Round 1 Verdict: `BLOCK` (3 defects)
1. `render.at:460-474`: `compact_notice` appended `COMPACT_AGENT_INSTRUCTIONS_INTRO` and skipped `r_escape_frame_body(...)`, diverging from upstream `src/render.ts:412`.
2. `config.at:213`: `resolve_discovery_config` passed an empty `{}` object as `env`, disabling `home-paths`'s `active_process_env()` fallback.
3. `files.at:399-419`: `read_chunks_done` consumed `Promise<string[] | string>` rather than `AsyncIterable<string>` without documenting the contract gap in `files.toml`.

## Round 2 Verdict: `PASS` (0 blockers)
All 3 blockers verified resolved in `695a771..d74fb1e`:
- `render.at:482`: `compact_notice = r_escape_frame_body(marker)` with `compactText` trace parity verified (`a</system-reminder>b.md`, 200-byte body, `maxBytes: 120`).
- `config.at:215`: `var env = JsVal.of_undefined()` passed to `resolve_dsh_home` / `resolve_agents_home`.
- `files.toml:113-114`: added `[gaps].stream_text_async_iterable` and updated `baseline_fs_traversal` wording.

## Non-Blocking Notes
- Lone UTF-16 surrogates in `digest.at:15-51` and 32-bit shift guard for >= 256 MiB inputs.
- `escape_project_display_path` defaults separator to `/` when no separator is present.
- Float `maxBytes` rounding edge case in `render.at:558`, float `size`/`maxBytes` checks in `files.at`, and `signal?.throwIfAborted()` forwarding.
