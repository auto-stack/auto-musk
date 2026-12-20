# PLAN-065 交付报告 · `@deepseek-ai/dsh-sandbox`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-sandbox`（整包闭合 `5/5`；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/065-dsh-sandbox.md) · [复审](../reviews/065-dsh-sandbox.md) · [index 映射](../../upstream/maps/packages/sandbox/sandbox/src/index.toml) · [roots 映射](../../upstream/maps/packages/sandbox/sandbox/src/roots.toml) · [diagnostics 映射](../../upstream/maps/packages/sandbox/sandbox/src/diagnostics.toml) · [escalation 映射](../../upstream/maps/packages/sandbox/sandbox/src/escalation.toml) · [locales 映射](../../upstream/maps/packages/sandbox/sandbox/src/locales.toml)

## 交付内容

- `packages/sandbox/sandbox/pac.at`：纯 Auto 包定义，复用 `cosmokit`、`schemastery`、`cordis`、`dsh_brand`、`dsh_error`、`dsh_timeout`、`util_values`、`util_crypto`、`dsh_typert_protocol`、`dsh_llm`。
- `packages/sandbox/sandbox/src/locales.at`：8 语言（`en`/`zh`/`ja`/`es`/`fr`/`de`/`ru`/`pt`）升级审批文案与 `escalation_display_reason()`（逐字节 UTF-8 对齐上游 `0de27911`）。
- `packages/sandbox/sandbox/src/roots.at`：`SandboxInvalidRootError`、`canonical_path`、`workspace_writable_roots`、`writable_roots` 与纯 Auto 可注入内存 VFS `sandbox_fs_*`。
- `packages/sandbox/sandbox/src/diagnostics.at`：`is_runner_spawn_failure`、`classify_runner_failure`、`matches_signature`。
- `packages/sandbox/sandbox/src/escalation.at`：`SANDBOX_ESCALATION_ERROR_CODES`、`WIDER_MODES`、`ESCALATION_TARGETS`、`SandboxEscalationError`、`validate_escalation_args`、`sandbox_denial_marker`、`escalation_hint_marker`、`sandbox_permissions_description`、`approve_escalation`。
- `packages/sandbox/sandbox/src/index.at`：桶重导出、`SANDBOX_UNAVAILABLE`、`SANDBOX_PREPARATION_ERROR_CODES`、`SandboxUnavailableError`、`SandboxPreparationError` 与 `SandboxProvider` Cordis `Service` 子类（`ctx.sandbox`）。
- `packages/sandbox/sandbox/tests/sandbox.spec.at`、`tools/dsh/probes/sandbox{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`、5 份 `upstream/maps/packages/sandbox/sandbox/src/*.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["065"]`）、`tests/test_dsh_065_sandbox.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 065` | PASS（`manifests=397`, `vendor=9`, `symbols=22`, `scc_deferred_sources=[]`） |
| `verify.py compare 065`（基线 `5ee8418`） | PASS（`vitest=53/53`, `pending=1` Win32 `EPERM` 排除, `total=54`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=fd3045016254431f`） |
| `tests/test_dsh_065_sandbox.py` | `3/3 OK`（936.610s；含 2 项负控 + 4 项语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（168.637s） |
| 跨计划回归（`064`/`063`/`062`/`061`/`060`/`048`/`036`/`027`） | 全部 PASS（`11/11`, `3/3`, `147/147`, `46/46`, `479/479`, `139/139`, `102/102`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 6`） |

## 排障记录

1. 初版 `.toml` 映射未使用 `auto-musk.symbol-map/v1` schema 及 peer `test_path`/`test_blob`/`probe_path` 字段，修正后 `check-source 065` 通过。
2. Win32 主机运行 `roots.spec.ts` 中 `symlinkSync(extra, alias, 'dir')` 触发 `EPERM`；遵循 `PLAN-035`/`PLAN-040` 先例经 `vitest_exclude_names` 排除该单条用例（`53/54` passed、`1` pending），同时在 `tools/dsh/probes/sandbox.ts` 以临时目录 `junction`（`finally` 中先 `unlinkSync(alias)` 再删临时根目录）及 Auto 内存 VFS 符号链接实时覆盖去重与别名拒绝语义。
3. Auto 端修复 3 处编译器规则：`sandbox.spec.at` 中保留字 `alias` → `sym_alias`；`diagnostics.at` 中 4 处表达式 `.move` → 先绑定具名局部变量再 `.move`；`roots.at` 中全局 `Str` 变量 `_sb_tmpdir` 改用单元素 `List<Str>` 盒 `_sb_tmpdir_box`（规避 A2R `str_as_str`）。

## 后续遗留（非阻塞）

见[复审报告](../reviews/065-dsh-sandbox.md) `[N1]`–`[N6]`（`[N1]` 已在本收尾提交中于归档计划内修正）。
