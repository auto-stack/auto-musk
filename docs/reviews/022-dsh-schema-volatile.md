---
plan: PLAN-022
plan_id: PLAN-022
plan_revision: 1
stage: review
task_id: T-06
commit: 67f917d144f9ac66ed992ebd913f76a2942b95a8
reviewed_commit: 67f917d144f9ac66ed992ebd913f76a2942b95a8
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-16
---

# PLAN-022 独立复审报告 · Volatile 位置检查与真实 Config 联验

> **复审结论**：**`outcome: pass`**（`commit: 67f917d144f9ac66ed992ebd913f76a2942b95a8`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 3 项非阻塞提示）。

- **Plan**：[022-dsh-schema-volatile.md](../plans/022-dsh-schema-volatile.md)（`plan_id: PLAN-022`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05 独立重放、纯 Auto 零 FFI 与 `wt-guard` 卫生、`cosmokit.index.*` 桶导入边界、`index.toml`/`dsh.lock`/`verify.py` 核对、RC 源码逐分支审计、`$env:TEMP` 独立外部消费者包对端/静态类型/共享节点双向实测）
- **Worktree**：`D:/autostack/.wt/musk-022/auto-musk`（分支 `plan-022-dev`）
- **待审提交**：`67f917d144f9ac66ed992ebd913f76a2942b95a8`（`dsh(022): schemastery volatile placement checks, mode projection & Config integration`，10 files changed, +2073/-45）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/schemastery/src/index.ts` blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`；`scripts/volatile-config.spec.ts` blob `75d2a5f1f60df22d26f7b74b82c318be31cdb170`；`scripts/volatile-config.fixture.ts` blob `a10df387fd81d31f0380f6a6ed41d3b838485fca`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、计划或设计文件；未触碰主检出 `D:/autostack/auto-musk`；所有验证命令均在 `D:/autostack/.wt/musk-022/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 临时目录均已清理；唯一写入文件为本复审报告 `docs/reviews/022-dsh-schema-volatile.md`。

---

## 1. 提交卫生、纯 Auto 与映射核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git rev-parse HEAD`：`67f917d144f9ac66ed992ebd913f76a2942b95a8`
   - `git status -sb`：`## plan-022-dev`，复审启动时工作区干净（无未跟踪或未提交改动）。
   - `git show --stat HEAD`：10 个文件变更（`docs/designs/014-native-harness.md`、`docs/plans/022-dsh-schema-volatile.md`、`tests/test_dsh_022_schema_volatile.py`、`tools/dsh/probes/schema-volatile-types.ts`、`tools/dsh/probes/schema-volatile.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/vendor/schemastery/src/index.toml`、`vendor/schemastery/src/index.at`、`vendor/schemastery/tests/schema-volatile.spec.at`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-022/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-022\auto-musk 下无任何 reparse point`（退出码 0，零 junction/symlink）。
   - `git ls-files "*use.rs*"`：返回 0 行（退出码 0，零 `use.rs`）。
   - `git grep -n 'extern "C"' -- vendor/ tools/ tests/`：无匹配（退出码 1，零 `extern "C"`，纯 Auto 实现、零 FFI）。
3. **桶导入与映射契约核对**：
   - [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at#L6-L27) 第 6–27 行共 22 条 `use`，全部来自 `cosmokit.index.*`（在 021 原有 18 条基础上新增 `Volatile`、`create_volatile`、`is_volatile`、`volatile_get`），全文件无其他 `use` 语句或绕过桶导入。
   - [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml#L1-L727) 顶层 `status = "ported"`、无 `[deferred]` 节；注册 `[plans."022"]`、6 项 `plan = "022"` `[[symbols]]`（`Schema.prototype.volatile`->`Schema.volatile`、`validateVolatileSchema`->`validate_volatile_schema`、`checkedVolatile`->`SchemaOptions.with_checked_volatile`、`SchemaOutput`->`TypedSchema`、`SchemaMode.volatile`->`set_volatile_mode`、`SchemaMeta.volatile`->`SchemaMeta.volatile`）与 4 项 `[[tests]]`，并明确记录 `scripts/volatile-config.spec.ts` 17 项用例归属（16 项直覆 + 第 67 行 `role` 检查与 `PLAN-023` `redactSecrets` 共担）。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock#L229-L243) 注册 `[leaves."022"]`（`schemastery-volatile`，`depends_on = ["004", "009", "010", "018", "019", "020", "021"]`，`source_blob = "6edc132c49e2d0a2d845ddd00a8dae7d2d525380"`）。
   - [`tools/dsh/verify.py`](../../tools/dsh/verify.py#L528-L562) 注册 `PLAN_SPECS["022"]`（`expected_vitest_count=17`、`expected_auto_cases=4`、`expected_case_steps` 含 4 案共 7 步、`ts_use_rc_loader=True`、`auto_pac_deps=(("cosmokit","vendor/cosmokit"),("schemastery","vendor/schemastery"))`、`forbidden_tokens=("use.rs", "extern \"C\"")`）。

---

## 2. 独立验证命令与实测输出（V-01～V-05）

### 2.1 `check-source` 与 `compare` 全量回归（`022`、`004`、`009`、`010`、`018`～`021`）

| 编号 | `check-source` 退出码与输出 | `compare` 退出码与回执摘要 |
|---|---|---|
| `022` | `0` · `check-source PASS plan=022 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=6` | `0` · `compare PASS plan=022 vitest=17/17 auto_cases=4 traces=7 bin_sha256=c52960ee0ba076da` · `type_probe=0`, `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `004` | `0` · `check-source PASS plan=004 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9` | `0` · `compare PASS plan=004 vitest=1/1 auto_cases=5 traces=8 bin_sha256=698afc965a50ba07` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `009` | `0` · `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2` | `0` · `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=6 bin_sha256=98e622d53ce27f63` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `010` | `0` · `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41` | `0` · `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=477c54ad8dad1b79` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `018` | `0` · `check-source PASS plan=018 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=20` | `0` · `compare PASS plan=018 vitest=skip(probe) auto_cases=3 traces=13 bin_sha256=b610e652c6db9c2f` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `019` | `0` · `check-source PASS plan=019 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` | `0` · `compare PASS plan=019 vitest=skip(probe) auto_cases=3 traces=11 bin_sha256=a32c3f0229fc1525` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `020` | `0` · `check-source PASS plan=020 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14` | `0` · `compare PASS plan=020 vitest=skip(probe) auto_cases=4 traces=14 bin_sha256=41ad34913931104b` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `021` | `0` · `check-source PASS plan=021 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=16` | `0` · `compare PASS plan=021 vitest=skip(probe) auto_cases=4 traces=9 bin_sha256=5d87e6e4dd45c0c8` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |

