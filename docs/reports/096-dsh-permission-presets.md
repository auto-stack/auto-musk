# PLAN-096 交付报告 · `@deepseek-ai/dsh-permission-presets`

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`）
- **功能提交**: `bbb3a11`（`plan-096-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/interaction/permission-presets/src/{types,client,index}.ts` (3/3)
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`[package_imports]` 校验 `cordis.index`，合法子路径引用 `dsh_commands.brand` 镜像 `@deepseek-ai/dsh-commands/brand`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 096` | `PASS`（`manifests=397`, `vendor=9`, `symbols=6`, `scc_deferred_sources=[]`） |
| `compare 096` | `PASS`（Vitest `45/45`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=8d25bb6c7b74cb28`） |
| `test_dsh_096_permission_presets.py` + `011` | `7/7 OK`（2 负例 + 5/5 非等价语义变异被杀） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0` |

## 关键记录

- `PpProxyHandler` 动态 getter：因 `define_accessor` 仅支持整数 getter ID，按 `WorkspaceRegistry` 范式以 `create_proxy` 提供动态 `names` 与 `defaultPreset` 只读属性，同时保留 `Service.define_subclass` 原生原型并写入冻结 `REMOTE_METHOD_DESCRIPTOR`。
- 探针与测试辅助对齐：`pp_trim_ascii` 使用 `cosmokit.index.str_to_utf16` 与完整 JS `.trim()` 空白码点；`permission_presets.spec.at` 使用 `CommandRuntime.create(Context { js_val, root_id: 0 })` 与 `ctx.logger_service().exporter(exp)`，避免触发 `dsh_commands` 的 `rt_ctor` (`_root_id`) 与内置 logger proxy 写陷阱。
- 已知非阻塞备注：`pp_config_validate`、`pp_has_own` vs `in`、未使用的 `get_names`/`get_default_preset` 分支及 `pp_is_valid_selection` 未剥离额外键等均已记录于复审报告。
