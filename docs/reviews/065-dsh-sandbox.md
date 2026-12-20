# PLAN-065 独立复审报告 · `@deepseek-ai/dsh-sandbox`

- **复审结论**：`PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）
- **复审基线**：分支 `plan-065-dev` @ `5ee8418`（对比 `main` @ `0fa8675`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/sandbox/sandbox/src/{index,locales,roots,diagnostics,escalation}.at`（5/5 源文件）、`tests/sandbox.spec.at`、`upstream/dsh.lock`、5 份 `upstream/maps/packages/sandbox/sandbox/src/*.toml`、`tools/dsh/probes/sandbox{,-types}.ts`、`tools/dsh/verify.py`、`tests/test_dsh_065_sandbox.py`
- **独立复审会话**：`2ceebc10-bc58-4946-8271-999c8c7a55dc`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价（5/5 源文件 vs `9c2670d3`）**：
   - `locales.at`：全部 8 语言（`en`, `zh`, `ja`, `es`, `fr`, `de`, `ru`, `pt`）逐字节 UTF-8 一致（含全角冒号 `：`、法语冒号前空格、德语 `-Berechtigungen`、俄语西里尔字符及葡语变音符）。
   - `roots.at`：`SandboxInvalidRootError`（`name`, `code="SANDBOX_INVALID_ROOT"`, `JSON.stringify(path)` 消息, `HarnessError` 原型）、`canonicalPath` 回退、`workspaceWritableRoots`（`read-only` → `[]`、逐次复检、符号链接拒绝、Win32 大小写与分隔符不敏感并保留物理大小写、去重）及 `writableRoots`（工作区 + 额外目录 + `/tmp` + `tmpdir()`）。VFS 与 Win32 符号链接排除边界已诚实写入 `roots.toml` `[gaps]`。
   - `diagnostics.at`：`isRunnerSpawnFailure`（可用工作目录、`EACCES`/`ENOENT`、精确 `path`/`syscall` 归因、`null`/`undefined`/非对象守卫）、`classifyRunnerFailure`（`null`/`0` 退出码、`/\r?\n/` 分行、`allowedExitCodes`、大小写不敏感精确 `informationalLines`、非空 `fatalSignatures`、保留原始大小写 `{ detail }`）及 `matchesSignature`。
   - `escalation.at`：`SANDBOX_ESCALATION_ERROR_CODES`、`WIDER_MODES`、`ESCALATION_TARGETS`、`SandboxEscalationError`、`validateEscalationArgs`、三组模型提示文案（含 U+2014 `—`）与 `approveEscalation`（同级短路、严格扩权检查、缺审批服务/缺 agent 区分消息、条件 `signal` 键、8 语言 `displayReason`、`allowed-once`/`rejected`/`cancelled` 配合 `signal.throwIfAborted()`/`unavailable`/`assert_never`、同步抛错转 rejected Promise）。
   - `index.at`：桶重导出、`SANDBOX_UNAVAILABLE`、`SANDBOX_PREPARATION_ERROR_CODES`、`SandboxUnavailableError`、`SandboxPreparationError`（`has_own("cause")` 保留显式 `{ cause: undefined }`）与 `SandboxProvider` Cordis `Service` 子类（`'sandbox'`，`ctx.reflect._root_id`，零 `fiber.root_id`）。
2. **纯净度与仓库约定**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `fiber.root_id`、零 `tools/dsh/__pycache__/`；全部跨包导入仅经 `<pkg>.index.*`；`EscCb`/`SbCb`/`IrCtorCb` 均仅 2 字段；全部 `TAG_*` 常量对齐 `vendor/cosmokit/src/misc.at:5-20`；全部 18 个新增/修改文件 LF-only（`0` CRLF）。
3. **验证证据**：
   - `upstream/dsh.lock` 全部 5 份源码 blob 与 4 份 spec blob 均与 `9c2670d3` 精确匹配。
   - `cmp065_r7/compare-receipt.json`：`vitest=53/53`（`total=54`, `pending=1` 为 Win32 `EPERM` 符号链接排除，双端探针 `case_4_v04_diagnostics_and_roots` 以临时 junction 与内存 VFS 符号链接实时覆盖）、`type_probe=0`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`，全部 5 个运行时源文件均在 `ts_resolved_imports` 中解析。
   - `tools/dsh/probes/sandbox.ts` 安全清理：先 `unlinkSync(alias)` 再 `rmSync(root, { recursive: true, force: true })`。
   - `test_dsh_065_sandbox.py`：`3/3 OK`（936.610s，含 2 项负控 + 4 项语义变异）。
   - `test_dsh_011_verify_contract.py`：`4/4 OK`（168.637s）。
   - 跨计划回归：`064`/`063`/`062`/`061`/`060`/`048`/`036`/`027` 全部 PASS。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（6 项）

- **[N1]** `docs/plans/065-dsh-sandbox.md:30` 原验收门槛文本写 `pending=0`，与第 25 行及 `cmp065_r7/compare-receipt.json`（Win32 `pending=1`）不一致；归档时修正为 `pending=1 (win32) / 0 (POSIX)`。
- **[N2]** 预存 scratch 文件 `src065_r4/source-check.json` 为第 7 轮修改前的旧哈希；`test_dsh_065_sandbox.py` 与合入后复验均重新执行 `check-source`，交付报告仅引用最终基线与合入后复验结果。
- **[N3]** `roots.at` `sb_resolve_physical_inner` 在展开符号链接前先执行词法归一化，且假定符号链接目标为绝对路径；内存 VFS 边界已记录在 `roots.toml` `[gaps]`。
- **[N4]** 少数非契约边缘输入（`validate_escalation_args` 收到非字符串 `justification` 如 `null`；`dg_to_lower`/`sb_to_lower_ascii` 仅覆盖 ASCII `A-Z`；`is_runner_spawn_failure` 拒绝数组等非 `TAG_OBJECT` 值）；强类型与全部上游单测不受影响。
- **[N5]** `escalation.at:319-322` 对 `requestedMode`/`effectiveMode`/`justification`/`subject` 直接调用 `.as_str()`（假设强类型 `EscalationRequest` 字段均为字符串）。
- **[N6]** peer 映射 `{roots,diagnostics,escalation}.toml` 的 `test_path`/`test_blob` 指向主叶子 `vocabulary.spec.ts` 而非各自单测文件（校验器硬约束）；`verify.py` 的 `extra_upstream_specs` 已实际运行全部 4 份单测（54 项）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 6
```
