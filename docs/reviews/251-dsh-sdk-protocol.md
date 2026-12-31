# PLAN-251 Independent Review — `@deepseek-ai/dsh-sdk-protocol`

- **Reviewer**: Independent read-only `research` subagent (`a56282f6-9f72-4cf5-bc66-a2361be0d065`)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commit**: `b717f1f1a735e5c67b3300566867aee772e444b9`

## Summary
- Scope & purity: 14 files touched, zero `.rs`, zero CRLF, zero forbidden tokens in package/map/probe/doc files; zero Desktop-owned packages touched.
- `upstream/dsh.lock` `[leaves."251"]`: under `# --- Foundation wave (PLAN-250+) ---`, right after `"250"`; all 5 blob hashes and imports match pinned upstream; `scc_deferred_sources = []`.
- `tools/dsh/verify.py` `PLAN_SPECS["251"]`: `expected_vitest_count=19`, `ts_typeprobe_exact_optional=True`, `ts_typeprobe_dts_refs` matching `PLAN-217`.
- Parity: exact `cosmokit` `TAG_*` constants (`UNDEF=0, NULL=1, BOOL=2, INT=3, STR=4, ARRAY=5, OBJECT=6, FUNC=7, FLOAT=13`), all 29 upstream exported types, `JsonRpcResponseError`, and full `JsonRpcLineTransport` lifecycle (`start`/`close`/`onRequest`/`onNotification`/`request` with `AbortSignal`/`notify`/`flush`, UTF-8 streaming decoder, `-32601`/`-32603`, `objectParams`, `abortError`, sticky `failure`).

## Verdict
`VERDICT: PASS` (0 blocking findings).
