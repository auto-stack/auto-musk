---
plan_id: PLAN-044
status: active
feature_name: R4-A Typert Protocol (@deepseek-ai/dsh-typert-protocol)
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 1
total_steps: 5
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-044 · R4-A Typert 协议与远程资源描述（`packages/typert/protocol` 8/8）

## 0. 变更摘要

R4-A 第二片，按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生完整交付 `@deepseek-ai/dsh-typert-protocol` 全部 8 份源文件（`scc_deferred_sources = []`）：

1. `packages/typert/protocol/src/json-value.ts`（blob `323cc31ea0bb5ce0b9e439013799e80850752aee`，53L）-> `src/json_value.at`：`is_remote_json_value`（含 `-0`/非有限数/稀疏空槽/额外数组属性/非普通对象或非 null-or-Object 原型/不可枚举/Symbol 键/环拒绝与共享 DAG 放行）与 `is_remote_uplink_item`（允许顶层 `undefined`）。
2. `packages/typert/protocol/src/owned-value.ts`（blob `50bee09566db0a022556e3705c91dc314d5cd57c`，39L）-> `src/owned_value.at`：`TYPERT_OWNED_VALUE`（`Symbol.for('dsh.typert.owned-value')`）、`typert_owned_value`（幂等 `[Symbol.dispose]()` 释放）与 `is_typert_owned_value`。
3. `packages/typert/protocol/src/principal.ts`（blob `0c3abf1688bd5a78f2bdc3803c838d9423f9aa32`，17L）-> `src/principal.at`：`principal_of`（owner/缺省返回 `undefined`，其余返回非 owner principal）。
4. `packages/typert/protocol/src/remote-access.ts`（blob `0e9d785baba1a1475e108e4dc7ddf3944468b486`，38L）-> `src/remote_access.at`：`RemoteAccessResourceKind`/`RemoteAccessResource`/`RemoteAccessResourceOf` 类型契约。
5. `packages/typert/protocol/src/remote-error.ts`（blob `90430a2093e1afbe854987667ec1e006fc738c4d`，49L）-> `src/remote_error.at`：`RemoteError` 类（`name='RemoteError'`, `isDSHRemoteError=true`, `code`, `message`, `details`, `cause`）与结构化跨 realm 识别 `remote_error_of`。
6. `packages/typert/protocol/src/remote-info.ts`（blob `f646c263d6433ce9f01b8993bb980eaad1463faa`，161L）-> `src/remote_info.at`：`create_typert_remote_info` 惰性索引、`NamedInput`（`strict` 分视图缓存、`strictObject`、JSON 省略/必需与 JSON Schema 投影及失败保留）、`ResultValue` 描述包装与 `invoke` 动态命名空间方法解析，以及 `is_typert_remote_method`。
7. `packages/typert/protocol/src/types.ts`（blob `e7ba5398794d4eca6e09d311bc9e648dd97bdacb`，957L）-> `src/types.at`：协议类型契约与静态接口定义。
8. `packages/typert/protocol/src/index.ts`（blob `7972cd5ef6d8012a6f65e82dc686fef902c4115d`，488L）-> `src/index.at`：全量重导出、`is_typert_remote_segment`、`bind_typert_remote`（冻结绑定与 `ctx.root.accessor('invocation')` 根级单次注册）、`TypertRemoteService`、`Remote`/`RemoteScope` 标准装饰器及原型版本化非枚举描述符 `@deepseek-ai/dsh-typert-protocol/remote-methods` 读写/冲突校验/分离快照 `remote_methods`。

冻结 RC5 对应 4 份单元 Vitest 规格（预期 `37/37` 通过、`0` 跳过；`built-runtime.e2e.ts` 为产物构建 E2E，单列于映射 `[gaps]`）：
- `packages/typert/protocol/tests/protocol.spec.ts`
- `packages/typert/protocol/tests/owned-value.spec.ts`
- `packages/typert/protocol/tests/remote-access.spec.ts`
- `packages/typert/protocol/tests/remote-info.spec.ts`

## 1. 目标与约束

- **纯 Auto 与零原生覆盖**：严禁 `.rs` / `use.rs` / `extern "C"`；跨包仅经 `.index.*` 桶；`JsCallable` 最多 2 字段；不修改 `verify.py` / `tests/` / `packages/` / `vendor/` 的预算与栈配置，通过默认 Windows 1 MB 栈与 `16_777_216` WU 预算。
- **验证资产**：更新 `upstream/dsh.lock`（`[leaves."044"]`）、8 份 `upstream/maps/packages/typert/protocol/src/*.toml`、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["044"]`）、双端探针 `tools/dsh/probes/typert-protocol{,-types}.ts`、`packages/typert/protocol/tests/typert_protocol.spec.at`（4 cases × 2 steps = 8 traces）与 `tests/test_dsh_044_typert_protocol.py`。

## 2. 执行步骤

1. **Step 1**：建立 `.wt/musk-044/auto-musk` 工作树与本计划。
2. **Step 2**：编写 `packages/typert/protocol/{pac.at,src/*.at}`（8 份源文件全部就绪）。
3. **Step 3**：补全 `upstream/dsh.lock`、8 份 TOML 映射、`tools/dsh/verify.py`、`tools/dsh/probes/typert-protocol{,-types}.ts`、`typert_protocol.spec.at` 与 `tests/test_dsh_044_typert_protocol.py`。
4. **Step 4**：通过 `check-source 044`、`compare 044`、`test_dsh_044_typert_protocol.py`、跨期回归（`027`/`043`/`011`）、纯净扫描与 `wt-guard.ps1`，提交基线并完成独立只读复审。
5. **Step 5**：发布复审与交付报告、更新 `docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md`、归档计划并快进合回 `main` 后复验。
