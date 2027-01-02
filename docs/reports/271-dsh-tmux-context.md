# PLAN-271 交付报告：`@deepseek-ai/dsh-tmux-context`

- **状态**: 已完成（整包闭合 1/1）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `79cd16c→986981b`（实现）、`524df63→5a41874`（变异 #4）、`87ca20a→f6193fb`（变异 #5）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-tmux-context` 全部 1 个源码模块（零 Rust/FFI）：
- `packages/context/tmux-context/src/index.at`（`PLUGIN_NAME`、`PROJECTION_KEY`、`READING_PREFIX`、`config_schema`、`inject_services`、`build_tmux_command`、`parse_tmux_location`、`render_state`、`render_reading`、`validate_refresh_interval`、`fold_tmux_context`、`apply_plugin` 与幂等手动 `dispose`）

## 验证结果
- `check-source 271`: PASS（`manifests=397 vendor=9 symbols=4`）
- `compare 271`: PASS（`vitest=21/21 auto_cases=3 traces=3 bin_sha256=7f2aa4b55869e40f`）
- `unittest tests.test_dsh_271_tmux_context`: `test_01`/`test_02`/`test_04` PASS；`test_03_mutations_killed`（`87ca20a`）**`Ran 1 test in 747.057s — OK`**（5/5 变异严格击杀）
- 独立复审: 首轮 **`VERDICT: PASS`（0 阻塞项）**。

## 已知差距（详见 `index.toml` `[gaps]`）
- `process_id` 与 `now_fn` 由 `apply_plugin(ctx, config, process_id, now_fn)` 显式传入。
- `apply_plugin` 收集全部 2 项 disposer 并返回幂等手动 `dispose()`（替代 Cordis fiber 销毁与 `ctx.fiber.assertActive()`）。
- `sessionProjections.register` 省略 zod `stateSchema` 对象，改为同步注册。
