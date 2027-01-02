# PLAN-275 交付报告：`@deepseek-ai/dsh-host-directory-picker-auto`

- **状态**: 已完成（整包闭合 3/3）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `7236bff`（实现）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-host-directory-picker-auto` 全部 3 个源码模块（零 Rust/FFI）：
- `packages/host/directory-picker-auto/src/probe.at`（`linux_chooser_binaries`、`has_linux_chooser_binary`）
- `packages/host/directory-picker-auto/src/resolve.at`（`resolve_directory_picker_backend`，复用 `dsh_host_webserver`）
- `packages/host/directory-picker-auto/src/index.at`（`PLUGIN_NAME`、`BACKEND_*`、`SURFACE_*`、`inject_services`、`apply_plugin`，复用 `launch_environment` 与幂等逆序 `dispose`）

## 验证结果
- `check-source 275`: PASS（`manifests=397 vendor=9 symbols=7`）
- `compare 275`: PASS（`vitest=19/19 auto_cases=3 traces=3 bin_sha256=dc701271452a1d94`）
- `unittest tests.test_dsh_275_host_directory_picker_auto`: **`Ran 4 tests in 987.596s — OK`**（5/5 变异严格击杀）
- 独立复审: 首轮 **`VERDICT: PASS`（0 阻塞项）**。

## 已知差距（详见 `probe.toml` / `index.toml` `[gaps]`）
- `canExecute`、`platform`、`env`、`delimiter`、`sep`、`launchEnvironment` 经 seam 显式注入。
- 同步挂载并经幂等手动 `dispose()` 逆序卸载（替代异步 `ctx.effect` 与 `entry.fiber.await()`）。
