---
plan: PLAN-023
plan_id: PLAN-023
plan_revision: 1
stage: review
task_id: T-06
commit: 7e55c753a089ad0f4b364b9c1562b67633b6a10b
reviewed_commit: 7e55c753a089ad0f4b364b9c1562b67633b6a10b
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-16
---

# PLAN-023 独立复审报告 · 配置脱敏与 Schemastery 跨包签收

> **复审结论**：**`outcome: pass`**（`commit: 7e55c753a089ad0f4b364b9c1562b67633b6a10b`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[023-dsh-settings-redact.md](../plans/023-dsh-settings-redact.md)（`plan_id: PLAN-023`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05 独立重放、纯 Auto 零 FFI 与 `wt-guard` 卫生、桶导入边界与 `index.at` 延迟导出核查、`redact.toml`/`volatile.toml`/`types.toml`/`index.toml`/`test_dsh_010`·`011`·`017` 闭环核对、RC 源码逐分支审计、`$env:TEMP` 独立外部消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-023/auto-musk`（分支 `plan-023-dev`）
- **待审提交**：`7e55c753a089ad0f4b364b9c1562b67633b6a10b`（`dsh(023): settings redactSecrets, volatile-config line 67 closure & R2-B full V-05 pass`，18 files changed, +1556/-36）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`packages/settings/settings/src/redact.ts` blob `981e6731940b259c90125abca69b0cd262f3842b`；`packages/settings/settings/tests/redact.spec.ts` blob `60e732adf56b03f0ce88427498f85c683eb6a946`；`scripts/volatile-config.spec.ts` blob `75d2a5f1f60df22d26f7b74b82c318be31cdb170`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、锁文件或计划文件；未触碰主检出 `D:/autostack/auto-musk`；所有验证命令均在 `D:/autostack/.wt/musk-023/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 临时目录均已清理；唯一写入文件为本复审报告 `docs/reviews/023-dsh-settings-redact.md`。

---

## 1. 提交卫生、纯 Auto 与账本映射核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git rev-parse HEAD`：`7e55c753a089ad0f4b364b9c1562b67633b6a10b`
   - `git status -sb`：`## plan-023-dev`，复审启动时工作区干净（无未跟踪或未提交改动）。
   - `git show --stat HEAD`：18 个文件变更（`docs/designs/014-native-harness.md`、`docs/plans/023-dsh-settings-redact.md`、`packages/settings/settings/{pac.at,src/index.at,src/redact.at,tests/settings-redact.spec.at}`、`tests/test_dsh_{010,011,017,023}_*.py`、`tools/dsh/probes/settings-redact{,-types}.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/packages/settings/settings/src/redact.toml`、`upstream/maps/vendor/{cosmokit/src/{types,volatile},schemastery/src/index}.toml`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-023/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-023\auto-musk 下无任何 reparse point`（退出码 0，零 junction/symlink）。
   - `git ls-files "*use.rs*"`：返回 0 行（退出码 0，零 `use.rs`）。
   - `git grep -n 'extern "C"' -- packages/ vendor/ tools/ tests/`：无匹配（退出码 1，零 `extern "C"`，纯 Auto 实现、零 FFI）。
3. **跨包导入与最小桶重导出核对**：
   - [`packages/settings/settings/pac.at`](../../packages/settings/settings/pac.at) 声明 `dep "cosmokit" { path: "../../../vendor/cosmokit" }` 与 `dep "schemastery" { path: "../../../vendor/schemastery" }`。
   - [`packages/settings/settings/src/redact.at`](../../packages/settings/settings/src/redact.at#L5-L8) 第 5–8 行仅从 `cosmokit.index.*`（`JsKey`、`JsVal`）与 `schemastery.index.*`（`Schema`、`js_json_stringify`）导入，无任何内部模块绕过桶导入。
   - [`packages/settings/settings/src/index.at`](../../packages/settings/settings/src/index.at#L1-L10) 仅重导出脱敏相关最小桶符号（`SchemaNode`、`RedactedSecret`、`RedactedValue`、`is_record`、`redact_secrets_node`、`redact_secrets`），注释与 [`redact.toml`](../../upstream/maps/packages/settings/settings/src/redact.toml#L24-L26) `deferred_barrel_runtime` 明确登记其余运行时导出（`SettingsForms`、`SettingsConflictError`、`isVolatilePath`、`plainConfig`、`projectForm`、`volatileForm`）延迟至 R3+ Cordis & Loader 计划落地。
4. **`scripts/volatile-config.spec.ts` 17 项账本闭合与关联测试核查**：
   - [`upstream/maps/vendor/cosmokit/src/types.toml`](../../upstream/maps/vendor/cosmokit/src/types.toml#L195-L220) `[vitest_attribution]` 分项归属：`plan_004_tests`（1 项：line 121）+ `plan_009_tests`（2 项：lines 99, 133）+ `plan_022_tests`（13 项：lines 10, 32, 48–54 [7 项], 59, 76, 85, 146）+ `plan_023_tests`（1 项：line 67，与 `PLAN-022` `role` 元数据联立闭合）= `1 + 2 + 13 + 1 = 17`，`remaining_upstream_tests = 0`，零重复计数。
   - [`upstream/maps/vendor/cosmokit/src/volatile.toml`](../../upstream/maps/vendor/cosmokit/src/volatile.toml#L138-L246) 与 [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml#L49) 同步更新第 67 行归属与 17 项全闭合摘要，且独立区隔 `packages/settings/settings/tests/redact.spec.ts`（9/9）与 `scripts/volatile-config.spec.ts`（17/17）。
   - [`tests/test_dsh_010_cosmokit_index.py`](../../tests/test_dsh_010_cosmokit_index.py#L185-L190) 与 [`tests/test_dsh_017_package_lifetime.py`](../../tests/test_dsh_017_package_lifetime.py#L681-L684) 将原先仅累加 `plan_004_tests + plan_009_tests` 的硬编码更新为汇总全部 `plan_*_tests + remaining_upstream_tests == 17`，[`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py#L295-L298) 将 `unique_source_count` 从旧基线 `10` 更新为依据 `dsh.lock` 动态计算（纳入新增叶子 `023` 与虚拟叶子 `099`），均属适配已闭合账本的合理更新。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock#L245-L259) 注册 `[leaves."023"]`（`settings-redact`，`depends_on = ["010", "018", "019", "020", "021", "022"]`）；[`tools/dsh/verify.py`](../../tools/dsh/verify.py#L563-L597) 注册 `PLAN_SPECS["023"]`（`expected_vitest_count=9`、`expected_auto_cases=4`、`ts_use_rc_loader=True`、`auto_pac_deps` 含 `cosmokit`/`schemastery`/`settings`）。

