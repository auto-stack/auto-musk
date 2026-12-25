# PLAN-117: `@deepseek-ai/dsh-llm-deepseek` 文件与图像子系统（第 3/4 片，6/29；累计 22/29）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-llm-deepseek` (`packages/llm/llm-deepseek`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/file-id.ts`, `src/upload-index.ts`, `src/files-api.ts`, `src/file-store.ts`, `src/images.ts`, `src/request-files.ts`（6/29；累计 22/29，其余 7 文件列于 `scc_deferred_sources` 推迟至 `PLAN-118`～`119`）
- 测试文件: `tests/file-store.spec.ts` (23), `tests/files-api.spec.ts` (70), `tests/files.spec.ts` (13), `tests/upload-index.spec.ts` (27)
- 目标包: `packages/llm/llm-deepseek` (`dsh_llm_deepseek`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_brand`, `dsh_error`, `dsh_timeout`, `util_values`, `util_crypto`, `atomic_write`, `home_paths`, `dsh_typert_protocol`, `dsh_llm`, `dsh_attachment`, `dsh_launch_environment`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；简化接缝见 `upload-index.toml`、`files-api.toml`、`file-store.toml`、`request-files.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 6 个 Files 与图像准备模块：`file_id.at`、`upload_index.at`、`files_api.at`、`file_store.at`、`images.at`、`request_files.at`。
2. `check-source 117` 与 `compare 117` 全绿（Vitest `133/133`, `pending=0`, `total=133`；`auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`，含 `URLSearchParams` `+` 与 `encodeURIComponent` `%20` 精确对齐及 `.failure.{status,offloadImages}` 实时对比）。
3. `PLAN-116` 零回归（`check-source PASS plan=116`, `compare PASS plan=116 vitest=143/143`）。
4. `tests/test_dsh_117_llm_deepseek_files.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价唯一锚点变异全杀）。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 4`）。
