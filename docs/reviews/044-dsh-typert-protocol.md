---
plan: PLAN-044
plan_id: PLAN-044
plan_revision: 1
stage: review
task_id: T-06
commit: a01b61717399f6afd2a624a174a1f63e9469ef16
reviewed_commit: a01b61717399f6afd2a624a174a1f63e9469ef16
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 3
reviewer: Independent Reviewer (08f09851-e6f6-4550-8a3c-bcd298286878)
reviewed_at: 2026-12-18
---

# PLAN-044 独立复审报告 · Typert 协议与远程资源描述（`@deepseek-ai/dsh-typert-protocol`）

> **复审结论**：**`outcome: pass`**（首轮独立只读复审于提交 `a01b61717399f6afd2a624a174a1f63e9469ef16` 一次通过：**`blocking_findings: 0`**，**`non_blocking_findings: 3`**）。

- **Plan**：[044-dsh-typert-protocol.md](../plans/archived/044-dsh-typert-protocol.md)
- **Worktree**：`D:/autostack/.wt/musk-044/auto-musk`（分支 `plan-044-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-typert-protocol` 全部 8 份源文件（`src/{index,json-value,owned-value,principal,remote-access,remote-error,remote-info,types}.ts`，`scc_deferred_sources = []`），对应 4 份单元 Vitest spec 实测 **`37/37`** 通过、`0` 跳过（含 `protocol.spec.ts` `it.each` 4 条参数化用例）。

---

## 1. 复审核查要点

1. **Git 基线与工作树洁净**：
   - 复审基线 `a01b61717399f6afd2a624a174a1f63e9469ef16`（27 files changed, 4051 insertions），复审前后 `git status --short` 均为空；`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-044/auto-musk` 输出 `clean`。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock) `[leaves."044"]`（主入口 `packages/typert/protocol/src/index.ts`、`7` 条 `scc_peer_sources`、`scc_deferred_sources = []`）与 8 份 TOML 映射（共 `45` 符号、`rust_ffi = false`）一致。
2. **源码 1:1 语义核验**：
   - [`json_value.at`](../../packages/typert/protocol/src/json_value.at)：接受 `null`、字符串、布尔、有限非 `-0` 数值（区分 `JS_INT`/`JS_FLOAT` 与 `JS_NEG_ZERO`/`JS_NAN`/`JS_POS_INF`/`JS_NEG_INF`）、致密数组与原型为 `Object.prototype` 或 `null` 且仅含可枚举字符串键的普通对象；拒绝 `Date`、`RegExp`、自定义原型、不可枚举属性、Symbol 键、稀疏数组及引用环，同时放行共享 DAG。`is_remote_uplink_item` 额外放行顶层 `undefined`。
   - [`owned_value.at`](../../packages/typert/protocol/src/owned_value.at)：`TYPERT_OWNED_VALUE` 绑定全局 `Symbol.for('dsh.typert.owned-value')`，`typert_owned_value` 保证单次幂等 `[Symbol.dispose]()` 释放，`is_typert_owned_value` 检查非 null 对象与共享标记严格等于 `true`。
   - [`principal.at`](../../packages/typert/protocol/src/principal.at)：`principal_of` 在缺失调用/`peer`/`principal` 或 `principal.kind === 'owner'` 时返回 `undefined`，非 owner 时原样返回。
   - [`remote_access.at`](../../packages/typert/protocol/src/remote_access.at) + [`typert-protocol-types.ts`](../../tools/dsh/probes/typert-protocol-types.ts)：覆盖 `RemoteAccessResourceKind`/`RemoteAccessResource`/`RemoteAccessResourceOf` 类型与编译正反探针。
   - [`remote_error.at`](../../packages/typert/protocol/src/remote_error.at)：`RemoteError` 继承 `Error` 原型，设置 `name = 'RemoteError'`、`isDSHRemoteError = true`、`code`、`message`、`details` 及可选 `cause`；`remote_error_of` 执行跨 realm 结构化判定（`isDSHRemoteError === true && typeof code === 'string'`）。
   - [`remote_info.at`](../../packages/typert/protocol/src/remote_info.at)：`create_typert_remote_info` 返回原型异于 `Object.prototype` 的代理实例，延迟解析 `spec.methods` 直至访问 `descriptors`/`methods`（`methods` 采用 `null` 原型），独立缓存 `strict: false` 与 `strict: true` `NamedInput` 视图，惰性构建 `zod.strictObject(...)`（仅在 `source === 'json' && acceptsUndefined === true` 时 `.optional()`）与 `jsonSchema` / `ResultValue.jsonSchema`（保留 `description`/`decode`/`encode`），`invoke` 按调用时动态查找 `remote[namespace][method]` 并传参（含可选 `AbortSignal`）；`is_typert_remote_method` 校验 `invocation.kind === 'direct'`、`result.mode === 'strict'` 及可调用 `input`/`invoke`。
   - [`index.at`](../../packages/typert/protocol/src/index.at)：`is_typert_remote_segment` 拒绝 `.`、`..`、空串及非 `[A-Za-z0-9_$.-]`；`bind_typert_remote` 校验名称并返回冻结 `{ service, serviceKey, namespace }`，当 `ctx` 为 Cordis `Context` 时在 `ctx.root.reflect` 幂等注册 `'invocation'` 访问器；`TypertRemoteService` 继承 `Service` 并绑定 `typertRemote`；`Remote`/`RemoteScope` 校验选项与 `resources` 读取器并冻结，通过 `cosmokit.index.define_data_descriptor` 在原型写入 `configurable: true, enumerable: false, writable: false` 的 `@deepseek-ai/dsh-typert-protocol/remote-methods`（`version: 1`）描述符，保持同装饰幂等并拒绝冲突重标，`remote_methods` 返回浅克隆隔离快照。
