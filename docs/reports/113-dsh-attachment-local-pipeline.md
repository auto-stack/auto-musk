# PLAN-113 交付报告 · `@deepseek-ai/dsh-attachment-local` 图片管道（第 1/2 片，5/9）

- **状态**: 已完成并通过独立只读复审（`VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 3`）
- **提交**: `a1c530f`（功能与验证套件，17 个文件，+2624）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/attachment/attachment-local/src/{compression-limiter,sharp,encoding,image,normalization}.ts`（5/9；`scc_deferred_sources = ["request-image.ts", "store.ts", "file-store.ts", "index.ts"]` 推迟至 `PLAN-114`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；Sharp/libvips 接缝见 `sharp.toml` `[gaps]`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 113` | `PASS`（`manifests=397`, `vendor=9`, `symbols=13`, `peer_checks=4`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-113-t_rdjbud`） |
| `compare 113` | `PASS`（Vitest `38/38` / `pending=0` / `total=38`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=1b7f9033c6a5463d`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-113-zw0wdo3q`） |
| `test_dsh_113_attachment_local_pipeline.py` + `011` | `7/7 OK`（`Ran 7 tests in 1026.736s -> OK`，2 负例 + 5/5 非等价变异被杀） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 3`（子代理 `b8c900ab-d079-4cac-be0d-91eed6865c69`） |

## 关键实现发现

- `dsh_lazy_require` 会把注册表中的 `TAG_FUNC` 当作无参工厂调用；`sharp.at` 改为注册 `sharp_factory` 返回 `sharp_ctor`，确保 `require_sharp()` 返回可调用构造函数且幂等缓存。
- `sharp.at` 的 `resize()` 须在 `!valid` 时直接返回管道，避免对非法输入读取缺失的 `meta.width` 触发 `trap:ObjectMissing`。
