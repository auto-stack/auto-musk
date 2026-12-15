# PLAN-021 交付报告 · 元数据、引用图重建与延迟解析

> 2026-12-16。[归档 Plan](../plans/archived/021-dsh-schema-roundtrip.md) · [独立复审](../reviews/021-dsh-schema-roundtrip.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-b--schemastery-与首个跨包配置消费者) · [index 映射](../../upstream/maps/vendor/schemastery/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）；源文件 `vendor/schemastery/src/index.ts`（blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`），切片范围第 `259–278`、`311–388`、`401–458`、`576–585`、`640–646`、`875–962` 行（`toJSON`、`refs` 两遍重建、`lazy`、`simplify`、`i18n`、徽章与元数据修饰器、`mergeDesc`/`getInner`/`extractKeys`）。

## 交付范围

- **Schemastery 序列化、两遍引用图重建、延迟构建、简化与元数据（[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at)）**：
  - 仅从 `cosmokit.index.*` 桶导入（18 项 `use`，含新增 `deep_equal`，零 `use.rs`、零 `extern "C"`）。
  - 实现 `Schema.to_json`/`Schema.to_json_str` 与 `schema_to_json_with_lazy`/`schema_to_json_str_with_lazy`：按 BFS `refs` 表预插 `uid` 保持共享别名与循环引用，处理 `dict`、`list`、`uid` 回指、内置构造器/回调文本序列化，并将懒节点按原节点 UID 捕获其 `inner` 导出结果同时保留外层 `description`/`meta`。
  - 实现 RFC 8259 迭代 JSON 解析器 `js_json_parse` 与两遍重建 `schema_from_options_single`/`schema_from_options`/`schema_from_json_str`：第一遍创建壳节点占位并注册 `refs[uid]`，第二遍回填 `meta`/`dict`/`list`/`inner` 与回调边界检验，使跨节点别名与自指循环保留真实对象身份（`same_ref`）。
  - 实现 `schema_lazy` 与 `ResolveFrame` 中的 `FR_LAZY` 分支及 `schema_resolve_with_lazy`/`schema_call_with_lazy` 等组合入口，保持外层 `required` 先于外层 `default` 触发且按需惰性构建并缓存 `builder` 结果。
  - 实现 `simplify`（差异化处理 `dict` 严格 `deep_equal` 保留 `null` 与 `object` 省略可空/未定义默认值，以及 `array`/`tuple`/`intersect`/`union` 首个匹配分支简化）、`i18n`（含 `$description`/`$desc`/`$inner`/`$value`/`$key` locale 回落与键过滤，与 `deprecated`/`experimental` 共用 `meta` 及 `badges`）、`description`/`comment`/`link_url`（规避 Auto 关键字 `link`）/`disabled`/`collapse`/`hidden` 与 `merge_desc`/`get_inner`/`extract_keys`。
  - 如实登记 `[gaps].dynamic_js_function_eval`（AOT 无 `new Function` JIT，传入文本回调未提供显式 `tf_cb` 处理器时明确抛错，不静默透传或降级）。
- **验证清单与对照驱动（[`tools/dsh/verify.py`](../../tools/dsh/verify.py) / [`upstream/dsh.lock`](../../upstream/dsh.lock) / [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml)）**：
  - 注册 `PLAN_SPECS["021"]`、`[leaves."021"]`、`[plans."021"]`、16 项 `plan = "021"` `[[symbols]]` 与 4 项 `[[tests]]`，移出 `[deferred].plan_021`（保留 `plan_022`）。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | `tools/dsh/probes/schema-roundtrip.ts` vs `vendor/schemastery/tests/schema-roundtrip.spec.at` | **`compare 021` `auto_cases=4, traces=9, first_diff=null`**（`type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`）；包含 TS↔Auto 真实 JSON 线格式往返与共享引用身份 |
| **上游 `vitest` 现状** | 冻结 RC `vendor/schemastery` 上游原测 | **`vitest=skip(probe)`**（`PLAN-021` 为 `index.ts` 序列化与元数据切片，真实消费端原测由 `022`/`023` 收口） |
| **单端对照（类型、负控与外部消费者）** | `tools/dsh/probes/schema-roundtrip-types.ts`、`tests/test_dsh_021_schema_roundtrip.py`、`T-06` `$env:TEMP` 外部消费者 | TS `tsc` 3/3 负控拒绝 + Auto 跨包 1 正 3 负通过 + `[gaps]` 显式拒绝触发；V-04 4 项变异负控（单遍 refs、重复建共享节点、提前求值 lazy、simplify 误合并 dict）全触发 `divergence`；`T-06` 独立外部消费者同时从 TS RC 原始 JSON 启动至 Auto，并从 Auto `to_json_str` 往返至 TS RC（`EXT_PROBE_TS_ROUNDTRIP_PASS`, `engine=="a2r"`, `legacy_dispatches==0`） |

## 提交记录（`plan-021-dev`）

| 提交 | 内容 |
|---|---|
| `02acdab` | `dsh(021): schemastery toJSON, two-pass refs, lazy, simplify & i18n/metadata`（10 files, +3087/-50；T-06 复审绑定基线） |
| 后续文档提交 | `T-06` 独立复审报告（[`021-dsh-schema-roundtrip.md`](../reviews/021-dsh-schema-roundtrip.md)）、本交付报告、`docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md` 回标及归档 [`docs/plans/archived/021-dsh-schema-roundtrip.md`](../plans/archived/021-dsh-schema-roundtrip.md) |

## 实测命令

1. `python -B tools/dsh/verify.py check-source` & `compare`（`009`, `018`, `019`, `020`, `021`）-> **全部 `PASS`**（`009` 含 `vitest=2/2`；`021` `symbols=16, auto_cases=4, traces=9, first_diff=null`）。
2. `python -B -m unittest -v tests/test_dsh_009_cosmokit_clone_equality.py tests/test_dsh_018_schema_core.py tests/test_dsh_019_schema_primitives.py tests/test_dsh_020_schema_compose.py tests/test_dsh_021_schema_roundtrip.py` -> **`Ran 22 tests in 3159.574s — OK`**。
3. `T-06` 独立复审（[`021-dsh-schema-roundtrip.md`](../reviews/021-dsh-schema-roundtrip.md)）-> **`outcome: pass`**，**`blocking_findings: 0`**（3 项非阻塞记录）；并重放 `check-source`/`compare` `009,018,019,020,021`、`test_dsh_021_schema_roundtrip.py`（`4/4 OK`）及 `$env:TEMP` 双向外部消费者实测。
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-021/auto-musk` -> `wt-guard: clean`。

## 转交下一计划（`PLAN-022`）

- [`PLAN-022`](../plans/022-dsh-schema-volatile.md) 将继续收口 `vendor/schemastery/src/index.ts`（`volatile`、`validateVolatileSchema`、`checkedVolatile`、`simplify` 解包及 `SchemaMode`/`SchemaOutput`/`SetRequired` 类型），并与冻结 RC `scripts/volatile-config.fixture.ts` 及 `scripts/volatile-config.spec.ts` 的 16 项测试用例逐项联验。
