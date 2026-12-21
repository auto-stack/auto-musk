# PLAN-074 交付报告 · `@deepseek-ai/dsh-commands`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-commands`（整包闭合 `4/4`；`scc_deferred_sources = []`；解锁 64 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/074-dsh-commands.md) · [复审](../reviews/074-dsh-commands.md) · [index](../../upstream/maps/packages/interaction/commands/src/index.toml) / [brand](../../upstream/maps/packages/interaction/commands/src/brand.toml) / [builtin](../../upstream/maps/packages/interaction/commands/src/builtin.toml) / [types](../../upstream/maps/packages/interaction/commands/src/types.toml)

## 交付内容

- `packages/interaction/commands/pac.at`：纯 Auto 包定义（`cosmokit`, `schemastery`, `cordis`, `util_crypto`, `dsh_typert_protocol`, `dsh_scope`, `dsh_session`, `dsh_attachment`）。
- `packages/interaction/commands/src/brand.at`：`CommandDefinitionId`、`CommandId`、`command_definition_id`、`command_id`。
- `packages/interaction/commands/src/builtin.at`：`BUILTINS`、`builtin_command_tokens`、`builtin_command_name`、`resolve_command`（精确名优先于中英文别名）。
- `packages/interaction/commands/src/types.at`：`CommandSubmitAttachment`、`CommandInputDescriptor`、`CommandResult`、`CommandExecution`、`CommandDescriptor`、`CommandSourceMap`、`CommandSource`。
- `packages/interaction/commands/src/index.at`：`parse_command`、`normalize_definition`、`normalize_result`、`with_abort`、`admit_command_attachments`、`CommandRuntime`（继承 `TypertRemoteService`，`@Remote` 标记 `list`/`execute`，作用域覆盖层与事务回滚、`command/run`+`command/done` 配对、`recordInput: false`、附件顺序准入与异常/取消隔离）。
- `packages/interaction/commands/tests/commands.spec.at`、`tools/dsh/probes/commands{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."074"]` + 3 `scc_peer_sources`）、4 份映射 TOML（`index.toml` 强制 `dsh_attachment.index`）、`tools/dsh/verify.py`（`PLAN_SPECS["074"]`, `expected_vitest_count=62`）、`tests/test_dsh_074_commands.py`。

## 验证结果（基线 `abbbffc`）

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 074` | PASS（`manifests=397`, `vendor=9`, `symbols=8`, `scc_deferred_sources=[]`） |
| `verify.py compare 074` | PASS（`vitest=62/62`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=612b4bafdb42becf`） |
| `ts-resolved-imports.json` | 覆盖全部 3 份运行时 `.ts`（`index.ts`, `brand.ts`, `builtin.ts`） |
| `tests/test_dsh_074_commands.py` | `3/3 OK`（`1594.231s`；含 2 负控 + 4 语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`238.121s`） |
| 跨计划回归（`073`/`072`/`071`/`027`） | 全部 PASS（`31/31`, `41/41`, `32/32`, `skip(probe)`；均 `traces=8`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` `prop_own_value`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 5`） |

## 排障记录

1. `builtin.toml` 初期包含引用 `builtin.spec.ts` 的 `[[tests]]`，因 `check-source` 对照主规格 `commands.spec.ts` 而移除该冗余映射（保留全部 3 项 `[[symbols]]` 与 `builtin.spec.ts` `test_path`）。
2. `verify.py` 初始预计 `49` 项，首跑 `vitest` 精确报告 `62/62` passed（`it.each` 展开），已同步锁定为 `62`。
3. Auto 侧修正：`Context.new()`、`AttachmentStore.ctor()` + 2 参 `ctx.reflect().provide("attachments", store.share())`、`gp(scope_a, "ctx")`、`ctx.events().on(JsVal.of_str("commands/change"), ...)`、`cmd_str_gt` 替代 `Str > Str`、`CommandRuntime.register` 读取 `this_arg.ctx`、以及按 TS `await` 顺序逐调用 `drain_microtasks()`。

## 后续遗留（非阻塞）

见[复审报告](../reviews/074-dsh-commands.md) `[N1]`–`[N5]`。
