# PLAN-265 独立复审：`@deepseek-ai/dsh-office-kit`

- **计划**: `PLAN-265`（整包闭合 8/8）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **复审结论**: **PASS（0 阻塞项）**

## 复审轮次

### Round 1（基线 `4b7e8df`，`VERDICT: FAIL`）
- 复审子代理：`3812ba0b-9d67-4591-a5a6-a269c2d1ecb96`
- 发现 2 个阻塞项：
  1. **BL-1**：`tools/dsh/probes/dsh-office-kit.ts` 存在硬编码 `isDocx: true, isTxt: false` 与手写复刻的 `unpackedPath`、`ownerDirectory`、`isValidPdf`、`isValidPng` helper，未直接调用上游 `locate.ts`、`output.ts`、`outputs.ts`。
  2. **BL-2**：`queue.toml` 缺少 `[gaps]`，`outputs.toml` 与 `index.toml` 的 `[gaps]` 未诚实列出实际省略的生命周期/去重/定时器/远端能力。
- 非阻塞建议：`index.at` 中 `validate_ext` 不可达；`locate.at` 中 `paths_fn` 的 `this_arg` 宜为 `res_fn`。

### Round 2（修复基线 `d106478`，`VERDICT: PASS`）
- 复审子代理：`f0c20cf5-4753-4833-a80d-a8be628cc748`
- **BL-1 已解决**：TS 探针改为在临时目录上直接调用真实上游 `OfficeKitError`、`createEnginePackageResolver`（`app.asar` / `app.asar.unpacked` / `plain`）、`OutputStore.save`/`dispose`、`readPdf`/`readPng`（真实文件与 `AbortController.signal`）、`new OfficeKit(new Context(), ...)` 与 `ConversionQueue.read`（含 `bytes: 9999` 超限 `input-too-large` 拒绝）/`dispose`。移除硬编码布尔值与复刻 helper。
- **BL-2 已解决**：`queue.toml`、`outputs.toml`、`index.toml` 的 `[gaps]` 均已按实际 `.at` 与固定上游源码逐条核实。
- **建议修复**：移除 `index.at` 中不可达 `validate_ext`、`ok_extname_lower` 及未用 `is_office_extension` 导入；修正 `locate.at` 中 `paths_fn` 的 `this_arg` 为 `res_fn`（补齐 `res_fn.share()`）。
- **纯净度与元数据**：0 `.rs`、0 `use.rs`、0 `extern "C"`、0 `prop_own_value`、全 LF；全部 8 份源码 blob、manifest blob、10 份 `.spec.ts` blob、`depends_on` 与 `PLAN_SPECS["265"]` 严格 TS 标志均核验一致。
- **非阻塞措辞修订**（已在 `4e7b8a1` 一并修正）：`index.toml` 精确表述 `@Remote render/getGeneration` 与全部数值字段省略 `.max(Number.MAX_SAFE_INTEGER)`。

## 验证记录
- `check-source 265`: PASS (`manifests=397 vendor=9 symbols=25`)
- `compare 265`: PASS (`vitest=152/152 auto_cases=3 traces=3 bin_sha256=8f0f1907219fcff8`)
- `unittest`:
  - `d106478`: `test_01`/`test_02`/`test_04` 通过；`test_03` 变异 #2 触发不可达块（已在 `4e7b8a1` 修复）。
  - `4e7b8a1`: `test_01`/`test_04` 通过；`test_03` 变异 #4 因 `maxSourceBytes: 1024 < 9999` 挂起于队列未发 `TRACE|`（已在 `3af63ae` 改为 `wrong_queue_max_input_code` 并加固变异 #5）。
  - `3af63ae`: `test_03_mutations_killed` 通过（`Ran 1 test in 1091.391s — OK`，5/5 逻辑变异均以严格 `TS vs Auto divergence` 击杀）。

## Rebase 映射（`git rebase main`，合入 `PLAN-223 @ 5e08fb0` 之上）
- `4b7e8df` → `4b045c8`（`git range-diff`: 仅 `verify.py`/`dsh.lock` 上下文随 `PLAN-223` 平移）
- `d106478` → `158631e`（`=` 等价）
- `4e7b8a1` → `369f7a9`（`=` 等价）
- `3af63ae` → `2a74773`（`=` 等价）
- `93450a5` → `920f746`（本提交追加映射后 `--amend`）
