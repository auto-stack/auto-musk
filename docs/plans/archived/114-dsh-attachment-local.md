# PLAN-114: `@deepseek-ai/dsh-attachment-local` 存储/文件流/请求图像/服务桶（第 2/2 片，整包闭合 9/9）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-attachment-local` (`packages/attachment/attachment-local`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/request-image.ts`, `src/store.ts`, `src/file-store.ts`, `src/index.ts`（并向后兼容扩展 `src/sharp.at` 单轴 `width`/`height` `resize`；整包 `9/9` 闭合，`packages/attachment/` `2/2` 闭合，`scc_deferred_sources = []`）
- 测试文件: `tests/index.spec.ts`, `tests/request-image.spec.ts`, `tests/request-image-verification.spec.ts`, `tests/store.spec.ts`, `tests/file-store.spec.ts`
- 目标包: `packages/attachment/attachment-local` (`dsh_attachment_local`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_attachment`, `dsh_lazy_require`, `home_paths`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；FIPS 180-4 SHA-256 用 16 位 `(hi, lo)` 半字避免 32 位溢出；持久化文件系统与 Sharp 接缝见 `store.toml` / `file-store.toml` / `request-image.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 4 个剩余模块：`store.at`、`file_store.at`、`request_image.at`、`index.at`，并向后兼容扩展 `sharp.at` 支持单轴 `{ width, withoutEnlargement }` / `{ height, withoutEnlargement }` 缩放。
2. `request_image_variant_id` 与 Node `crypto.createHash('sha256')` 逐位一致；`las_check_abort` 对预中止信号保留原始 `signal.reason`（与 `signal?.throwIfAborted()` 一致），在途取消经 `las_abort_reason` 包装非 `Error` 原因。
3. `check-source 114` 与 `compare 114` 全绿（Win32 上游 Vitest `60/60`, `pending=1` 上游 `it.skipIf`, `total=61`；`auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
4. `PLAN-113` 零回归全绿（`check-source 113` + `compare 113` Vitest `38/38`, `first_diff=null`）。
5. `tests/test_dsh_114_attachment_local.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价唯一锚点变异被杀）。
6. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 5`）。
