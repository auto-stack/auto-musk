# PLAN-113: `@deepseek-ai/dsh-attachment-local` 图片管道模块（第 1/2 片，5/9）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-attachment-local` (`packages/attachment/attachment-local`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/compression-limiter.ts`, `src/sharp.ts`, `src/encoding.ts`, `src/image.ts`, `src/normalization.ts`（5/9；`src/request-image.ts`, `src/store.ts`, `src/file-store.ts`, `src/index.ts` 推迟至 `PLAN-114`）
- 测试文件: `tests/normalization.spec.ts`, `tests/encoding.spec.ts`, `tests/image.spec.ts`, `tests/lazy-sharp-failure.spec.ts`, `tests/normalization-verification.spec.ts`
- 目标包: `packages/attachment/attachment-local` (`dsh_attachment_local`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_attachment`, `dsh_lazy_require`, `home_paths`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；Sharp/libvips 接缝见 `sharp.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 5 个核心管道模块：`compression_limiter.at`、`sharp.at`（`sharp_factory` 包装注册进 `dsh_lazy_require`）、`encoding.at`、`image.at`、`normalization.at`。
2. `probe_image` / `detect_image` / `normalize_image` 均在错误包装前调用 `require_sharp()`，确保懒加载失败原样传播。
3. `check-source 113` 与 `compare 113` 全绿（Win32 上游 Vitest `38/38` 含真实 `sharp` libvips 零排除；`auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
4. `tests/test_dsh_113_attachment_local_pipeline.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 3`）。