`compare 022` 回执（`compare-receipt.json`）核对：
- `exits`：`pnpm_install=0`、`vitest=0`、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `vitest_total_count`：`17`、`vitest_pending_count`：`0`（`scripts/volatile-config.spec.ts` 全部 17 项均 `status: "passed"`）
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`7`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案：`case_1_v01_config_defaults_simplify_autofix_and_freeze`、`case_2_v02_seven_placements_and_shared_node_seen`、`case_3_v03_repeat_lazy_metafree_date_and_role`、`case_4_v04_line99_config_deep_equal_and_121_133`）
- `binary_sha256`：`c52960ee0ba076daf251447b71f4a3aec1f1b7821a4ec2abe431afce0fc29b28`
- `ts_resolved_imports`：`@deepseek-ai/schemastery` -> `vendor/schemastery/src/index.ts`，`@deepseek-ai/cosmokit` -> `vendor/cosmokit/src/index.ts`（含 `array.ts`、`misc.ts`、`types.ts`、`volatile.ts`、`string.ts`、`time.ts`）
- `auto_consumed_files`：独立加载 `cosmokit`（`vendor/cosmokit/pac.at` 及 7 个 `src/*.at`）、`schemastery`（`vendor/schemastery/pac.at` + `vendor/schemastery/src/index.at`）与 `app`（`vendor/schemastery/tests/schema-volatile.spec.at`）。

### 2.2 `unittest` 验收套件

执行命令：`python -B -m unittest -v tests/test_dsh_022_schema_volatile.py`
- **退出码**：`0`
- **结果**：`Ran 4 tests in 930.115s` — `OK`
  - `test_v01_check_source_positive_and_negative`：ok（`check-source 022` 正例 6 符号、`manifests=397`、`vendor=9` + 错误 `--commit HEAD`、重命名 `validate_volatile_schema`、绕过桶导入 3 项负控）
  - `test_v02_compare_parity_vitest_17_and_live_config_wire`：ok（`compare 022` Vitest `17/17`、`type_probe=0`、7 步全同、`engine=="a2r"`、`legacy_dispatches==0` + TS RC `Config.toJSON()` 线载实测）
  - `test_v03_compile_positive_and_negative_ts_and_auto`：ok（TS `tsc` 1 正 3 负 + Auto 跨包 1 正 3 负编译控）
  - `test_v04_three_mandatory_mutation_negative_controls`：ok（`drop-blocked-dimension-in-seen`、`ignore-before-volatile-check`、`absent-volatile-becomes-null` 3 项变异负控均触发失败）

---

