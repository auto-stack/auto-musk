# PLAN-066 交付报告 · `@deepseek-ai/dsh-fs`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-fs`（整包闭合 `3/3`；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/066-dsh-fs.md) · [复审](../reviews/066-dsh-fs.md) · [index 映射](../../upstream/maps/packages/fs/fs/src/index.toml) · [types 映射](../../upstream/maps/packages/fs/fs/src/types.toml) · [errno 映射](../../upstream/maps/packages/fs/fs/src/errno.toml)

## 交付内容

- `packages/fs/fs/pac.at`：纯 Auto 包定义，复用 `cosmokit`、`schemastery`、`cordis`、`dsh_brand`、`dsh_error`、`dsh_timeout`、`util_values`、`util_crypto`、`dsh_typert_protocol`、`dsh_llm`、`dsh_fs_patch`、`dsh_sandbox`。
- `packages/fs/fs/src/types.at`：`fs_target_key`、`fs_version`、`fs_error_codes`（16 项）、`FsError`（继承 `js_harness_error_proto()`，保留自有 `cause`）与 `is_fs_error`。
- `packages/fs/fs/src/errno.at`：`fs_error_from_errno`（严格守卫序 + 精确错误码映射 + `cause` 链）。
- `packages/fs/fs/src/index.at`：桶重导出与 `FileSystem` Cordis `Service` 子类（`ctx.fs`、`watch` 同步 `throwIfAborted` + rejected `FS_IO_ERROR`、`sandboxMode`、`processPathFromHostPath`）。
- `packages/fs/fs/tests/fs.spec.at`、`tools/dsh/probes/fs{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`、3 份 `upstream/maps/packages/fs/fs/src/*.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["066"]`）、`tests/test_dsh_066_fs.py`。
- 适配新版 `auto.exe`（`2026-12-21 02:49:14`）借用 `Str` 参数与严格 use-after-move 检查的 4 处跨包最小机械修复：`packages/llm/llm/src/attribution.at:124`、`packages/sandbox/sandbox/src/roots.at:569`、`packages/core/tools/src/index.at:323`、`packages/core/session/src/tool_history.at:117,135`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 066` | PASS（`manifests=397`, `vendor=9`, `symbols=6`, `scc_deferred_sources=[]`） |
| `verify.py compare 066`（基线 `4de31fc`） | PASS（`vitest=24/24`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=4f291f357394a683`） |
| `tests/test_dsh_066_fs.py` | `3/3 OK`（824.514s；含 2 项负控 + 4 项语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（181.711s） |
| 跨计划回归（`065`/`064`/`062`/`058`/`050`/`048`/`046`/`036`/`027`） | 全部 PASS（`53/53`, `11/11`, `147/147`, `208/208`, `41/41`, `139/139`, `50/50`, `102/102`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 6`） |

## 排障记录

1. `upstream/maps/packages/fs/fs/src/index.toml` 初版误含 Auto 辅助函数 `js_file_system_ctor`，移除后 `check-source 066` 通过。
2. `fs.spec.at:439` `!gp(r2, "ok").as_bool()` 触发优先级解析，改绑 `var ok2 = gp(r2, "ok").as_bool()`。
3. 新版 `auto.exe`（`2026-12-21 02:49:14`）暴露 4 处既有包的借用 `Str` 参数 `.push(param.move)` 与 `attribution.at:124` 真实 use-after-move，均已做最小等价修复并通过对应全部回归（`065`/`064`/`058`/`050`/`046`）。

## 后续遗留（非阻塞）

见[复审报告](../reviews/066-dsh-fs.md) `[N1]`–`[N6]`。
