# PLAN-108: `@deepseek-ai/dsh-typert-registry` 运行时反射与注册表（整包闭合 4/4，闭合 `packages/typert/`）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-typert-registry` (`packages/typert/registry`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts`, `src/service.ts`, `src/types.ts`, `src/client/index.ts`（4/4 闭合，`scc_deferred_sources = []`）
- 测试文件: `tests/typert.spec.ts`
- 目标包: `packages/typert/registry` (`dsh_typert_registry`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_brand`, `dsh_typert_protocol`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；`zod_to_json_schema` 每次投影返回全新 JSON Schema 对象）

## 目标与验收

1. 逐字镜像 `typertKey`/`typertPackageKey`/`typertEndpoint`、`GLOBAL_RESOURCE_KIND`、全部校验错误文案、`ChangeSource`（观察者异常隔离）、`DescriptorStore`（`local`/`remote` 与 `hasSeen`）、`RemoteStore`、`LookupStore`（异步解析器与加载顺序解耦、保留 `resource`、生命周期声明不可变）、`ContextStore`、`ResourceStore`（字段/函数/原型方法保留、`global` 保留字拒绝、空声明拒绝）、`TypertRegistry`（`register` 原子回滚、惰性 `resolve` 记忆化、`toJSONSchema` 全新实例、经 `TypertProxyHandler` + `ctx.reflect.set("typert", wrapped)` 动态绑定调用方 `ctx`）、`client/index`（`inject: []`、`apply`）。
2. `check-source 108` 与 `compare 108` 全绿（Vitest `29/29`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_108_typert_registry.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 R1 发现子 fiber `ctx` 绑定缺陷，修复后 R2 `VERDICT: PASS`、`blocking_findings: 0`。