---

## 2. 独立验证命令与实测输出（V-01～V-05）

### 2.1 `check-source` 与 `compare` 独立重放

| 命令 | 退出码 | 实测输出摘要 |
|---|---|---|
| `python -B tools/dsh/verify.py check-source 023 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=023 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=6` |
| `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41` |
| `python -B tools/dsh/verify.py check-source 022 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=022 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=6` |
| `python -B tools/dsh/verify.py compare 023 --repo D:/github/deepseek-harness --out-dir $env:TEMP\rev023-cmp` | `0` | `compare PASS plan=023 vitest=9/9 auto_cases=4 traces=5 bin_sha256=c6e2eb08f107a9a4` |

`compare 023` 回执（`compare-receipt.json`）逐项核对：
- `exits`：`pnpm_install=0`、`vitest=0`、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `vitest_total_count`：`9`、`vitest_pending_count`：`0`（`packages/settings/settings/tests/redact.spec.ts` 全 9 项均 `status: "passed"`；`compare 022` 在 `test_dsh_023` 内同步核对为 `17/17`，两套用例名集合完全不相交）
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`5`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案：`case_1_v01_adapter_containers_unset_and_falsy_values`、`case_2_v02_immutability_unknown_keys_and_malformed`、`case_3_v02_union_intersect_transform_and_dedup`、`case_4_v03_line67_volatile_roundtrip_and_barrel`）
- `binary_sha256`：`c6e2eb08f107a9a4c6ba50b9bf70e126e2f640b222ec1c0cd56511f79b37a332`
- `ts_resolved_imports`：同时解析 `@deepseek-ai/dsh-settings`（`packages/settings/settings/src/index.ts`）、直接 `./redact.ts`（`packages/settings/settings/src/redact.ts`）与 `@deepseek-ai/schemastery`（`vendor/schemastery/src/index.ts`）。
- `auto_consumed_files`：独立加载 `cosmokit`（`pac.at` + 7 个 `src/*.at`）、`schemastery`（`pac.at` + `src/index.at`）、`settings`（`pac.at` + `src/index.at` + `src/redact.at`）与 `app`（`tests/settings-redact.spec.at`）。
- **指标区隔说明**：`redact.spec.ts` `9/9` 与 `volatile-config.spec.ts` `17/17` 仅报告上游 TS Vitest 原测通过状态；Auto 端覆盖率由原生 A2R 构建与双端 4 案 5 步 trace 比对、`test_dsh_023` 编译/变异负控及外部包实测独立证明，未将 TS Vitest 通过数冒充为 Auto 覆盖率。

### 2.2 `unittest` 验收与账本回归测试

