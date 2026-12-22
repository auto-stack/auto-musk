# PLAN-082: `@deepseek-ai/dsh-subprocess`（子进程服务接缝、错误分类、环境净化与控制通道）

- 状态：实施中
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`4/4`（`packages/subprocess/subprocess/src/{types,error,control,index}.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-002`, `PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-076`

## 范围

1. `packages/subprocess/subprocess/pac.at`：纯 Auto 包 `dsh_subprocess`，依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_error`、`dsh_http_proxy`（零 `.rs`、零 `extern "C"`）。
2. `packages/subprocess/subprocess/src/{types,error,control,index}.at`：
   - `DSH_ENV_PREFIX = "DSH_"`
   - `SUBPROCESS_ERROR_CODES`（7 码闭集）、`SubprocessError`、`SubprocessExecutableNotFoundError`、`subprocess_spawn_failure`
   - `SUBPROCESS_CONTROL_FD = 7`、`SUBPROCESS_CONTROL_ENV = "DSH_SUBPROCESS_CONTROL"`、`open_inherited_control_channel`（可注入宿主 `fd-7` 与 `sp_env_*` 接缝，记录于 `control.toml` `[gaps]`）
   - `SENSITIVE_ENV_PATTERN_SOURCE`、`is_sensitive_env_name`、`scrubbed_parent_env`（大小写不敏感剔除凭据与 `DSH_*`，并叠加 `dsh_http_proxy.index.proxy_environment_for_child()`）
   - `SubprocessRuntime`（`Service('subprocess')` 抽象基类）
3. `packages/subprocess/subprocess/tests/subprocess.spec.at`、`tools/dsh/probes/subprocess{,-types}.ts`、`upstream/maps/packages/subprocess/subprocess/src/*.toml`、`tests/test_dsh_082_subprocess.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `082`。
