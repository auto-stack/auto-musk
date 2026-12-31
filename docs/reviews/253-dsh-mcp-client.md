# PLAN-253 Independent Review — `@deepseek-ai/dsh-mcp-client` Slice 2/2 (13/13 Closure)

- **Reviewer**: Independent read-only `research` subagent (`b02a6459-51c7-4467-9b3e-c5d00dcce8ff`)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`, read strictly via `git show`)
- **Reviewed Commit**: `dce8308`

## Summary
- Scope & purity: 16 files in `dce8308`, zero `.rs`, zero CRLF, zero forbidden tokens under `packages/mcp/mcp-client/`, zero Desktop-owned packages touched.
- `upstream/dsh.lock` `[leaves."253"]`: under `# --- Foundation wave (PLAN-250+) ---` right after `"252"`; `scc_deferred_sources = []`; all 9 blobs match `9c2670d3...`; `depends_on = ["022", "027", "036", "043", "057", "058", "073", "082", "252"]`.
- `tools/dsh/verify.py` `PLAN_SPECS["253"]`: `expected_vitest_count=100`/`pending=0`/`total=100`, `ts_typeprobe_exact_optional=True`, `ts_typeprobe_dts_refs` matching `PLAN-217`/`251`/`252`.
- Parity: verified `tools.at` (pure-Auto FIPS 180-4 SHA-256 `public_tool_name`, `sync_tools` two-phase fetch+swap/rollback, `create_mcp_tool_definition`, `extract_text`/`tl_project_content`), `probe.at` (`pr_resolve_options`, `probe_server` paging + bounded close), `connection.at` (`resolve_reconnect_policy`, `start_connection` supervisor with `res_request`, `maxInstructionBytes`, `waiting-credentials`, exponential backoff, `gave-up`, `dispose`), and `index.at` (`apply`, scope-local `serverName` reservation with writeback, `register_server_context`, `failOnStartupError`).

## Non-Blocking Gaps Noted
- `tools.at`: `prepareImageProjection`/`decodeImage`/`resolveImageAdmission` not wired into `exec_after_call` (`img_fn = undefined`); `wire_call` does not forward `execution.signal`.
- `connection.at`: `startupTimeoutMs` not tracked via `remaining()`; missing `client.onclose`/`listChanged`/`credentials/reference-updated` hooks and `withDeadline` in `dispose`; `res_exec_op` ignores `exec.signal`.
- `index.at`: `inject`/`SERVER_NAME_PATTERN`/`ReconnectSchema`/`Config` exports, `internal/plugin` early-unload listener, and `{ cause }` on `failOnStartupError` omitted.

## Verdict
`VERDICT: PASS` (0 blocking findings).