| 测试命令 | 退出码 | 实测结果 |
|---|---|---|
| `python -B -m unittest -v tests/test_dsh_023_settings_redact.py` | `0` | `Ran 4 tests in 694.469s — OK`（`test_v01_check_source_positive_and_negative`、1 正 3 负；`test_v02_compare_parity_9_and_17_separate_vitest_reports` 9/9 + 17/17；`test_v03_compile_positive_and_negative_ts_and_auto` `tsc` 1 正 3 负 + Auto 1 正 3 负；`test_v03_four_mandatory_mutation_negative_controls` 4 项变异负控均失败） |
| `python -B -m unittest -v tests/test_dsh_011_verify_contract.py` | `0` | `Ran 4 tests in 95.062s — OK`（含动态 `unique_source_count` 校验） |
| `python -B -m unittest -v tests.test_dsh_010_cosmokit_index.Plan010CosmokitIndexVerificationTest.test_v04_r2a_completeness_no_double_count_and_vitest_ledger` | `0` | `Ran 1 test in 117.363s — OK`（`types.toml` 17 项闭环与 `001..010` `check-source`） |
| `python -B -m unittest -v tests.test_dsh_017_package_lifetime.Plan017PackageLifetimeTest.test_v04_windows_working_set_sampling_seven_counterexamples_and_vitest_ledger` | `0` | `Ran 1 test in 4.693s — OK`（`types.toml` 17 项闭环与 7 唯一 Cosmokit 文件） |

*(注：`011` 不属于 `verify.py` 的 `PLAN_SPECS` 计划编号，`check-source 011` 按设计报 `unsupported plan id`，其合同由 `tests/test_dsh_011_verify_contract.py` 覆盖；其余全仓 `test_dsh_*.py` 未在本次复审中全量重跑，仅验证上述与 PLAN-023 直接及账本相关的测试集。)*

---

