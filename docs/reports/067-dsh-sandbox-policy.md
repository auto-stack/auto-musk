# PLAN-067 交付报告 · `@deepseek-ai/dsh-sandbox-policy`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-sandbox-policy`（整包闭合 `2/2`；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/067-dsh-sandbox-policy.md) · [复审](../reviews/067-dsh-sandbox-policy.md) · [index 映射](../../upstream/maps/packages/sandbox/sandbox-policy/src/index.toml) · [session-mode 映射](../../upstream/maps/packages/sandbox/sandbox-policy/src/session-mode.toml)

## 交付内容

- `packages/sandbox/sandbox-policy/pac.at`：纯 Auto 包定义，复用 `cosmokit`、`schemastery`、`cordis`、`dsh_brand`、`dsh_error`、`dsh_timeout`、`util_values`、`util_crypto`、`dsh_typert_protocol`、`dsh_llm`、`dsh_scope`、`dsh_session`、`dsh_session_projection`、`dsh_system_prompt`、`dsh_sandbox`。
- `packages/sandbox/sandbox-policy/src/session_mode.at`：`sandbox_modes` 与 `set_sandbox_mode`（追加 `sandbox/mode` 事件）。
- `packages/sandbox/sandbox-policy/src/index.at`：`SandboxPolicyService`（Cordis `Service('sandboxPolicy')`）、`sandbox_policy_set_cwd`、`resolve_additional_writable_roots`（校验/去重/`freeze`）、`render_policy_context`（三模式逐字节对齐含 Windows 提示）、`sandbox_policy_config_schema`（使用 `schemastery.index.{schema_const, schema_string, schema_array, schema_union, schema_object}` 并挂接 `~standard.validate` 对接 Cordis `fiber_resolve_config`）、`sandboxMode` 会话投影、`systemPrompt` `sandbox:policy` 运行时上下文及 `registerWritableRoot` 调用方 `ctx.effect` 归属与独立释放。
- `packages/sandbox/sandbox-policy/tests/sandbox_policy.spec.at`、`tools/dsh/probes/sandbox-policy{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."067"]`）、2 份 `upstream/maps/packages/sandbox/sandbox-policy/src/*.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["067"]`）、`tests/test_dsh_067_sandbox_policy.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 067` | PASS（`manifests=397`, `vendor=9`, `symbols=3`, `scc_deferred_sources=[]`） |
| `verify.py compare 067`（基线 `5adf21e`） | PASS（`vitest=29/29`, `pending=1`, `total=30` on Win32, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=216d706236b51030`） |
| `tests/test_dsh_067_sandbox_policy.py` | `3/3 OK`（1079.833s；含 2 项负控 + 4 项语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（179.811s） |
| 跨计划回归（`066`/`065`/`064`/`053`/`052`/`049`/`048`/`027`） | 全部 PASS（`24/24`, `53/54`, `11/11`, `81/81`, `475/475`, `87/87`, `139/139`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 6`） |

## 排障记录

1. `sandbox_policy_config_schema()` 切换为真实 `schemastery.index.{schema_const, schema_string, schema_array, schema_union, schema_object}` 自由函数（`schema_union` 接收 `List<JsVal>`），并在 `cfg_s.raw` 上挂接 `~standard.validate` 调用 `Schema.standard().validate(input)`，使 Cordis `fiber_resolve_config` 真实拒绝 `{ mode: 'yolo' }`。
2. `sandbox_policy.spec.at` 四个测试函数命名对齐 `index.toml`（`case_1_v01_defaults_config_and_validation` .. `case_4_v04_policy_context_and_hmr`）。
3. 精确固定 `policy.spec.ts` Win32 Vitest 计数为 `29` passed / `1` pending（`preserves symlink-sensitive session cwd for its enforcing provider`）/ `30` total（修正一次 `edit_file` 对 `dsh-agent` `22/0/22` 的误匹配并立即还原）。
4. 适配 `auto.exe` 严格检查：消除 `index.at` 与 `sandbox_policy.spec.at` 中 `List.get(i)` 的 `source.view-escape`，补齐 `_sp_state_sym_box.push(s.move)` 与 `_sp_cfg_schema_box.push(cfg_s.move)`，并将 `spec` 中 `Context.get` 改为 `Context.get_prop`、`capture_load_err` 改为 `pf.await_settled()`、`grantedFrozen` 改为 `granted_roots.is_frozen()`。

## 后续遗留（非阻塞）

见[复审报告](../reviews/067-dsh-sandbox-policy.md) `[N1]`–`[N6]`。
