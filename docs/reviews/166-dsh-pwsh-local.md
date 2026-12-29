# PLAN-166 独立复审 · `@deepseek-ai/dsh-pwsh-local`

- **Verdict**: `PASS`（复审轮 2，`blocking_findings: 0`）
- **Reviewed commit**: `ec4c995`（`plan-166-dev`，首轮阻断提交 `9e81a85`）
- **Upstream anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **Reviewer**: `PLAN-166 Independent Reviewer`（`d5855aa8-76f4-47b5-8118-ad0144cbb8d0`，只读）

## 首轮阻断问题与修复确认（4/4 已闭环）

1. **`pwshPath` getter**（`packages/shell/pwsh-local/src/index.at:874-907,947`）：已注册真实 `register_getter_backing(JsKey.str("_resolvedPwshPath"), 0)`，移除非上游 `getPwshPath`，并在 `PwshLocalExecutor.create` 用 `create_proxy(base, PwlProxyHandler { pad: 0 })` 拦截 `"pwshPath"` 动态求值与缓存。`pwshBefore`/`pwshAfter` 双端轨迹已验证。
2. **`argvOrPrepare` 同步抛错**（`packages/shell/pwsh-local/src/index.at:567-585,668-671`）：`prep_threw` 将 `prep_err` 传入 `pwl_settle_prep_err(pst, prep_err)` 保留原始错误。`syncPrepMsg` 双端轨迹已验证。
3. **`executeArgv` abort 竞态**（`packages/shell/pwsh-local/src/index.at:555-585,630-710`）：使用 `promise_with_resolvers()`、`settled` 单次结算守卫、`sig.addEventListener("abort", abort_cb, { once: true })` 与 `removeEventListener` 清理对齐上游 `Promise.race`。`racePrepMsg` 双端轨迹已验证。
4. **移除 `str_to_utf16` 传递依赖**（`packages/shell/pwsh-local/src/index.at:225-270,727`）：移除 `or_encode_utf8`/`or_decode_utf8`，改用纯 Auto `pwl_utf8_byte_len` 与 `pwl_slice_utf8_bytes`（基于 `a2x-rust` 标量 `s.len()` 遍历，中段切片发射 `byte_pos + step - from_byte` 个 `U+FFFD`）。已与 Node `Buffer.from(..., 'utf8').subarray(...)` 在 `"boom-错误-é"` 偏移 `58..68` 逐项核验一致（`obsNext: 68`，`obsSliceText: "错误-é"`）。

## 非阻断项（3 项）

1. `resolve.at:33` 与 `dsh_pwsh_local.spec.at:202` 中 `pwl_cp_utf8_len`/`sp_cp_utf8_len` 已无引用，后续清理可移除。
2. `index.at:704` 的 `prep_ok` 若 `pwl_finish_exec` 同步抛错，可包 `try/catch` 转发到 `dfr.reject`。
3. 宿主环境边界：`workdir` 默认 `"."`（非 `process.cwd()`），`pwl_get_pwsh_path`/`create` 传空 env 与 `"win32"`，`pwl_err_detail` 仅处理 string/Error/custom-`toString`，`pwl_resolve_spec` 判 `TAG_UNDEF` 而非 `??`，`pwl_join_win` 未做 `.`/`..` 规范化。

## 验证摘要

- `compare 166`: PASS（`vitest=46/46 auto_cases=3 traces=6 bin_sha256=d8559824b36f6608`；win32 上 `pending=2` 为上游 POSIX skip 与 `symlinkSync` `EPERM` 排除项）。
- `tests.test_dsh_166_pwsh_local`: **`4/4 OK`**（`1786.414s`，5/5 变异全部被 `"TS vs Auto divergence"` 击杀）。
- 纯洁性：零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`/`str_to_utf16`/`or_encode_utf8`/`or_decode_utf8`。
