# PLAN-250 Independent Review — `@deepseek-ai/dsh-otel`

- **Reviewer**: Independent read-only `research` subagent (`5534045e-389f-4ebe-81ef-467c34585832`)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commits**: `b1d57b5` (Round 1 `BLOCK`) → `8def3f3` (Round 2 `VERDICT: PASS`)

## Findings & Resolution
- **Round 1 Blocking #1 (`event_log.at`)**: Deferred `exp.shutdown()` until after async `export_cb` settles or `exp.export()` throws synchronously via `promise_with_resolvers()`, guarded `cbDone`, wrapped `exp.shutdown()` in `try/catch`, attached/detached outer `abort` listener, and settled once via `el_settle_once`.
- **Round 1 Blocking #2 (`session_log.at`)**: Replaced the synchronous `while` drain loop with a promise-chained single in-flight drain (`sl_drain_step` → `export_result` → `after_batch_export` → `exp.forceFlush()` → `continue_drain`), keeping `active = true` and `activePromise` unsettled until the queue drains.
- **Round 1 Blocking #3 (`event_transport.at`)**: Moved success/error `et_invoke_cb_once` calls outside `try/catch` blocks in `after_headers` and `on_send_ok` with a `settled` guard so callbacks can never fire twice.
- **Round 1 minor cleanups**: `is_nullable` for `??` defaults in `transport.at`/`session_log.at`, `TAG_BOOL` constant in `event_transport.at`, `try/catch` around `js_json_stringify`/`sl_measure_record`, sync throw → rejected Promise in `transport.at` `resolve_headers`, full `SeverityNumber` 1–24 mapping in `el_severity_text`, and `agent`/`timeoutMillis`/`signal` + async Promise response handling in `event_transport.at`.
- **`upstream/dsh.lock` duplicate `"./event-log.ts"`**: Confirmed matching raw imports of pinned `packages/telemetry/otel/src/index.ts` (line 3 runtime import + line 33 type re-export).

## Round-2 Verdict
`VERDICT: PASS` (0 blocking findings; pure Auto, zero `.rs`, zero CRLF, zero forbidden tokens; isolated under `# --- Foundation wave (PLAN-250+) ---`).
