# PLAN-269 交付报告：`@deepseek-ai/dsh-file-reference-local`

- **状态**: 已完成（整包闭合 2/2）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `87ff66f` → `ff82fb7`（实现）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-file-reference-local` 全部 2 个源码模块（零 Rust/FFI）：
- `packages/context/file-reference-local/src/search.at`（默认常量、15 项排除目录、`score_candidate`、`fs_rank_candidates`、`workspace_file_search_create` 与 `set_file_search_host` seam）
- `packages/context/file-reference-local/src/index.at`（`inject_services`、`config_schema`、`file_reference_prompt_text`、`local_file_reference_service_create` 与幂等 `dispose`；复用 `dsh_file_reference`）

## 验证结果
- `check-source 269`: PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 269`: PASS（`vitest=19/19` + 1 上游 win32 `skipIf` = `20`，`auto_cases=3 traces=3 bin_sha256=103482ae59179e67`）
- `unittest tests.test_dsh_269_file_reference_local`: **`Ran 4 tests in 1007.077s — OK`**（5/5 变异严格击杀）
- 独立复审: 首轮 **`VERDICT: PASS`（0 阻塞项）**。

## 已知差距（详见对应 `.toml` `[gaps]`）
- `search.toml`：`readdir`/`lstat` 经 `set_file_search_host` 抽象，当前采用同步 `readdirSync`，省略 symlink `lstat` 边界检查、后台 stale-while-revalidate 刷新与 `waitForPromise` abort listener。
- `index.toml`：省略按 agent 的 `agent.ctx.inject(['systemPrompt', 'tools'], ...)` prompt fiber 生命周期与 `agent/created` 监听。
