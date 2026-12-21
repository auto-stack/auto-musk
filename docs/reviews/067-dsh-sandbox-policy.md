# PLAN-067 独立复审报告 · `@deepseek-ai/dsh-sandbox-policy`

- **复审结论**：`PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）
- **复审基线**：分支 `plan-067-dev` @ `5adf21ea932c4bb752e47f404bbe726876e54f4c`（对比 `main` @ `fa78f54`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/sandbox/sandbox-policy/pac.at`、`src/{index,session_mode}.at`（2/2 源文件）、`tests/sandbox_policy.spec.at`、`upstream/dsh.lock`、2 份 `upstream/maps/packages/sandbox/sandbox-policy/src/*.toml`、`tools/dsh/probes/sandbox-policy{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["067"]`）、`tests/test_dsh_067_sandbox_policy.py`、`docs/plans/067-dsh-sandbox-policy.md`
- **独立复审会话**：`fff993b2-d644-4a1e-bdb9-6557f43b376a`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价（2/2 源文件 vs `9c2670d3`）**：
   - `session_mode.at`：`sandbox_modes()` 返回 `['read-only', 'workspace-write', 'danger-full-access']`；`set_sandbox_mode(session, mode)` 向 `session.append('sandbox/mode', { mode })` 追加一条事件。
   - `index.at`：忠实移植 `SandboxPolicyService`、`resolveAdditionalWritableRoots`（校验/去重/`freeze`）、`renderPolicyContext`（`read-only` / `workspace-write` 含 Windows 提示 / `danger-full-access` 逐字节一致）、`sandboxMode` 会话投影（`stateSchema`/`init`/`apply`）、`systemPrompt` `sandbox:policy` 上下文排序与无 `agent` 时返回 `''`、`registerWritableRoot` 调用方 `ctx.effect` 归属与独立释放（`proxy_get(this_arg, "ctx")` + `Service.construct`）、`SandboxInvalidRootError` 与 `Config` Schemastery `~standard.validate`（对接 Cordis `fiber_resolve_config` 自动校验并拒绝 `{ mode: 'yolo' }`）。
2. **纯净度与卫生**：
   - 零 `.rs`、零 `use.rs`、零 `extern "C"`（仅计划文档文字说明及负向断言）、零 `prop_own_value`、零 `fiber.root_id`、零 CRLF、`wt-guard.ps1` `clean`、全部跨包 `use` 导入仅经 `<pkg>.index.*`、`SpCb`/`SpecCb` 均仅 2 字段、具名 `TAG_*` 常量对齐 `vendor/cosmokit/src/misc.at:5-20`、`dsh-agent` 未被修改。
3. **验证证据**：
   - 独立复跑 `check-source 067`：`PASS`（`manifests=397`, `vendor=9`, `symbols=3`, `scc_deferred_sources=[]`）。
   - `p067_cmp/compare-receipt.json`：全部 `exits` 为 `0`；`vitest=29/29`（`pending=1`：`preserves symlink-sensitive session cwd for its enforcing provider` Win32 `skipIf`，`total=30`）、`type_probe=0`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`a2r_dispatches=1`、`legacy_dispatches=0`、`bin_sha256=216d706236b51030`、`ts-resolved-imports.json` 覆盖 `index.ts` 与 `session-mode.ts`。
   - `tests/test_dsh_067_sandbox_policy.py`：`3/3 OK`（1079.833s；含 2 项负控 + 4 项语义变异）；`tests/test_dsh_011_verify_contract.py`：`4/4 OK`（179.811s）。
   - 跨计划回归 `066`/`065`/`064`/`053`/`052`/`049`/`048`/`027` 全部 `PASS`（`24/24`, `53/54`, `11/11`, `81/81`, `475/475`, `87/87`, `139/139`, `skip(probe)`）。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（6 项）

- **[N1]** `packages/sandbox/sandbox-policy/src/index.at:165-170`：`resolve_additional_writable_roots` 对 `null` 或非数组输入返回 `undefined`（上游 `roots.length` 对 `null` 抛 `TypeError`；正常加载路径由 `Config` Schema 校验保护）。
- **[N2]** `packages/sandbox/sandbox-policy/src/index.at:221`：不可达模式错误消息直接拼接 `mode`（非字符串时为 `""`），未按 JS `String(mode)` 格式化。
- **[N3]** `packages/sandbox/sandbox-policy/src/index.at:280-290` / `549`：`regs` 以 `session.container_id()` 在普通数组中追踪活跃会话而非 `WeakMap<Session, ...>`（不持有 `Session` 强引用，且 `resumed` 实例按 `cid` 正确隔离；仅未显式释放的 `cid` 记录会保留至释放）。
- **[N4]** `packages/sandbox/sandbox-policy/src/index.at:128-146`：`sp_is_absolute` 无条件接受 POSIX `/` 与 Win32 `\`/盘符绝对路径，而非按宿主 OS 区分；已记录于 `upstream/maps/packages/sandbox/sandbox-policy/src/index.toml:38`。
- **[N5]** `packages/sandbox/sandbox-policy/src/session_mode.at:25-27` 与 `packages/sandbox/sandbox-policy/src/index.at:471`：轻量空值守卫（`set_sandbox_mode` 在 `undefined`/`null` 会话下静默返回；`context_text` 在 `null` 与 `undefined` 会话下均返回 `''`）。
- **[N6]** `packages/sandbox/sandbox-policy/src/index.at:489-493`：`config_validate` 仅上报首条校验问题 `sr.issue_message(0)` / `sr.issue_path_ref(0)`，未在多字段同时失效时遍历全部问题。

*(注：`sp_has_nul` 在 `index.at:116-126` 以 `0..s.len()` + `char_at(i)` 遍历，适用于 ASCII/NUL 检测；后续若接入多字节 UTF-8 路径可再复核。)*

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 6
```
