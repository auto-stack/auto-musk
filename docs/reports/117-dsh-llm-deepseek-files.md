# PLAN-117 交付报告 · `@deepseek-ai/dsh-llm-deepseek` 文件与图像子系统（第 3/4 片，6/29）

- **状态**: 已完成并通过独立只读复审（`VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`）
- **提交**: `f669247`（功能与验证套件，19 个文件，+4692）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/llm/llm-deepseek/src/{file-id,upload-index,files-api,file-store,images,request-files}.ts`（6/29；累计 22/29，其余 7 文件推迟至 `PLAN-118`～`119`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；简化接缝见 `upload-index.toml`、`files-api.toml`、`file-store.toml`、`request-files.toml` `[gaps]`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 117` | `PASS`（`manifests=397`, `vendor=9`, `symbols=20`, `peers=5`, `scc_deferred_sources=7`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-117-f8sq4ooa`） |
| `compare 117` | `PASS`（Vitest `133/133`, `pending=0`, `total=133`, `auto_cases=4`, `traces=8`, `first_diff=null`, `bin_sha256=6a375337037f44f8`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-117-zzumc01u`） |
| `PLAN-116` 零回归 | `check-source PASS plan=116`（`symbols=14`）+ `compare PASS plan=116 vitest=143/143 auto_cases=4 traces=8 bin_sha256=1179e746c74e5734` |
| `test_dsh_117_llm_deepseek_files.py` + `011` | `7/7 OK`（`Ran 7 tests in 1321.788s -> OK`，2 负例 + 5/5 非等价唯一锚点变异全杀 + 4 契约） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`（子代理 `7b7aee3e-d70a-4810-843b-7a8754f284a7`） |

## 关键实现发现

- 首轮 `compare 117` 在 13 行输出中 12 行即逐字节一致，唯一差异精准捕获 `files-api.ts` `list` 使用 `URLSearchParams`（空格编码为 `+`）与 `retrieve`/`delete` 使用 `encodeURIComponent`（空格编码为 `%20`）的差异；补充 `fa_encode_query_value` 后双端 2616 bytes 逐字节一致。
- 为 `PLAN_SPECS["115"]`、`["116"]` 的 `auto_pac_deps` 同步补齐 `atomic_write` 与 `home_paths` 以兼容共享包 `packages/llm/llm-deepseek/pac.at`。
