# PLAN-082 独立复审报告：`@deepseek-ai/dsh-subprocess`

- 审查轮次：R1
- 结论：**`VERDICT: PASS`**
- `blocking_findings`: `0`
- `non_blocking_findings`: `4`
- 审查对象：`plan-082-dev` @ `ed42ce78d7ea7715654846bf96bd3a8c68da7f6d`（基线 `main` @ `b3f67ea`）
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 审查代理：`self`（只读独立审查，会话 `416f5466-02b6-4387-9da7-ffaea6cf606b`）

## 1. 纯 Auto 与工程卫生（PASS）

- `git diff main...ed42ce7 --name-only`：严格 16 个 `PLAN-082` 文件。
- 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `__pycache__`、全部 16 文件 LF-only（`crlf=0`）、`wt-guard.ps1` 输出 `clean`。
- 跨包 `use` 仅经 `<pkg>.index.*` barrel（含 `dsh_http_proxy.index.proxy_environment_for_child` 与 `dsh_error.index.*`）。
- `JsCallable`：`SpRtCb` 与 `StubCb` 均严格 2 字段（`op` / `state`）。
- `TAG_*` 常量与 `vendor/cosmokit/src/misc.at:5-20` 逐项一致。

## 2. 上游语义与平台排除核验（PASS）

- `types.at`：`DSH_ENV_PREFIX = "DSH_"`。
- `error.at`：7 码闭集 `SUBPROCESS_ERROR_CODES`、`SubprocessError`、`SubprocessExecutableNotFoundError`、`subprocess_spawn_failure`（`ENOENT` → `SUBPROCESS_SPAWN_NOT_FOUND`，其余字符串 errno → `SUBPROCESS_SPAWN_FAILED`，保留 `cause`，非 `Error` / `HarnessError` / 非字符串 `code` 原样返回）。
- `control.at`：`SUBPROCESS_CONTROL_FD = 7`、`SUBPROCESS_CONTROL_ENV = "DSH_SUBPROCESS_CONTROL"`、`open_inherited_control_channel` 无条件先删标记再校验 `"pipe"`，宿主 `node:net` `Socket({ fd: 7 })` 与 `process.env` 接缝已记录于 `control.toml` `[gaps]`。
- `index.at`：`SENSITIVE_ENV_PATTERN_SOURCE`、`is_sensitive_env_name`、`scrubbed_parent_env`（大小写不敏感剔除凭据与 `DSH_*`，叠加 `proxy_environment_for_child()` 并删除 `undefined` 键）、`SubprocessRuntime`（`Service('subprocess')`）。
- `vitest.config.ts:48`（`windowsUnsupportedTests`）在 `process.platform === 'win32'` 时显式排除 `'packages/subprocess/subprocess/tests/**/*.spec.ts'`；故 `win32` 记为 `vitest=skip(probe)`，非 Windows 保留完整 `16/16`（`service` 3 + `control` 3 + `egress` 5 + `error` 5）。

## 3. 非阻塞发现（4 项）

1. `tests/test_dsh_082_subprocess.py:99`：注释写 `vitest.config.ts:43`，实际 `'packages/subprocess/subprocess/tests/**/*.spec.ts'` 位于 `vitest.config.ts:48`。
2. `packages/subprocess/subprocess/src/error.at:10,11,13`：3 处未使用导入（`JsCallable`、`new_error_with_stack`、`register_js_function`）。
3. `upstream/maps/packages/subprocess/subprocess/src/index.toml:41-55`：`case_1` / `case_3` 的 `[[tests]]` 上游标签挂载在 `service.spec.ts` 条目下（实际分别对应 `error.spec.ts` 与 `control.spec.ts`）。
4. `packages/subprocess/subprocess/src/error.at:48-70,176-182`：`spe_json_quote` 未转义其余控制字符，`options.has_own(kc)` 仅检查自有属性。

## 4. 独立复验回执

- `check-source 082`：`PASS`（`manifests=397, vendor=9, symbols=11, scc_deferred_sources=[]`）
- `compare 082`：`PASS`（`vitest=null` / `skip(probe)` on `win32`, `type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0, binary_sha256=8f9b6abe05e5de688c499c5522d2a5fb95f4adcba4f819af0d150e5eb9aaadf9`）
- `ts-resolved-imports.json`：含全部 4 份上游运行时 `.ts`（`index.ts`, `types.ts`, `error.ts`, `control.ts`）。