## 3. RC 源码逐分支审计结论

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb:packages/settings/settings/src/redact.ts`（第 1–116 行）与 `src/index.ts`（第 15–16 行）逐分支核查 [`packages/settings/settings/src/redact.at`](../../packages/settings/settings/src/redact.at)：

1. **`meta.role === 'secret'` 优先于容器类型与 `set` 真值语义（[`redact.at`](../../packages/settings/settings/src/redact.at#L91-L106)）**：
   - `walk` 先拦截 `node` 为 `undefined`/`null` 并直接返回 `value`（对应 RC 第 52 行）；随后立即检查 `meta.role == "secret"`（早于 `type` 分支），确保即便是 `z.object(...).role('secret')` 也作为单一不透明密钥叶节点整体剥离。
   - `is_set = value.tag() != undef_tag`（对应 RC 第 54 行 `value !== undefined`），严格区分 `null`、`false`、`""`、`0`（均计 `set: true`）与 `undefined`/缺键（`set: false`）。
2. **`object` 容器的未知键保留、未设置槽位枚举与空源恒等返回（[`redact.at`](../../packages/settings/settings/src/redact.at#L114-L153)）**：
   - `has_source = is_record(value.share())`；仅当 `has_source` 为真时拷贝不在 `props` 中的未知键，保持输入不被篡改。
   - 遍历 `props` 全部声明属性（即使 `!has_source` 或 `source` 缺键，也传 `JsVal.of_undefined()` 递归枚举内层 secret 槽位），仅将非 `undefined` 的 `stripped` 写回 `rebuilt`。
   - 当 `!has_source && rebuilt.own_enumerable_string_keys().len() == 0` 时返回原 `value`（对应 RC 第 72 行：`undefined` 根返回 `undefined`、错类型非记录根透传原值且不凭空捏造空对象）。
3. **`dict` / `array` / 缺失关系映射 / 错类型容器透传（[`redact.at`](../../packages/settings/settings/src/redact.at#L155-L191)）**：
   - `dict` 对非 `is_record` 值透传原值；否则仅遍历实际自有键，`inner` 缺失时 `walk` 原样返回条目值从而保留浅拷贝；`stripped != undefined` 时写入 `rebuilt`。
   - `array` 对非 `JS_ARRAY` 值透传原值；否则以 `JsVal.of_sparse_array(alen)` 预分配，仅对 `arr_has_slot(ai)` 槽位传入 `ai.to(Str)` 递归并写入 `stripped`（保留稀疏孔位语义并对应 JS `Array.prototype.map`）。
4. **`union` / `intersect` 顺序折叠与 `transform` 解包（[`redact.at`](../../packages/settings/settings/src/redact.at#L193-L209)）**：
   - `union` 与 `intersect` 在 `list` 为数组时按序将 `current` 依次折叠传入所有分支（`list` 缺失时直接返回 `value`）；`transform` 递归进入 `node.get_str("inner")`。
5. **`JSON.stringify(path)` 去重、防点号碰撞、首序保留与 `set` 取或（[`redact.at`](../../packages/settings/settings/src/redact.at#L214-L280)）**：
   - `redact_secrets_node` 对 `secrets` 按 `js_json_stringify(parr)` 键去重（`["a.b"]` 序列化为 `["a.b"]` 而 `["a","b"]` 序列化为 `["a","b"]`，不发生点号拼接碰撞），首次出现记录插入顺序并保存位置索引 `hit`，后续同键命中时原位更新 `merged_set = sec_set || pos_vals.get(hit).set` 保持首序与 OR 合并；每次调用均新建 `secrets`/`pos_keys`/`pos_vals`，连续调用零残留。

---

## 4. `$env:TEMP` 独立外部消费者包实测

在 `$env:TEMP` 下创建独立临时目录（`rev023-ext-*`，`TemporaryDirectory` 退出时自动清理），复制仓库布局 `pkgs/vendor/cosmokit`、`pkgs/vendor/schemastery`、`pkgs/packages/settings/settings`，并在独立消费者 `app` 中同时导入 `settings.index.*` 与 `settings.redact.*`，以 `AUTO_ACE_RUST=ace` 与 `AUTO_ACE_RUST_PROOF` 编译并运行原生可执行文件：

- **编译与 A2R 证明**：`BUILD_EXIT: 0`、`RUSTC_EXIT: 0`、`RUN_EXIT: 0`；`PROOF: {"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`。
- **(a) 缺失/未设置字段**：`undefined` 根返回 `value === undefined`（`undef_tag=true`）且记录 `[{"path":["topSecret"],"set":false},{"path":["sub","token"],"set":false}]`；缺少 `sub` 子对象时 `value` 仅含 `{"title":"keep"}`（不捏造 `sub: {}`）且枚举两个 `set: false` 路径。
- **(b) 重复声明 + `["a.b"]` vs `["a","b"]` 防碰撞 + `set` 取或 + 假值区分**：输出 `PROBE_B` 含独立 `["dot","a.b"]`（`set: true`）与 `["seg","a","b"]`（`set: false`），`falsy` 中 `0`/`""`/`null` 均为 `set: true` 而 `undefined` 为 `set: false`；双分支重复声明路径 `["x"]` 合并为单条 `{"path":["x"],"set":true}`（`PROBE_B_OR`）。
- **(c) 多分支 `union` + `intersect` + `transform`**：`PROBE_C` 返回 `{"value":{"u":{"keep":"ok"},"i":{"pub":"vis"},"t":{"tf_pub":"tpub"}},"secrets":[{"path":["u","s1"],"set":true},{"path":["u","s2"],"set":true},{"path":["i","i1"],"set":true},{"path":["i","i2"],"set":true},{"path":["t","tf_sec"],"set":true}]}`，确认全分支而非仅首分支生效。
- **(d) 冻结对象输入不可变性**：`frozen_root` 与冻结子对象 `sub` 在脱敏后原件仍保留 `topSecret == "frozen-top"` 与 `sub.token == "keep-me"`（`PROBE_D_ORIG_OK=true|REC=true`），输出仅含 `{"extra":"stay","sub":{}}`。
- **(e) 第 67 行 `schema_to_json_str` -> `schema_from_json_str` 往返脱敏**：经 `settings.index.redact_secrets`（`PROBE_E_IDX`）与 `settings.redact.redact_secrets_node`（`PROBE_E_NODE`）均一致返回 `{"value":{"block":{"title":"public"}},"secrets":[{"path":["block","apiKey"],"set":true}]}`。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **未知属性键检查 `has_own` vs `in`**：[`packages/settings/settings/src/redact.at`](../../packages/settings/settings/src/redact.at#L125) 使用 `!props.has_own(JsKey.str(k.clone()))` 判断输入键是否未在 `object` 的 `dict` 中声明，而 RC [`redact.ts`](../../packages/settings/settings/src/redact.ts#L64) 第 64 行使用 `if (key in properties) continue`。对于正常配置键两者等价；仅在极端的原型链污染/保留属性名键（如输入自有属性名恰为 `"toString"`/`"constructor"` 且未在 `dict` 声明）时 `in` 会视其存在于 `Object.prototype`，后续若需百分百对齐原型链语义可按需补查原型链，当前不影响配置场景。
2. **`settings.index` 其余运行时导出延续规划**：[`packages/settings/settings/src/index.at`](../../packages/settings/settings/src/index.at#L1-L3) 当前按 PLAN-023 范围导出最小脱敏桶，`SettingsForms`/`SettingsConflictError` 等表单投影与配置编辑运行时导出已在 [`redact.toml`](../../upstream/maps/packages/settings/settings/src/redact.toml#L25) 明确挂账至后续 R3+ Cordis & Loader 计划。