3. **纯 Auto 与禁止项扫描**：
   - `packages/typert/protocol` 下 0 `.rs`、0 `use.rs`、0 `extern "C"`；跨包 `use` 严格经过 `cosmokit.index.*`、`cordis.index.*`、`dsh_brand.index.*` 桶；全部 `JsCallable`/`JsProxyHandler` 结构体最多 2 字段并实现 `clone_cb()`/`clone_handler()`；0 处 `!x.method()` 优先级隐患或 `A2X_RT_BUDGET` / `RUST_MIN_STACK` / `/STACK:` 绕过。

---

## 2. 复审实测结果（于提交 `a01b61717399f6afd2a624a174a1f63e9469ef16` 基线）

- `python -B tools/dsh/verify.py check-source 044 --repo D:/github/deepseek-harness`：PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=45`）。
- `python -B tools/dsh/verify.py compare 044 --repo D:/github/deepseek-harness`：PASS（`vitest=37/37`, `vitest_pending=0`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=8496059b8aa0d2ad`）。
- `python -B -m unittest tests/test_dsh_044_typert_protocol.py -v`：`Ran 3 tests in 470.635s — OK`（含 2 项负控与 4 项语义变异）。
- 并行回归与守卫：`compare 010`、`compare 027`、`compare 043`、`tests/test_dsh_011_verify_contract.py`（`4/4 OK`）及 `wt-guard.ps1`（`clean`）全部通过。

---

## 3. 非阻塞记录（`non_blocking_findings: 3`）

1. `packages/typert/protocol/src/owned_value.at:45`：`invoke_js_function(rel, this_arg, List<JsVal>.new())` 传入 `this_arg` 作为 `release` 接收者，而上游 `owned-value.ts:26` 无绑定调用 `release()`（严格模式下为 `undefined`）；对当前箭头/无状态 `release: () => void` 无影响。
2. `packages/typert/protocol/src/remote_info.at:294-297` 与 `310`：若遇不含 `/` 的畸形 `endpoint` 会分出 `namespace = ""`、`method = endpoint`（上游 `slice(0, -1)`/`slice(0)`），且 `wire` 回退仅判 `TAG_UNDEFINED` 未并判 `null`；对合法 `TypertRemoteSpec` 不可达。
3. `packages/typert/protocol/src/json_value.at:69-79`：数组自定义原型与额外键防御检查依赖 `vendor/cosmokit/src/misc.at:2036,2151,3219` 中 `JS_ARRAY` 语义，对所有可构造 JS 值行为等价。
