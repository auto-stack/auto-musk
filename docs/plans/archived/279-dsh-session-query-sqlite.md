# PLAN-279: `@deepseek-ai/dsh-session-query-sqlite`（整包闭合 3/3）

- **状态**: 已完成（已归档）
- **上游包**: `@deepseek-ai/dsh-session-query-sqlite`（`packages/session-query/session-query-sqlite`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **依赖**: `010`, `022`, `027`, `052`, `054`, `077`, `222`, `223`, `224`

## 范围（3/3）
- `src/schema.ts` → `packages/session-query/session-query-sqlite/src/schema.at`
- `src/query.ts` → `packages/session-query/session-query-sqlite/src/query.at`
- `src/index.ts` → `packages/session-query/session-query-sqlite/src/index.at`

## 验收与结果
- `check-source 279`: PASS（`manifests=397 vendor=9 symbols=24`）
- `compare 279`: PASS（`vitest=70/70 auto_cases=3 traces=3 bin_sha256=e601981d0d61d53f`）
- `unittest tests.test_dsh_279_session_query_sqlite`: **`Ran 4 tests in 2029.215s — OK`**（5/5 变异严格击杀）
- 独立复审: Round-1（`9edb9f8`）→ Round-2（`89d8c50`）**`VERDICT: PASS`**（0 阻塞项，详见 [复审](../../reviews/279-dsh-session-query-sqlite.md)）
