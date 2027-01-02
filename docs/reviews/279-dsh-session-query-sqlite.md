# PLAN-279 独立复审：`@deepseek-ai/dsh-session-query-sqlite`

- **复审轮次**: Round-1（`9edb9f8`）→ Round-2（`89d8c50`）
- **结论**: **VERDICT: PASS**（0 阻塞项）
- **复审者**: 独立只读 `research` subagent（`b3a24dfc-a93d-4393-8f00-5b2b358a10d3`）

## Round-1 发现与修复
1. **阻塞项**：`index.toml [gaps]` 错误描述了未移植的引擎运行时生命周期。
   - 修复（`89d8c50`）：如实列举未移植子系统（游标、观察/SHA-256 指纹、协调、FTS5 SELECT/排序/分页、串行队列、AbortSignal、`Service.init`、Cordis fiber/可选 `sessionPersistence` 注入），并注明 `openAt != 'never'` 时 `searchSessions`/`searchEvents` 当前止步于 `open_search_database`。
2. **阻塞项**：`dsh-session-query-sqlite.ts` 中 `badClosed = true` 为字面量赋值。
   - 修复（`89d8c50`）：改为在 `openSearchDatabase` 调用期间真实 spy `DatabaseSync.prototype.close`（`badClosed = closeCalls > 0`，`finally` 恢复）。
3. **阻塞项**：`query.at` 的 `q_normalize_query` 与 `make_snippet` 逐 UTF-16 码元调用 `utf16_to_str` 会破坏非 BMP 字符。
   - 修复（`89d8c50`）：新增 `q_to_codepoints` 正确解码代理对，并在 `q_cp_to_str` / `q_join_codepoints` 中对 `cp >= 65536` 回编为合法 UTF-16 代理对。

## Round-2 核验结果
- 全部 3 份源码 blob、`package.json` blob、2 份 spec blob 及 `dsh.lock` 导入列表精确对齐 `9c2670d3bce5275e0d1610272958121af87787bb`。
- 差分对拍捕获并修正 `SESSION_QUERY_SQLITE_APPLICATION_ID`（`0x44534851 = 1146308689`）。
- 全部 5 项变异锚点唯一、有效且非崩溃式击杀；全量文件 LF、零 `.rs`、零禁用 token。

## Rebase 映射（Desktop `PLAN-231` `0d25789` 落地后，`git range-diff` 逐条等价）
- `9edb9f8` → `c5a08c1`（仅 `upstream/dsh.lock` 上下文行随 `PLAN-231` 后移）
- `89d8c50` → `341a40e`（完全等价）
- `3fc3452` → `f4e1e4c`（完全等价）
