# PLAN-168 独立复审报告：`@deepseek-ai/dsh-pwsh-sandbox`

- **Reviewed Commit**: `a3941618ff6dd0371a1b359aa8a35eb9f08b0314` (`plan-168-dev`)
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`c876fd8a-448d-4022-95da-97585fc9dc0f`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 检查项与结论
1. **上游锚点与 Blob 一致性**：
   - `packages/shell/pwsh-sandbox/src/helpers.ts` (`963d769390e46d3fa6315ab5ee79c6b626ea9a5f`) 与 lock/map 一致。
   - `packages/shell/pwsh-sandbox/src/index.ts` (`c1cbb7626f5c43cec250693d1fc8224eead323d3`) 与 lock/map 一致。
   - `packages/shell/pwsh-sandbox/package.json` (`1bf446da7f4e7abb0acc0564017d4a63486a4e1d`) 与 `tests/sandbox.spec.ts` (`b7a41e20623c55122d25b1db24d82b673d8aa8f9`) 与 lock/map 一致。
   - `depends_on = ["027", "065", "067", "083", "166"]` 精确解析。
2. **源码与委托等价性**：
   - `helpers.at` 复用 `dsh_sandbox.index` 诊断实现（零重复、零漂移），并补充 `classify_denial` 与 `sandbox_fs_*` VFS 测试钩子。
   - `index.at` 完整对齐 `SandboxPwshExecutor`（`inject`、`Config`、`sandboxMode`、`pwshPath` 动态解析、`_factsBox`、`resolve`、`danger-full-access` 旁路、`executeArgv` prepare/onStarted、原地记忆化 `decorateResult`、`runnerFailure` 优先于 `denial`、abort 优先于 `SandboxUnavailableError`、`onProcessDone` 按 handle 身份取删 facts 且 `runnerFailed=false` 时省略键）。
   - `Str.len()` 审计：无字节/标量混淆；无未守卫 `.as_str()` 陷阱。
3. **元数据、纯净度与验证证据**：
   - `PLAN_SPECS["168"]`、`[leaves."168"]` 均严格位于 `"201"` 之前。
   - 0 `.rs`、0 CRLF、0 禁用 token、外部导入仅走 `*.index.*` barrel。
   - 验证记录：`check-source PASS plan=168 manifests=397 vendor=9 symbols=7`，`compare PASS plan=168 vitest=29/29 auto_cases=3 traces=6 bin_sha256=bd4a6ced268add37`，`unittest` `4/4 OK`（5/5 变异全部被 `"TS vs Auto divergence"` 击杀）。

## 非阻塞备注
1. `index.at:301` `pol.tag() == TAG_UNDEF` 未覆盖显式 `null`（类型定义 `request.sandboxPolicy` 为 optional，非 nullable）。
2. `index.at:202-216` `sbp_facts_find` 未被调用（后续清理可顺带移除）。
3. `index.at:290` `_root_id.as_int()` 未做 tag 守卫（与 `pwsh-local` 一致，在真实 Cordis `Context` 下安全）。
4. `index.at:165-185` `sbp_err_str` 对缺少 `message`/`toString` 的非 Error 对象回退 `"unknown error"`。
5. `dsh_sandbox/src/diagnostics.at` `dg_to_lower` 为 ASCII-only（继承自 `PLAN-065`）。
