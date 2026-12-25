# PLAN-117 独立复审 · `@deepseek-ai/dsh-llm-deepseek` 文件与图像子系统（第 3/4 片，6/29）

## R1 复审（PASS）

- **被审提交**: `f669247989bb3c65ff98ac922001e32b8d02afc3`（base `2fd03ae`）
- **复审子代理**: `7b7aee3e-d70a-4810-843b-7a8754f284a7`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 4`）
- **核查要点**:
  1. 全部 6 份源码 blob（`file-id.ts`、`upload-index.ts`、`files-api.ts`、`file-store.ts`、`images.ts`、`request-files.ts`）、`package.json` blob 与 4 份测试 blob（`file-store`、`files-api`、`files`、`upload-index`）与固定上游 `9c2670d3bce5275e0d1610272958121af87787bb` 完全一致；`scc_deferred_sources` 精确列出其余 7 个文件（`adapter.ts`, `host.ts`, `index.ts`, `listed-catalog.ts`, `listing-cache.ts`, `listing-config.ts`, `listing.ts`）。
  2. 19 个变更文件全部为 LF-only、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、跨包仅经 `.index` 桶导入、零已跟踪 `.pyc`。
  3. 语义对齐核验：`f64` 时间戳与 `MAX_STORED_FILE_BYTES = 26843545600.0d` 无 32 位溢出、`deepSeekFileScope` 尾斜杠+`\0`+SHA-256、记录校验与锁写入、`DeepSeekFilesError` 状态码分类与配额关键字、`URLSearchParams` (`+`) 与 `encodeURIComponent` (`%20`)、`file_store` 并发去重/独立取消/配额回收/释放、`images` 预算与角色校验、`request_files` 精确/回退失效与诊断消息。
  4. 收据核验：`source-check.json`（`manifests=397`, `vendor=9`, `symbols=20`, `peers=5`）、`compare-receipt.json`（`vitest=133/133`, `pending=0`, `traces=8`, `first_diff=None`, `binary_sha256=6a375337037f44f8`），双端 JSONL 逐字节一致（`2616` bytes, SHA-256 `f81eac65ba6e90a3`）；`verify.py` 仅新增 `PLAN_SPECS["117"]` 及 `115`/`116` 的 `atomic_write`/`home_paths` `auto_pac_deps`。
  5. 5/5 变异锚点（`upload_index_reusable_gt`、`files_api_auth_status`、`file_store_owned_prefix`、`images_role_check`、`request_files_single_retry`）唯一、非等价且被真实用例覆盖。
- **非阻塞问题**:
  1. `packages/llm/llm-deepseek/src/file_store.at:277,451`: 预取消 `signal` 返回 `promise_reject` 而非同步抛错（`await` 调用方语义一致）。
  2. `packages/llm/llm-deepseek/src/request_files.at:314`: `limit.dispose()` 在 promise 回调内调用，外部 mock 若同步抛错会跳过清理（真实 `file_store.at` 始终返回 Promise）。
  3. `packages/llm/llm-deepseek/src/files_api.at:74,699`: `fa_to_lower` 为 ASCII-only；`list` 的 `limit` 对 `TAG_FLOAT` 截断为 `i64`。
  4. `packages/llm/llm-deepseek/src/upload_index.at:225`: `formatVersion` 仅接受 `TAG_INT == 3`（拒绝 `3.0`）。
