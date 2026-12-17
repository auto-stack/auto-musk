# PLAN-028 交付报告 · Loader 配置表达式求值、插值与 Volatile 原始比较

> 2026-12-17。[归档 Plan](../plans/archived/028-dsh-loader-config-diff.md) · [独立复审](../reviews/028-dsh-loader-config-diff.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-a--装配底座loader--group--timer--logger-console--include) · [utils 映射](../../upstream/maps/vendor/loader/src/config/utils.toml) · [diff 映射](../../upstream/maps/vendor/loader/src/config/diff.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/loader/src/config/utils.ts`（blob `8e28be0c4c58b716fd99ff869b3f864080a2ff16`，32 行）
  - `vendor/loader/src/config/diff.ts`（blob `e97d53e5adeaa0fce38927a6d3b321148c3b0ab3`，45 行）
  - `vendor/loader/package.json`（blob `18befd6baff1a547c19c9ad4cc1fc8ff0352c39d`）· `vendor/loader/LICENSE`（blob `9fdec8c979b135b9433ad31949828f42a8eaa8a6`）
  - `scripts/loader-config-diff.spec.ts`（blob `0cd0a3eb508994657a5589fd2ac030071e2448fd`，11 项 Vitest 用例）
- **上游依赖与 R3-A 起步位置**：依赖 `010`（`@deepseek-ai/cosmokit`）、`022`（`@deepseek-ai/schemastery` Volatile）与 `027`（`@deepseek-ai/cordis`）。本计划作为 R3-A 首片先行落地无同包循环的两个配置基础模块，后续 `PLAN-029` 将在其上展开 `config/{entry,group,isolate,tree}.ts` 4 文件运行环。

## 交付范围

- **纯 Auto 包清单与许可证（[`vendor/loader/pac.at`](../../vendor/loader/pac.at)、[`upstream/licenses/loader-LICENSE`](../../upstream/licenses/loader-LICENSE)）**：声明 `cosmokit`、`schemastery`、`cordis` 三项兄弟包依赖，提取上游原版 MIT `LICENSE` 字节一致副本。
- **配置表达式与递归插值（[`vendor/loader/src/config_utils.at`](../../vendor/loader/src/config_utils.at)）**：
  - `JsExpr`、`is_js_expr`（`value instanceof Object && '__jsExpr' in value`，沿 `js_get_prototype_of` 原型链检测并正确拒绝 `Object.create(null)`、原始值、普通数组与 `Date`）。
  - `evaluate(ctx, expr)`：纯 Auto 确定性递归下降作用域表达式求值器，全面支撑 `do_eval` 真短路（`&&`、`||`、`??`、`?:`）、属性/下标访问、字面量与运算符、空表达返回 `undefined`、数值字符串/宽松相等转换、`Infinity`/`-Infinity`/`NaN`/`0/0` 语义及无括号混用 `||`+`??` 的 `SyntaxError`；同步在 `utils.toml` `[gaps]` 如实记录无动态 JS `new Function`/`eval` 语句/闭包与函数调用边界。
  - `interpolate(ctx, value)`：经 `cosmokit.index.value_map` 与稀疏数组槽保留递归替换配置树内的 `JsExpr`。
- **Schema 感知的 Volatile 原始差异比较（[`vendor/loader/src/config_diff.at`](../../vendor/loader/src/config_diff.at)）**：
  - `is_schemastery`：沿原型链检查 `'~standard'.vendor === 'schemastery'` 与 `k_schema()` 标记（明确拒绝其他 Standard Schema 厂商与裸原始值）。
  - `is_record`：校验原型为 `Object.prototype` 或 `null` 且非 `JsExpr`、数组、`Date` 或自定义原型实例。
  - `equal_walk` / `equal_except_volatile` / `equal_except_volatile_schema`：`meta.volatile` 短路、非 object/缺 `dict`/祖先回边退化 `deep_equal(..., true)`、`a ?? meta.default` 默认对象对齐、`Object.hasOwn(dict, key)` 保护 `constructor`/`toString`/`__proto__` 同名未知键，并在遍历后统一弹出 `ancestors` 栈顶以支持共享 DAG schema 节点跨兄弟路径重访。
- **验证入口与测试集**：注册 `upstream/dsh.lock` `[leaves."028"]` 与 `PLAN_SPECS["028"]`，落地 [`utils.toml`](../../upstream/maps/vendor/loader/src/config/utils.toml)、[`diff.toml`](../../upstream/maps/vendor/loader/src/config/diff.toml)、[`loader-config-diff.ts`](../../tools/dsh/probes/loader-config-diff.ts)、[`loader-config-diff-types.ts`](../../tools/dsh/probes/loader-config-diff-types.ts)、[`config_diff.spec.at`](../../vendor/loader/tests/config_diff.spec.at) 与 [`test_dsh_028_loader_config_diff.py`](../../tests/test_dsh_028_loader_config_diff.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **上游 Vitest 实测（固定 RC）** | `scripts/loader-config-diff.spec.ts` | **`11/11` PASSED**（`vitest_pending_count=0`，`exits.vitest=0`） |
| **双端行为对照（TS RC vs Auto A2R）** | [`loader-config-diff.ts`](../../tools/dsh/probes/loader-config-diff.ts) vs [`config_diff.spec.at`](../../vendor/loader/tests/config_diff.spec.at) | **`compare 028` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=25aa1a219327b16e` / 复审重放 `257b934dcca0095a`）；含 Case 1 短路与边界转换、Case 2–4 全 11 项原测行为 |
| **单端对照 / 负控 / 外部消费** | [`test_dsh_028_loader_config_diff.py`](../../tests/test_dsh_028_loader_config_diff.py)、`wt-guard`、外部消费者 | `check-source 028` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=8`）；`unittest` **`4/4 OK`**（`1065.212s` / 复审 `1044.094s`，含 3 项来源负控、4 项变异负控与 TS/Auto 跨包正反例）；`wt-guard` `clean`；复审独立 `$env:TEMP` 外部包正反例通过 |
| **跨期回归（V-05）** | `010`、`022`、`027`、`011` | `check-source` + `compare` (`010` 4 traces / `022` 17/17 Vitest + 7 traces / `027` 8 traces) 全 PASS；`test_dsh_011_verify_contract.py` **`4/4 OK`** |

## 提交记录（`plan-028-dev`）

| 提交 | 内容 |
|---|---|
| `420ef18` | `dsh(028): implement pure Auto loader config/utils and config/diff with dual-side parity`（14 files；T-06 第 1 轮复审基线） |
| `56d6cc4` | `dsh(028): fix short-circuit evaluation, coercion edge cases, and inherited ~standard lookup`（6 files；修复 `[B-01]` 短路与 `[NB-01]`/`[NB-03]`，T-06 第 2 轮复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`028-dsh-loader-config-diff.md`](../reviews/028-dsh-loader-config-diff.md)）、本交付报告、`docs/designs/014-native-harness.md` SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/028-dsh-loader-config-diff.md`](../plans/archived/028-dsh-loader-config-diff.md) |
