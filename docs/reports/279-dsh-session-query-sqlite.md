# PLAN-279 交付报告：`@deepseek-ai/dsh-session-query-sqlite`

- **状态**: 已完成（整包闭合 3/3）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `9edb9f8`（实现）+ `89d8c50`（复审修复）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-session-query-sqlite` 全部 3 个源码模块（零 Rust/FFI）：
- `packages/session-query/session-query-sqlite/src/schema.at`（`SESSION_QUERY_SQLITE_SCHEMA_VERSION = 8`、`SESSION_QUERY_SQLITE_APPLICATION_ID = 0x44534851` / `1146308689`、`JournalMode`、`initialize_search_database`、`open_search_database` 与宿主 seam）
- `packages/session-query/session-query-sqlite/src/query.at`（5 项常量与全部 10 个规范化/WHERE/FTS5/指纹/摘要函数，含非 BMP 代理对编解码）
- `packages/session-query/session-query-sqlite/src/index.at`（4 项常量、`sqlite_session_query_config_schema`、`resolve_sqlite_session_query_config`、`header_bindings`、`selected_documents_params`、`create_sqlite_session_query_engine` 与 `openAt: "never"` 拒绝）

## 验证结果
- `check-source 279`: PASS（`manifests=397 vendor=9 symbols=24`）
- `compare 279`: PASS（`vitest=70/70 auto_cases=3 traces=3 bin_sha256=e601981d0d61d53f`）
- `unittest tests.test_dsh_279_session_query_sqlite`: **`Ran 4 tests in 2029.215s — OK`**（5/5 变异严格击杀）
- 独立复审: Round-2 **`VERDICT: PASS`（0 阻塞项）**。

## 已知差距（详见 `schema.toml` / `index.toml` `[gaps]`）
- `node_sqlite_host`：文件创建与 `DatabaseSync` 构造经 `set_session_query_sqlite_host` 宿主 seam 注入。
- `engine_runtime_lifecycle`：游标、观察/指纹、协调、FTS5 查询/排序/分页、串行队列、AbortSignal、`Service.init`、Cordis fiber/可选 `sessionPersistence` 注入尚未移植；`openAt != 'never'` 时 `searchSessions`/`searchEvents` 当前止步于 `open_search_database`。
