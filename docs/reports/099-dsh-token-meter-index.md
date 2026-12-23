# PLAN-099 交付报告 · `@deepseek-ai/dsh-token-meter` 投影与服务入口（第 2/2 片，整包闭合 12/12）

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5`）
- **功能提交**: `e1d9e2b`（`plan-099-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/llm/token-meter/src/{surface-projection,measurement-projection,breakdown-projection,usage-projection,index}.ts`（5/12；与 `PLAN-098` 7/12 合计整包闭合 12/12，`scc_deferred_sources = []`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`[package_imports]` 校验 `cordis.index`/`dsh_session.index`/`dsh_llm.index`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 099` | `PASS`（`manifests=397`, `vendor=9`, `symbols=7`, `scc_deferred_sources=[]`） |
| `compare 099` | `PASS`（Vitest `90/90`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=748bcb8378b5fde2`） |
| `test_dsh_099_token_meter_index.py` | `3/3 OK`（含在 `Ran 7 tests in 1764.807s` 内：2 负例 + 5/5 非等价语义变异被杀） |
| `test_dsh_011_verify_contract.py` | `4/4 OK`（`Ran 4 tests in 779.903s`；将测试夹具硬编码虚拟叶节点 `"099"` 改为 `"999"` 消除与真实 `PLAN-099` 的键冲突） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5` |

## 关键记录

- **语法与所有权修复**：`usage_projection.at` 将 `up_buckets_equal` 多行前导 `&&` 改为早返回；`index.at` 将 `tm_validate_config_keys` 不可达 `while`+`return` 改为 `if ks.len() > 0`，并在 `TokenMeter.create` 调用 `Service.construct` 前保存 `ctx.js_val.share()`、在 `svc_ctor` 守卫 `_root_id` 标签；`token_meter_index.spec.at` 修复 3 处 `ctx.js_val` 双重移动及 `cfg_ctx`/`err_ctx` 移动后读取。
- **Session 接口适配**：Auto `dsh_session` 通过 `getSeq()` 方法而非 `.seq` 属性暴露序号；`index.at` 新增 `tm_session_seq_val(session)` 优先调用 `getSeq()` 并回退 `.seq`，与 `session-projection` 约定一致。
- **双端夹具对齐**：`case_4` 通过已有 `dsh-compaction-image-offload` 注册 `imageOffloadProjection`（`image/offload` 前置投影）并使用独立 `errCtx` 验证 bad-config 抛错后的错误重放；`case_3` 放大 override 工具描述至 `repeat(60)` 以验证 `ov_gt: true`。
- **合同测试夹具去冲突**：`tests/test_dsh_011_verify_contract.py` 将虚拟测试叶节点 `"099"` 重命名为 `"999"`。
- 5 项非阻塞备注已记录于复审报告，留待后续按需收紧。
