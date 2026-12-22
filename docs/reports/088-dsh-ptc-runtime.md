# PLAN-088 交付报告 — `@deepseek-ai/dsh-ptc-runtime`

- 状态: 已完成
- 实施提交: `789168be7e8462bd8cfb5503b4ee486d958be939`
- 固定上游: `@deepseek-ai/dsh-ptc-runtime` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 范围: `packages/ptc-runtime/ptc-runtime/src/{types,index}.ts`（2/2 闭合；`scc_deferred_sources = []`）
- 目标包: `packages/ptc-runtime/ptc-runtime` (`dsh_ptc_runtime`)，纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 验证结果

- `check-source 088`: PASS（`scc_deferred_sources = []`）
- `compare 088`: PASS（`vitest=9/9`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=29011ed61cf5e54745d7ac60186dbc9e8631972c9bc467616ffb18a5f521cd1a`）
- `tests/test_dsh_088_ptc_runtime.py`: `3/3 OK`（2 负例 + 5/5 语义变异被杀）
- `tests/test_dsh_011_verify_contract.py`: `4/4 OK`
- 独立复审: `VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`（见 [复审报告](../reviews/088-dsh-ptc-runtime.md)）

## 关键发现

- 在 `Service` 子类构造回调中，`Context.root_id` 为 Auto 结构体字段而非 JS 属性，必须传 `root_id: 0`；同时保留 `Service.define_subclass` 生成的原生 `prototype`，不要用 `define_data_descriptor` 覆盖。
- `register_js_function` 第二参数为 `fn_kind`（`0` = `FN_KIND_REGULAR`, `5` = `FN_KIND_CLASS`），测试子类应直接走 `Service.define_subclass`。