## 3. RC 源码逐分支审计结论

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb:vendor/schemastery/src/index.ts`（第 1–252、422–458、480–530、640–647、758–770 行）逐分支核查 [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at)：

1. **`Schema.volatile()`、`SchemaMeta.volatile()` 与类型模式投影（[`index.at`](../../vendor/schemastery/src/index.at#L30-L56)、[`L296-L307`](../../vendor/schemastery/src/index.at#L296-L307)、[`L390-L393`](../../vendor/schemastery/src/index.at#L390-L393)、[`L696-L701`](../../vendor/schemastery/src/index.at#L696-L701)、[`L724-L751`](../../vendor/schemastery/src/index.at#L724-L751)）**：
   - `Schema.volatile()` 先查 `self.meta().volatile()`，重复包装时调用 `throw_plain_error("TypeError", "volatile schema is already wrapped")` 抛出 `TypeError`（而非 `ValidationError`），否则通过 `self.extra("volatile", JsVal.of_bool(true))` 不可变写入。
   - `ModePlain`/`ModeDefined`/`ModeVolatile`/`ModeVolatileDefined`、`set_required_mode`/`set_volatile_mode` 与 `TypedSchema<S, T, M>.call_volatile` 在编译期对应 RC 第 121–205、245–250 行的 `SchemaMode`/`SetRequired`/`SchemaOutput`。
2. **双态迭代 `validate_volatile_schema`（[`index.at`](../../vendor/schemastery/src/index.at#L4120-L4228)）**：
   - 维护 `seen_false` 与 `seen_true` 两个按 `cur_s.raw` 引用同一性（`seen_contains_raw`）去重的访问集，等价于 RC 第 488–492 行的 `Map<Schema, Set<boolean>>`，使同一 `Schema` 节点可分别在 `blocked=false` 与 `blocked=true` 两状态下被访问而不会相互屏蔽。
   - 当 `is_vol && cur_blocked` 时以当前 `cur_path` 抛出 `ValidationError`（`"volatile fields require a fixed object path without an enclosing volatile field"`）。
   - `dict` 子项继承 `nested = cur_blocked || is_vol`；`sKey` 压入 `'<key>'` 且 `blocked=true`；`inner`（当 `schema_type != "lazy" || ins.is_schema_instance()`）压入 `'*'` 且 `blocked=true`；`list` 下标压入 `li.to(Str)` 且 `blocked=true`；通过 `pending` 逆序入栈保持与 RC 递归一致的前序遍历次序。
3. **`checked_volatile` 时序、`FR_RESOLVE` phase 4 与 `ValidationError` 去前缀映射（[`index.at`](../../vendor/schemastery/src/index.at#L4246-L4285)、[`L4461-L4499`](../../vendor/schemastery/src/index.at#L4461-L4499)）**：
   - `FR_RESOLVE` phase 0 在 `!fr.has_schema` 之后、`has_ignore` 与 phase 2 `is_nullable(cur_data)` 之前先检查 `!fr.options.checked_volatile`，执行 `validate_volatile_schema(vs_chk, vp, false)` 并置位 `checked_volatile=true`（对应 RC 第 517–520 行），确保即使输入缺字段或被 `ignore` 跳过仍校验非法位置。
   - 若 `fr.schema.meta().volatile()` 为真，克隆句柄并覆写内层 `volatile=false`，以 `checked_volatile=true` 递归解析后进入 phase 4：调用 `create_volatile(ret_res.value.share())` 并保留 `has_adapted`/`adapted`；若 `create_volatile` 抛出（如 `Date`/循环引用），剥离前导 `"TypeError: "` 后按 `fr.options`（含原始 `path_ref`）重建 `ValidationError`（对应 RC 第 521–529 行，避免双重 `"TypeError: "` 前缀）。
4. **`FR_OBJECT` autofix、`FR_LAZY` 水合后复检与 `schema_simplify_impl` 解包（[`index.at`](../../vendor/schemastery/src/index.at#L4760-L4771)、[`L5130-L5154`](../../vendor/schemastery/src/index.at#L5130-L5154)、[`L3206-L3210`](../../vendor/schemastery/src/index.at#L3206-L3210)）**：
   - `FR_OBJECT` phase 2 在 `!ret_ok && fr.options.autofix` 时删除错误键后，若 `fr.pending_child_s.meta().volatile()` 则用 `create_volatile(def_val)` 重新包装默认值（对应 RC 第 767–769 行）。
   - `FR_LAZY` phase 1 完成 `lazy_cb(bname)`、`merge_lazy_meta` 与 `inner` 缓存后，立即以 `blocked=true` 调用 `validate_volatile_schema(lv_s, lv_p, true)`（对应 RC 第 644 行）。
   - `schema_simplify_impl` 入口先判断 `is_volatile(cur_v.share())` 并用 `volatile_get(cur_v)` 解包（对应 RC 第 423 行）。

---

## 4. `$env:TEMP` 独立外部消费者包实测

在 `$env:TEMP` 下创建独立临时目录（`rev022-ext-*`，测试结束后由 `TemporaryDirectory` 自动删除），新建依赖工作树 `vendor/cosmokit` 与 `vendor/schemastery` 且仅通过 `cosmokit.index.*` / `schemastery.index.*` 导入的独立 Auto 包，使用 `AUTO_ACE_RUST=ace` 与 `AUTO_ACE_RUST_PROOF` 编译执行：

- **A2R 证明**：`PROOF={"schema": "auto.plan982.rust.proof/1", "engine": "a2r", "a2r_dispatches": 1, "legacy_dispatches": 0}`。
1. **共享节点破坏单一 visited 缓存（双键序）**：
   - 同一 `shared_vol = schema_string().volatile()` 同时挂于合法字段 `left` 与非法数组 `right: schema_array(shared_vol)`，分别构造 `left` 在前、`right` 在前两套对象并传入 `{}`；实测两套均抛 `ValidationError` 且消息包含 `$.right.*`（输出 `SHARED|lr=true|rl=true`）。
2. **命令式构造 + TS RC `Config.toJSON()` 双路径 `Config` 实测**：
   - 隔离 TS RC `9c2670d3` 序列化 `Config`（含 `fixed`、`title`、`optional`、`nested.count`、`group.list`）并输出线载 JSON；Auto 端同时构造命令式 `build_imp_cfg()` 与 `schema_from_json_str(wire)`，均验证：默认值（`fixed=="fixed"`、`title.get()=="hello"`、`optional.get()===undefined`、`nested.count.get()==1`、`group.get().list==[]`）、`simplify(Config({}))===null`、`Config({title:"changed"})` 简化为 `{"title":"changed"}`、`autofix` 将 `nested.count=-5` 与 `title=999` 修正为 `1` 与可挥发 `"hello"`、快照隔离（修改原输入 `list.push("b")` 不影响 `group.get()`，且 `group.get()` 与 `list` 均冻结、原地 `push` 抛错、`Object.keys(group)==["get"]`）（输出 `CFG|imp|ok=true`、`CFG|wire|ok=true`）。
3. **`ValidationError` 路径保留**：
   - `z.object({ block: z.object({ when: z.date().volatile() }) })` 输入 `{ block: { when: Date(0) } }` 抛出 `ValidationError` 且保留 `$.block.when`（无 `"TypeError:"` 双前缀）；`z.object({ lazy: z.lazy(...) })` 惰性水合含 `volatile` 节点抛出 `ValidationError` 且保留 `$.lazy`（输出 `PATHS|date=true|lazy=true`）。
4. **静态类型正反编译验证**：
   - `TypedSchema<Str, Str, ModeVolatileDefined>.wrap(..., set_volatile_mode(MODE_DEFINED)).call_volatile(...)` 赋值 `Volatile<Str>` 编译并运行返回 `TYPED|v1=live|v2=req`；将 `TypedSchema<Str, Str, ModeVolatile>` 赋值给 `TypedSchema<Str, Str, ModeVolatileDefined>` 在独立负控包编译失败（`NEG_COMPILE_EXIT=1`）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`validate_volatile_schema` 的 `seen` 线性查重**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at#L4108-L4153) 当前用 `seen_false`/`seen_true` 数组配合 `seen_contains_raw` 线性扫描比对 `cur_s.raw` 引用；对典型配置 Schema 图足够且逻辑直观，若后续接入超大型共享 Schema 图可评估复用意图哈希集合优化为 $O(1)$ 查重。
2. **`scripts/volatile-config.spec.ts` 第 67 行跨计划共担边界**：本计划已在 [`schema-volatile.spec.at`](../../vendor/schemastery/tests/schema-volatile.spec.at#L461-L483) 完整验证序列化的 `type`/`volatile`/`role('secret')` 元数据保留，而 `redactSecrets` 调用链路按路线规划交由 `PLAN-023`（`packages/settings/settings/src/redact.ts`）最终闭合。
3. **Cordis `Volatile` 重导出与下游消费**：[`docs/plans/022-dsh-schema-volatile.md`](../plans/022-dsh-schema-volatile.md#L106) §10 已登记当前外部静态类型联验使用 `cosmokit.index.Volatile` 与 `schemastery.index.TypedSchema`，`@deepseek-ai/cordis` 包级重导出将在 Cordis 对应计划中统一接入验证。
