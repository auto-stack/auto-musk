---
plan_id: PLAN-011
plan_revision: 1
stage: review
task_id: T-06
reviewed_commit: "58eaea992984a3bd88255fb187dc5064f7b854bb"
reviewed_sha: "58eaea992984a3bd88255fb187dc5064f7b854bb"
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: "9c2670d3bce5275e0d1610272958121af87787bb"
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-011 独立复审报告 · 差分验证器与来源检查

> **复审结论**：**`outcome: pass`**（`reviewed_commit: 58eaea992984a3bd88255fb187dc5064f7b854bb`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 2 项 S4 非阻塞提示）。

- **Plan**：[011-dsh-verify-contract.md](../plans/011-dsh-verify-contract.md)（`plan_id: PLAN-011`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05）
- **Worktree**：`D:/autostack/.wt/musk-011/auto-musk`（分支 `plan-011-dev`）
- **reviewed_commit / reviewed_sha**：`58eaea992984a3bd88255fb187dc5064f7b854bb`（`feat(dsh-011): harden trace, diff, barrel, and workspace verification contract`，5 files changed, +1019/-62）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；工作树零未提交改动）
- **复审约束遵守**：全部源码、测试、`upstream/dsh.lock`、`upstream/maps/**`、`tools/dsh/**`、`docs/designs/**` 与 `docs/plans/011-dsh-verify-contract.md` 严格只读；全程使用 `python -B`；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；全部独立临时检查目录已在测试结束后删除；唯一仓内写入为本复审报告 `docs/reviews/011-dsh-verify-contract.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在本复审会话于 `D:/autostack/.wt/musk-011/auto-musk`（及工作树外独立 OS 临时目录）独立执行，未修改任何代码、锁文件、计划或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git -C D:/autostack/.wt/musk-011/auto-musk status -s` & `rev-parse HEAD` & `show --stat 58eaea9` | 0 | — | 工作树干净（零未跟踪/未提交改动）；`HEAD` 为 `58eaea992984a3bd88255fb187dc5064f7b854bb`（5 files changed, +1019/-62）；`D:/github/deepseek-harness` 工作树干净 |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-011/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-011\auto-musk 下无任何 reparse point` |
| `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-011/auto-musk` | 0 | — | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41`（`unique_source_count=9`，含 10 条 lock leaves 中 `008`/`009` 共享 `types.ts`） |
| `python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-011/auto-musk` | 0 | 2m19s（含 `check-source`） | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=c9a6287700d2484e`；`exits={"pnpm_install":0,"vitest":null,"type_probe":0,"ts_driver":0,"auto_codegen":0,"rustc":0,"auto_run":0,"compare":0}`、`first_diff=null`、`proof.engine="a2r"`（`a2r_dispatches=1`、`legacy_dispatches=0`） |
| `python -B -m unittest -v tests/test_dsh_011_verify_contract.py tests/test_dsh_010_cosmokit_index.py` | 0 | 9m52s（591.412 s） | `Ran 9 tests in 591.412s — OK`（`test_dsh_011_verify_contract` 4/4 + `test_dsh_010_cosmokit_index` 5/5 全部通过） |
| 抽检：`python -B tools/dsh/verify.py compare 001` / `003` / `009` | 0 | 4m57s（3 项串行） | `001`: `vitest=7/7 auto_cases=8 traces=79 bin_sha256=04a3fa8a032d3235`（含 `t02_equal_content_trace` steps 1..5）；`003`: `vitest=skip(probe) auto_cases=5 traces=25 bin_sha256=fcceff5200f82f1b`（`case_1` steps `1..11`）；`009`: `vitest=2/2 auto_cases=4 traces=4 bin_sha256=abee3c2779e02d7b`（`vitest_total=17`, `vitest_pending=15`）；三者均为 `exits.compare=0`、`first_diff=null`、`engine="a2r"`（`a2r_dispatches=1, legacy_dispatches=0`） |
| 独立对抗测试：隔离篡改副本 `compare 003`（TS 与 Auto 双端同时删除 `case_1` step 11） | 1 | 1m34s | 外层 CLI 退出码 `1`，stderr：`ERROR: step sequence mismatch for case_1_nullish_noop_and_is_plain_object: got [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], expected [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]` |
| 独立 Python 内联对抗检查（`001` 辅助轨迹缺 step 5 / 缺整个辅助轨迹、`003` 缺 `CASE_PASS\|`、多行 `import { type ... }` 与混合导入解析） | 0 | <1 s | 全部按预期拒绝异常轨迹并正确分离 `type` 与 `runtime` 导入边 |

### 工具链与关键文件 SHA-256（实测 `Get-FileHash` 与 `compare-receipt.json`）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **关键文件 SHA-256 与行数**：
  - `tools/dsh/verify.py`：`0F91D26F1D870BEFA716044AA23E8AD1183F10E1D5475CE2E31CBDE73519284E`（2411 行）
  - `tests/test_dsh_011_verify_contract.py`：`C49DCD8BBCD464D9C698338C09B85D0A8E8D886AE09817D354AED49DBC2DEA6A`（461 行）
  - `tests/test_dsh_010_cosmokit_index.py`：`ABEFD6B2983772260E067300FB6EAE0499B4610335E5B7354E5BC1AE639B1E4A`（191 行）
  - `docs/designs/014-native-harness.md`：`B2C8025C87C139457CD5093933D48893AC0F9AA1832FB2E549F90970CA5DDE2B`（97 行）
  - `docs/plans/011-dsh-verify-contract.md`：`407FC52DDEB6F9EA21BF5D050BE513E88FFD2E8FE968CF2FF27A00586819BB4C`（115 行）
  - 本次抽检编译产出可执行文件 SHA-256：
    - `010`（`index-verify.exe`）：`c9a6287700d2484e44977b095260179554b49a665cbf356a23768e71cef1ed13`
    - `001`（`deque-verify.exe`）：`04a3fa8a032d3235246579b7fa74cf0fb1d7cb86add1033aa9f381927d68da68`
    - `003`（`misc-verify.exe`）：`fcceff5200f82f1b135c2ec61ab0aec4fb9d73980f6784ad47630789d44348d3`
    - `009`（`types-verify.exe`）：`abee3c2779e02d7b1ebc319c6af5bf7225c7d1cfc3857f1f42292f3c4941be87`

---

## 2. 对抗性旁路与 V-01～V-05 逐项核验

| 判据 | 要求摘要 | 实测与代码审查证据 | 结论 |
|---|---|---|---|
| **V-01 / AC-01** | `parse_trace_output` 拒绝 `TRACE\|{}` + 重复 `CASE_PASS\|a` + `ALL_SPEC_PASS\|2`、双端同时缺同一步、错误案名、重复/乱序步骤、额外终态、空轨迹、未闭合用例、缺载荷、重复 JSON 键及非标准 `NaN`；保留 `001` 辅助轨迹步序校验 | `verify.py:1670-1802` 实现 `_strict_json_loads`（`object_pairs_hook=_reject_dup_json_keys`、`parse_constant=_reject_nonstandard_json_constant`）与 `parse_trace_output`；`PLAN_SPECS["001"]` 显式声明 `expected_aux_trace_cases=("t02_equal_content_trace",)`，同时在 `expected_case_steps` 冻结 `t02_equal_content_trace` steps `(1, 2, 3, 4, 5)`。`test_v01_parse_trace_output_rejects_malformed_and_missing_steps` 通过；独立端到端篡改 `compare 003`（双端同时删除 `case_1` step 11）外层失败（exit 1）；独立内联测试确认 `001` `t02_equal_content_trace` 缺 step 5 或整组缺失均抛 `VerifyError` | ✅ |
| **V-02 / AC-01** | `first_trace_diff` 严格区分 JSON 类型（`True` vs `1`、`False` vs `0`、`None` vs 缺键、`dict` vs `str`），`1` 与 `1.0` 作为同值处理，定位首差异路径与两端值 | `verify.py:1805-1951` `_json_kind` 先判 `bool` 再判 `(int, float)`，区分 `null`/`boolean`/`number`/`string`/`array`/`object` 与 `missing key in auto`/`extra key in auto`；数值比较要求 `math.isfinite` 且按 `int` / `float` 相等处理。`test_v02_first_trace_diff_strict_json_types_and_paths` 验证 `$.nested.v` (`boolean` vs `number`)、`$.nested.k` (`null` vs `missing`)、`$.items[0]` (`object` vs `string`) 与 `1` vs `1.0` 返回 `None` | ✅ |
| **V-03 / AC-02** | `verify_barrel_reexports` 逐条核对同模块后续条目的 `source_plan`/`source_blob`/`target`（不因缓存跳过第 2+ 条）；`check_source` 支持 `tsconfig.base.json` 工作区包解析与 `type`-only 分离且不破坏 `010` / `unique_source_count` | `verify.py:1221-1312` `verify_child_provenance` 仅缓存 git blob 哈希与文件内容，`for entry in sym_map.get("symbols", [])` 每次都校验 `lock_leaf` 路径/blob、`actual_blob == src_blob`、`_child_map_owns_symbol(child_map, src_plan, up_full, up_leaf)` 与 `reexport_bindings`；`verify.py:1056-1178` 实现 `scan_ts_imports`（支持多行 `import { type ... }` 与 `export type` 分离）与 `_build_workspace_entry_resolver`。`test_v03_barrel_second_entry_tampering_and_workspace_deps` 实测篡改第二条 `types` 记录（`clone` 的 `source_plan="008"`、`source_blob`、`target="deep_equal"`）均非零拒绝；隔离虚拟包 `099`（`vendor/schemastery/src/index.ts`）正确解析 `resolved_runtime_edges=["vendor/cosmokit/src/index.ts"]`、`type_imports=["@standard-schema/spec"]`、`unique_source_count=10`（真实仓未污染），删 `depends_on` 或错设 `["003"]` 均失败；`test_dsh_010` 5/5 全通（`008`/`009` 共享 `types.ts`、`vendor/cosmokit/src/` 计 7 源） | ✅ |
| **V-04 / AC-03** | 外层不吞并子进程非零退出；真实 Node TS vs Auto A2R 复现 7 项审计反例并用 `verify.first_trace_diff` 检出路由至 `012`–`017` | `test_v04_subprocess_nonzero_and_seven_audit_counterexamples` 实测伪造 `fail_auto.cmd`（exit 3）触发 `compare 010` 非零退出；7 项反例通过 `node --experimental-transform-types` 与 `auto.exe` (`engine="a2r"`, `a2r_dispatches>=1`, `legacy_dispatches=0`) + `verify.first_trace_diff` 全部定位在 `$.val`（`format_frac`: `"1.5ms"` vs `"1ms"`、`template_invalid`: `"NaN-NaN"` vs `"yyyy-MM"`、`date_number_invalid`: `"NaN"` vs `"0"` -> `014`；`from_base64_urlsafe`: `"fbff"` vs `""`、`from_hex_fallback`: `"0aff0f"` vs `"000000"` -> `015`；`url_ipv6_eq`: `True` vs `False` -> `016`；`volatile_sparse_hole`: `False` vs `True` -> `012`） | ✅ |
| **V-05 / AC-04** | 回归入口与 `SD-01` 规范增量核对；001～010 探针常量/占位清点路由无遗漏 | `check-source 010`、`compare 010`、`compare 001`/`003`/`009` 与 `test_dsh_011` + `test_dsh_010` 9/9 全部通过（注：全量 `test_dsh_*.py` 76/76 为 T-05 实测记录，本轮按 T-06 职责重跑指定范围 `011`+`010` 9/9 及 `001`/`003`/`009`/`010` 实测入口）；`docs/designs/014-native-harness.md:47,51` 已同步 `SD-01`；`PLAN-011 §10` 清点的 5 处历史探针常量/同值替代行号逐一核对完全一致（`misc.spec.at:277`、`string.spec.at:156`、`cosmokit-time.ts:137`、`time.spec.at:231`、`clone-equality.spec.at:81`、`cosmokit-index.ts:217-218`） | ✅ |

---

## 3. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | `export { type ... }` 边界分类 | `tools/dsh/verify.py:1097` 中 `scan_ts_imports` 对花括号内逐项 `type` 前缀识别限定为 `if kw == "import" and m_braces:`；若上游出现 `export { type Foo } from './bar'`（而非 `export type { Foo }`），将被保守归类为 `runtime` 导入而非 `type` | 非阻塞；保守归类不会漏检运行时边，可在后续 R2-B/R3 出现此类导出语法时扩展支持 `export` 花括号 `type` 项 |
| F-2 | S4（非阻塞） | 交付前置链接与流程状态 | `docs/designs/014-native-harness.md:47` 已提前写入 `[PLAN-011 报告](../reports/011-dsh-verify-contract.md)` 链接；`docs/plans/011-dsh-verify-contract.md:3,9` 仍为 `status: drafting`、`current_step: 0` | T-07 合入阶段生成 `docs/reports/011-dsh-verify-contract.md`，同步更新路线与 PLAN-011 状态并归档至 `docs/plans/archived/011-dsh-verify-contract.md` |

---

## 4. 交接建议

PLAN-011 在 committed baseline `58eaea992984a3bd88255fb187dc5064f7b854bb` 上通过全部 T-06 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-07（合入阶段）**：按 `AGENTS.md` 在 worktree 内执行 `wt-guard.ps1`、rebase 到最新 `main` 后再验 `wt-guard.ps1`、快进合回主检出并做落地复验、生成 `docs/reports/011-dsh-verify-contract.md`、更新 `docs/roadmaps/native-harness.md` 与 PLAN-011 状态并归档至 `docs/plans/archived/011-dsh-verify-contract.md`，随后清理 worktree 与分支。
