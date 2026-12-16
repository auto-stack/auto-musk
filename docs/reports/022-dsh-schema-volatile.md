# PLAN-022 交付报告 · Volatile 位置检查与真实 Config 联验

> 2026-12-16。[归档 Plan](../plans/archived/022-dsh-schema-volatile.md) · [独立复审](../reviews/022-dsh-schema-volatile.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-b--schemastery-与首个跨包配置消费者) · [index 映射](../../upstream/maps/vendor/schemastery/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）；源文件 `vendor/schemastery/src/index.ts`（blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`），切片范围第 `245–250`、`423`、`480–530`、`640–647`、`758–770` 行及 `SchemaMode`/`SchemaOutput`/`SetRequired` 模式类型；测试输入与真实 `Config` 基线：`scripts/volatile-config.fixture.ts`（blob `a10df387fd81d31f0380f6a6ed41d3b838485fca`）与 `scripts/volatile-config.spec.ts`（blob `75d2a5f1f60df22d26f7b74b82c318be31cdb170`，全套 17 项）。

## 交付范围

- **Schemastery Volatile 语义、位置检查与模式投影全收口（[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at)）**：
  - 仅从 `cosmokit.index.*` 桶导入（新增 `Volatile`、`create_volatile`、`is_volatile`、`volatile_get`，零 `use.rs`、零 `extern "C"`）。
  - 实现 `Schema.volatile()`（重复包装抛 `TypeError`，非 `ValidationError`）、`SchemaMeta.volatile()`（兼容无元数据反序列化 JSON 节点）、`SchemaOptions.checked_volatile`（在 `ignore` 与可空短路之前触发 `validate_volatile_schema`）。
  - 实现显式工作栈双态 `(schema.raw, blocked)` 位置校验器 `validate_volatile_schema`：`dict` 透传 `nested = blocked || is_volatile`，`sKey` 入 `"<key>"` (`blocked=true`)，非未水合 `inner` 入 `"*"` (`blocked=true`)，`list` 入 `String(index)` (`blocked=true`)；同一子节点先后经合法与非法路径仍精确捕获后者（如 `$.right.*`）。
  - 在 `resolve_impl` 中落地 `FR_RESOLVE` phase 4（复制并置 `volatile=false` 委托内层解析后通过 `create_volatile` 包装，去除前导 `"TypeError: "` 后按原始 `options.path` 包装为 `ValidationError`）、`FR_OBJECT` autofix 对 `volatile` 字段默认值重包装、`FR_LAZY` 水合后以 `blocked=true` 复检，以及 `schema_simplify_impl` 顶部 `is_volatile` 解包。
  - 补充 `set_volatile_mode`、`ModePlain`/`ModeDefined`/`ModeVolatile`/`ModeVolatileDefined` 与 `TypedSchema.call_volatile` 编译期模式投影，并在 [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml) 将全文件升级为 `status = "ported"`、移除 `[deferred]`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | `tools/dsh/probes/schema-volatile.ts` vs `vendor/schemastery/tests/schema-volatile.spec.at` | **`compare 022` `auto_cases=4, traces=7, first_diff=null`**（`type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`）；覆盖真实 `Config` 默认/缺省/简化/autofix/冻结快照、7 项禁区 + `sKey` + `ignore` 前置校验 + `(schema, blocked)` 正反序共享节点、重复包装/惰性 `Tree`/无元数据 JSON/`$.block.when`、`role='secret'` 保留，及第 99/121/133 行双执行与严格深比较 |
| **上游 `vitest` 真实执行（全 17 项分解）** | 冻结 RC `scripts/volatile-config.spec.ts` | **`vitest=17/17` passed（0 pending）**：第 `10, 32, 48–54(7项), 59, 76, 85, 99, 121, 133, 146` 共 16 项在本计划完成实测联验（含 `004`/`009` 并集不再复算）；第 `67` 行（`retains ordinary fields and secret traversal in serialized schemas`）本计划验证 `toJSON` 往返后 `dict.block.type` 与 `dict.block.dict.apiKey.meta.role=='secret'`，完整 `redactSecrets` 联验交接 [`PLAN-023`](../plans/023-dsh-settings-redact.md) |
| **单端对照（类型、负控与外部消费者）** | `tools/dsh/probes/schema-volatile-types.ts`、`tests/test_dsh_022_schema_volatile.py`、`T-06` `$env:TEMP` 外部消费者 | TS `tsc` 1 正 + 3 负、Auto 跨包 1 正 + 3 负通过；V-04 3 项变异负控（删除 `blocked` 维度、`ignore` 提前、缺省转 `null`）全触发 `divergence`；TS `Config.toJSON()` → Auto `schema_from_json_str` 真实线往返通过（`WIRE022`）；`T-06` `$env:TEMP` 外部消费者通过双序共享节点、真实 `Config`、`$.block.when`/`$.lazy` 路径与类型检查（`engine=="a2r"`, `legacy_dispatches==0`） |

## 提交记录（`plan-022-dev`）

| 提交 | 内容 |
|---|---|
| `67f917d` | `dsh(022): schemastery volatile placement checks, mode projection & Config integration`（10 files, +2073/-45；T-06 复审绑定基线） |
| 后续文档提交 | `T-06` 独立复审报告（[`022-dsh-schema-volatile.md`](../reviews/022-dsh-schema-volatile.md)）、本交付报告、`docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md` 回标及归档 [`docs/plans/archived/022-dsh-schema-volatile.md`](../plans/archived/022-dsh-schema-volatile.md) |

## 实测命令

1. `python -B tools/dsh/verify.py check-source` & `compare`（`004, 009, 010, 018, 019, 020, 021, 022`）-> **全部 `PASS`**（`004` `vitest=1/1`，`009` `vitest=2/2`，`022` `vitest=17/17`, `symbols=6`, `auto_cases=4`, `traces=7`, `first_diff=null`）。
2. `python -B -m unittest -v tests/test_dsh_004_cosmokit_volatile.py tests/test_dsh_009_cosmokit_clone_equality.py tests/test_dsh_010_cosmokit_index.py tests/test_dsh_018_schema_core.py tests/test_dsh_019_schema_primitives.py tests/test_dsh_020_schema_compose.py tests/test_dsh_021_schema_roundtrip.py tests/test_dsh_022_schema_volatile.py` -> **`Ran 39 tests in 7576.144s — OK`**。
3. `T-06` 独立复审（[`022-dsh-schema-volatile.md`](../reviews/022-dsh-schema-volatile.md)）-> **`outcome: pass`**，**`blocking_findings: 0`**；重放 `004,009,010,018..022` `check-source`/`compare`、`test_dsh_022_schema_volatile.py`（`4/4 OK` in `930.115s`）及 `$env:TEMP` 外部消费者探针。
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-022/auto-musk` -> `wt-guard: clean`。

## 转交下一计划（`PLAN-023`）

- [`PLAN-023`](../plans/023-dsh-settings-redact.md) 将基于已就位的 `Schema`、`Config` 与 `role='secret'` 元数据往返底座移植 `packages/settings/settings/src/redact.ts`，完成 `redact.spec.ts` 9/9 原测及 `scripts/volatile-config.spec.ts` 第 67 行端到端脱敏联验，并盘点 R3 Cordis 依赖表。
