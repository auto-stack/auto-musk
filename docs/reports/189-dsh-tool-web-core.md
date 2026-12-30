# PLAN-189 Delivery Report — `@deepseek-ai/dsh-tool-web` Slice 1/2

- **Package**: `@deepseek-ai/dsh-tool-web` (Slice 1/2: `trust.ts` + `fetch.ts`; `search.ts` + `index.ts` deferred to `PLAN-190`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Branch Commit**: `62cae81150503ff144125e0e8d3de51c1d2031da`
- **Review Verdict**: `VERDICT: PASS` ([review](../reviews/189-dsh-tool-web-core.md))

## Verification Results

- `check-source 189`: `PASS` (`manifests=397 vendor=9 symbols=8`)
- `compare 189`: `PASS` (`vitest=100/100` on Windows, `auto_cases=3`, `traces=6`, `bin_sha256=0af9162121957a9b`)
- `tests.test_dsh_189_tool_web_core`: `test_01`/`test_02`/`test_04` `ok`, 5/5 unique mutations killed by `"TS vs Auto divergence"` (`wrong_depth_ceiling` updated from `512 -> 600` to `512 -> 1` after `600` caused `STATUS_STACK_OVERFLOW` and re-verified cleanly killed).
- Purity: zero `.rs` files in `packages/web/tool-web/`, LF-only, zero forbidden tokens, zero `.pyc` tracked.

## Disclosed Gaps

- `fetch.toml`: pure-Auto HTML-to-Markdown converter implementing upstream `turndown` + `gfm` rules (ATX headings, fenced code, `-` bullets, non-visible element removal, GFM aligned tables without span expansion, `MAX_CONVERSION_DEPTH = 512`) plus optional `set_tw_host({ htmlToMarkdown })` seam; identity-matched `List` render memo instead of `WeakMap`.
