# PLAN-011 交付报告 · 差分验证器与来源检查契约加固

> 2026-12-14。[归档 Plan](../plans/archived/011-dsh-verify-contract.md) · [独立复审](../reviews/011-dsh-verify-contract.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-next) · [校验脚本](../../tools/dsh/verify.py)

## 交付范围

- **严格 JSON 与逐案步序契约（[`tools/dsh/verify.py`](../../tools/dsh/verify.py)）**：
  - `_strict_json_loads` 启用 `object_pairs_hook` 拒绝重复键（含 `__proto__` 等特殊键）并启用 `parse_constant` 拒绝非标准 JSON `NaN`/`Infinity`/`-Infinity`。
  - `parse_trace_output` 按案名顺序、`PlanSpec.expected_case_steps`（覆及 `001`–`010` 全部计划）与 `required_trace_keys=("op",)` 逐步验真，拒绝缺步、双端同时漏步、错案名、乱序/重复 step、缺除 `case`/`step` 外载荷、重复 `CASE_PASS|`/`ALL_SPEC_PASS|`、`CASE_PASS|` 先于/脱离 `TRACE|` 以及未匹配 `CASE_PASS|` 的游离轨迹；对历史 `001` 块 5 中 `t02_equal_content_trace`（步骤 1..5）采用显式 `expected_aux_trace_cases=("t02_equal_content_trace",)`，不改动历史 `001` 测试文件即保证既严检步序又不破坏 `len(auto_cases)==8` 契约。
- **类型严格递归 JSON Diff（`first_trace_diff`）**：
  - 实现 `_json_kind` 与 `_first_json_value_diff`，精确区分 `null`、`boolean`（先于 `int` 判断）、`number`、`string`、`array`、`object` 及 `missing`，定位首差异 `path`、`reason`、`ts_type`、`auto_type`、`ts_value`、`auto_value`；保留 `1 == 1.0` 的 JSON/JS Number 等价语义。
- **桶重导出逐条溯源与跨包依赖解析（`verify_barrel_reexports` / `scan_ts_imports` / `check_source`）**：
  - `verify_barrel_reexports` 将文件/blob 缓存与每条符号/类型条目的校验分离，`verify_child_provenance` 与 `_child_map_owns_symbol` 对 **每一条** `[[symbols]]` 与 `[[type_exports]]` 验证 `source_blob`、锁条目及子映射 `source_plan` 归属（识别 `Binary.`/`Time.` 命名空间前缀），拦截同一 `types` 模块第二条条目篡改。
  - `scan_ts_imports` 支持注释剥离、多行 `from` 及全行内 `import { type A, type B }` 识别；`_build_workspace_entry_resolver` 读取固定 commit 的 `tsconfig.base.json` `paths` 与工作区 `package.json` `name`，解析 `@deepseek-ai/*` 运行依赖入口并保持 `type`-only 分离（`@standard-schema/spec` 等不纳入运行 `depends_on`）；`workspace-graph.json` 与 `source-check.json` 新增去重 `unique_source_count` / `unique_sources`。
- **合同单测与 R2-A 范围断言（[`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py) / [`tests/test_dsh_010_cosmokit_index.py`](../../tests/test_dsh_010_cosmokit_index.py)）**：
  - `test_dsh_010` 放行 `011+` 新锁条目并以 `vendor/cosmokit/src/` 路径过滤去重计数（验证 `008`/`009` 共享 `types.ts` 仅计 1 个源文件）。
  - `test_dsh_011` 以 4 项单测覆及 `V-01`–`V-04`，并独立复现 [`r2-a-port-audit.md`](../reviews/r2-a-port-audit.md) 附录全部 **7 项双端差异诊断反例**（冻结 RC TS vs Auto A2R 原生执行 `proof.json` `engine="a2r"`，均由 `verify.first_trace_diff` 于 `$.val` 准确检出；不计为产品兼容，按路线分别交 `PLAN-012`、`014`、`015`、`016` 修复）。

## 历史探针常量/占位与审计反例交接（待 `012`–`017` 闭合）

- **审计 7 项双端差异**：前 3 项（`Time.format(1.5)`、`Time.template(NaN)`、`Time.getDateNumber(NaN)`）→ `PLAN-014`；2 项编码边界（`fromBase64('-_8=')`、`fromHex` 无 Buffer）→ `PLAN-015`；`URL` IPv6 规范化 → `PLAN-016`；`createVolatile([,1])` 稀疏空槽 → `PLAN-012`。
- **探针常量与同值占位清点**：`misc.spec.at:277`（`"alias_same":true`）与 `string.spec.at:156`（返回值代引用身份）→ `PLAN-013`；`cosmokit-time.ts:137`（`Math.trunc`）与 `time.spec.at:231`（`"locale_tag_present":true`）→ `PLAN-014`；`clone-equality.spec.at:81`（`getter_calls = 0`）→ `PLAN-016`；`cosmokit-index.ts:217-218`（`flat_live`/`slots_reused` 常量）→ `PLAN-017`。

## 提交记录（`plan-011-dev`）

| 提交 | 内容 |
|---|---|
| `58eaea9` | `feat(dsh-011): harden trace, diff, barrel, and workspace verification contract`（5 files, +1019/-62：`verify.py`、`test_dsh_010_cosmokit_index.py`、`test_dsh_011_verify_contract.py`、`SD-01` 与 Plan 状态） |
| 后续文档提交 | `T-06` 独立复审（`docs/reviews/011-dsh-verify-contract.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/011-dsh-verify-contract.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 轨迹完整性与 JSON 类型检查 | 达成 | `test_v01` 拦截空/缺步/错案名/重步/乱序/重复键/`NaN`/未闭合轨迹及双端同时漏步；`test_v02` 区分 `True` vs `1`、`False` vs `0`、`None` vs 缺键、`dict` vs `str` 并接受 `1 == 1.0` |
| AC-02 逐条映射溯源与跨包扩展 | 达成 | `test_v03` 拦截同一 `types` 模块第二条条目 `source_plan` / `source_blob` / `target` 篡改；隔离根下以虚拟 `099` 验证 `@deepseek-ai/cosmokit` 解析、`@standard-schema/spec` 类型分离及 `008`/`009` 单源去重 |
| AC-03 公开入口复验与 7 项诊断反例 | 达成 | `test_v04` 验证子进程非零退出拦截，并以真实 Node TS 与 A2R（`engine="a2r"`）复现检出全部 7 项差异 |
| AC-04 `V-05` 全回归、`SD-01` 与独立复审 | 达成 | `check-source`/`compare` `001`–`010` 全通过；`unittest discover -s tests -p "test_dsh_*.py" -v` 76/76 OK；`T-06` 独立复审（`58eaea992984a3bd88255fb187dc5064f7b854bb`）`outcome: pass`，`blocking_findings: 0`（含独立双端漏步 `compare 003` 对抗实测）；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 001..010 --repo D:/github/deepseek-harness` 与 `compare 001..010` -> 全部 10 项 `PASS`（`first_diff=null`，均走 `a2r`）
2. `python -B -m unittest -v tests/test_dsh_011_verify_contract.py` -> `Ran 4 tests in 164.761s — OK`
3. `python -B -m unittest discover -s tests -p "test_dsh_*.py" -v` -> `Ran 76 tests in 4876.891s — OK`
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-011/auto-musk` -> `wt-guard: clean`
