# 独立复审报告 — PLAN-183 (`@deepseek-ai/dsh-bash-local`，1/1 完整包闭合)

- **计划**: `PLAN-183`（`index.ts`，**1/1 完整包闭合**）+ 前置修复 `12ae0fd`（`packages/shell/shell/src/index.at`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **复审对象**: `D:/autostack/.wt/musk-183/auto-musk`（`12ae0fd`、`4f2817b`）
- **独立复审代理**: `4a52ec2d-2409-4e60-bb75-653f5eccc905`（只读，未执行构建或编辑）
- **最终结论**: **`VERDICT: PASS`（0 blocking）**

## 核验要点

- **`12ae0fd` (`packages/shell/shell/src/index.at`)**: 统一 `js_shell_executor_proto()` 返回 `sh_gp(js_shell_executor_ctor(), "prototype")`，将 `sandboxMode` getter 直接安装于 `Service.define_subclass` 创建的 `ctor_proto` 上，消除独立原型对象导致的 `instanceof ShellExecutor` 失真。回归 `compare 083`（`7/7`）与 `compare 166`（`46/46`）均 PASS。
- **`4f2817b` (`packages/shell/bash-local/src/index.at`)**: 与锚点 `9c2670d3` 的 `index.ts`（`373c7397`）逐项对齐：`ENV_OVERRIDES`（`NO_COLOR`/`TERM: "dumb"`/`PAGER`/`GIT_PAGER`）、`Config` 默认值与 `.volatile()`、`assertServiceableBashConfig`、`resolve`、`spawnSpec`（`ENV_OVERRIDES < env < dshEnv`）、`execute`（`["bash", "-c", command]`）、`executeArgv`（截止时间、准备取消、同步/异步 spawn 错误收敛、`providerFailure` 单次消费与字节切片、换行合并、`kill()` 幂等、`result()` 缓存与拒绝传播、`onProcessDone`）及原型链 `LocalBashExecutor -> ShellExecutor -> Service`。
- **首轮澄清**: 复审首轮曾误读上游工作区 HEAD 中锚点之后新增的 `program` / `program.spec.ts`，经以 `git ls-tree`/`git show 9c2670d3...` 复核确认该 commit 不存在 `program`/`ShellProgram`，已撤回阻塞项。
- **映射、隔离与门控**: `index.toml` 的 blob hash 与 `[gaps]`（`default_cwd`）核验准确；`upstream/dsh.lock` 与 `tools/dsh/verify.py` 中 `"183"` 严格位于 `"201"` 之前；`win32` Vitest 门控对齐 `PLAN-082` 与上游 `vitest.config.ts` 的 `windowsUnsupportedPackages`（`expected_vitest_count=0` / 非 `win32` 为 `36`）。
- **验证证据**: `check-source 183 PASS`（`symbols=5`）、`compare 183 PASS`（`vitest=skip(probe)`, `auto_cases=3`, `traces=6`, `bin_sha256=2f5f85d1fadfbb3b`）、`compare 083 PASS`（`7/7`）、`compare 166 PASS`（`46/46`）、`tests.test_dsh_183_bash_local` `4/4 OK`（`1217.589s`，5/5 变异击杀）。

## 非阻塞备注

- 非函数 `argvOrPrepare` 下 `collected` 缺失时为同步抛错（TS `async` 为拒绝 Promise）；`lbe_resolve_spec` 仅判断 `TAG_UNDEF`（未合并 `TAG_NULL`）；`lbe_err_detail` 对非字符串原始值回退为 `"unprintable provider failure"`；`lbe_slice_utf8_bytes` 切分多字节码点时输出 `rem` 个 U+FFFD；`svc_ctor` 与 `ShCb` 读取 `_root_id` 的位置不一致。
