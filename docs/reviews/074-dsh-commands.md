# PLAN-074 独立复审报告 · `@deepseek-ai/dsh-commands`

- **复审结论**：`PASS`（`blocking_findings: 0`, `non_blocking_findings: 5`）
- **复审基线**：分支 `plan-074-dev` @ `abbbffc01fdbaf1888ad1850a96567b2e561b617`（对比 `main` @ `937044b`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/interaction/commands/pac.at`、`src/{brand,builtin,types,index}.at`（4/4 源文件）、`tests/commands.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/interaction/commands/src/{brand,builtin,types,index}.toml`、`tools/dsh/probes/commands{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["074"]`）、`tests/test_dsh_074_commands.py`、`docs/plans/074-dsh-commands.md`
- **独立复审会话**：`8ad81a0f-d615-4bc4-a78d-fe3b1c794ac5`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价（4/4 源文件 vs `9c2670d3`）**：
   - `brand.at` ↔ `brand.ts`：`CommandDefinitionId`、`CommandId` 品牌构造器。
   - `builtin.at` ↔ `builtin.ts`：`BUILTINS`、`builtin_command_tokens`、`builtin_command_name`、`resolve_command`（精确 `name` 优先于中英文别名）。
   - `types.at` ↔ `types.ts`：`CommandSubmitAttachment`、`CommandInputDescriptor`、`CommandResult`、`CommandExecution`、`CommandDescriptor`、`CommandSourceMap`、`CommandSource`。
   - `index.at` ↔ `index.ts`：`parse_command`（字符扫描与 `rawInput` 精确保留）、`normalize_definition`（冻结并省略缺省可选字段与 `definitionId`）、`normalize_result`（拒 `-0`、安全整数校验、`SessionSeq`）、`with_abort`（双向移除 `abort` 监听、非 Error 拒绝包装保留 `cause`）、`admit_command_attachments`（去重文件回执解析、缺失报 `ATTACHMENT_NOT_FOUND`、图片批量调用 `admit_encoded_images` 并按原提交顺序重组）、`CommandRuntime`（继承 `TypertRemoteService`、`REMOTE_METHOD_DESCRIPTOR` 标记 `list`/`execute`、`create_scoped_layers` + `create_named_entries`、`register` 优先读取调用方 `this_arg.ctx`、`list` UTF-16 排序、`execute` 生命周期 `command/run`+`command/done` 与 `recordInput: false`、`AttachmentError` 收敛与非 `AttachmentError` 重抛、准入后中止检查、`settleThrown` 与 `notifyChange` 异常隔离）。
2. **纯净度与验证证据**：
   - 16 文件、`+3112`；零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 CRLF、`wt-guard: clean`、全部跨包 `use` 仅经 `<pkg>.index.*`、唯一 `JsCallable`（`CmdCb`）为 2 字段、`TAG_*` 逐项对齐 `vendor/cosmokit/src/misc.at:5-20`。
   - 7 份上游 blob 哈希全部直接核对一致；`p074_src/source-check.json`（`manifests=397`, `vendor=9`, `symbols=8`）、`p074_cmp/compare-receipt.json`（全部 `exits` `0`, `vitest=62/62`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `binary_sha256="612b4bafdb42becf7b0bbce819f9c9915fa47f1943a64835dc6330940e5028d6"`）、`ts-resolved-imports.json`（覆盖 `index.ts`, `brand.ts`, `builtin.ts`）。
   - `tests/test_dsh_074_commands.py`：`3/3 OK`（`1594.231s`，含 2 负控 + 4 语义变异）；`tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`238.121s`）；回归 `073` (`31/31`) / `072` (`41/41`) / `071` (`32/32`) / `027` (`skip(probe)`) 全绿。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（5 项）

- **[N1]** `packages/interaction/commands/src/index.at:1120-1122`：`execute()` 从 `rt_st.ctx_js` 读取 `attachments` 而非调用方代理 `this_arg.ctx`（标准宿主拓扑下 `attachments` 位于根上下文，无影响）。
- **[N2]** `packages/interaction/commands/src/index.at:164-218`：`cmd_render_thrown` 在 `Object.create(null)`、返回非字符串的自定义 `toString()`、循环数组、Symbol description 与函数文本等边缘输入上与 JS `String(value)` 存在细微差异。
- **[N3]** `packages/interaction/commands/src/index.at:137-162`：`cmd_is_error_instance` 保留原型 `name === "Error"` 启发式分支（真实 `Error` 子类已由 `target_id` 精确匹配）。
- **[N4]** `packages/interaction/commands/src/index.at:856-859,1178-1203`：`wa_on_reject` 可直接传 `err.share()` 省略临时 `opts`；`cmd_mark_remote_method` 因 `typert/protocol` 未导出 `mark` 而局部复刻描述符写入。
- **[N5]** `packages/interaction/commands/src/index.at:452-473,233-243`：`cmd_is_non_neg_safe_int` 对齐 `dsh_session/src/types.at:113-128` 惯例；`cmd_is_trimmed_empty` 沿用仓内 `s.char_at(i).to_codepoint()` 惯例并覆盖完整 ECMAScript 空白集。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 5
```
