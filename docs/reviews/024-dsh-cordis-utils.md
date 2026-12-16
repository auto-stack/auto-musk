---
plan: PLAN-024
plan_id: PLAN-024
plan_revision: 1
stage: review
task_id: T-06
commit: da10e54c4b34d0d5008d810d2215d6266c02246a
reviewed_commit: da10e54c4b34d0d5008d810d2215d6266c02246a
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-16
---

# PLAN-024 独立复审报告 · Cordis 工具底座、可释放列表、代理追踪与错误栈合成

> **复审结论**：**`outcome: pass`**（`commit: da10e54c4b34d0d5008d810d2215d6266c02246a`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 3 项非阻塞提示）。

- **Plan**：[024-dsh-cordis-utils.md](../plans/024-dsh-cordis-utils.md)（`plan_id: PLAN-024`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04 核验、独立重放 `check-source 024/010`、`compare 024` 与 `test_dsh_024_cordis_utils.py`、纯 Auto 零 FFI 与 `wt-guard` 卫生、桶导入边界与 `cosmokit` 40 项桶不变性核查、RC 源码逐分支审计、`utils.toml` `[gaps]` 诚实性核查、`$env:TEMP` 独立外部消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-024/auto-musk`（分支 `plan-024-dev`）
- **待审提交**：`da10e54c4b34d0d5008d810d2215d6266c02246a`（`dsh(024): port vendor/cordis/src/utils.ts & extend JsVal function prototype support`，13 files changed, +3629/-42）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/cordis/src/utils.ts` blob `07f52e6477b2ecd7cc402c3025468c959cad7271`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、锁文件或计划文件；未触碰主检出 `D:/autostack/auto-musk`；所有验证命令均在 `D:/autostack/.wt/musk-024/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 临时目录（含 `rev024-cmp` 与 `rev024-ext-*`）均已清理；唯一写入文件为本复审报告 `docs/reviews/024-dsh-cordis-utils.md`。

---

## 1. 提交卫生、纯 Auto 与包边界核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git -C D:/autostack/.wt/musk-024/auto-musk rev-parse HEAD`：`da10e54c4b34d0d5008d810d2215d6266c02246a`
   - `git status -sb`：`## plan-024-dev`，复审启动时工作区干净（无未跟踪或未提交改动）。
   - `git show --stat HEAD`：13 个文件变更（`docs/plans/024-dsh-cordis-utils.md`、`docs/roadmaps/native-harness.md`、`tests/test_dsh_024_cordis_utils.py`、`tools/dsh/probes/cordis-utils{,-types}.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/licenses/cordis-LICENSE`、`upstream/maps/vendor/cordis/src/utils.toml`、`vendor/cordis/{pac.at,src/utils.at,tests/utils.spec.at}`、`vendor/cosmokit/src/misc.at`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-024/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-024\auto-musk 下无任何 reparse point`（退出码 0，零 junction/symlink）。
   - `git ls-files "*use.rs*"` 及全 `vendor/`、`packages/` 递归扫描 `use.rs`：返回 0 行（零 `use.rs`）。
   - `rg -n 'extern "C"'` 与 `git grep -n 'extern "C"' -- packages/ vendor/ tools/ tests/`：无匹配（退出码 1，纯 Auto 实现、零 FFI）。
3. **跨包依赖与桶导入边界核对**：
   - [`vendor/cordis/pac.at`](../../vendor/cordis/pac.at#L1-L7) 仅声明 `dep "cosmokit" { path: "../cosmokit" }`，无其他依赖。
   - [`vendor/cordis/src/utils.at`](../../vendor/cordis/src/utils.at#L5-L13) 第 5–13 行仅从 `cosmokit.index.*` 导入（`JsVal`、`JsKey`、`JsSymbol`、`is_nullable`、`define_property`、`define_property_str`、`define_accessor`、`js_get_prototype_of`、`js_number_to_string`），未绕过桶导入内部模块。
   - [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at#L1-L147) 保持原有 Cosmokit 桶导出不变，新增函数属性/原型链能力全部挂在 `JsVal` 上（含 `of_func_kind`、`set_proto`/`set_null_proto`、`weak_identity_key`、`func_kind`、`has_func_prototype`、`set_prop_with_receiver` 等），`check-source 010` 保持 41 符号全通过。
4. **锁文件、`verify.py` 与 `[gaps]` 诚实性核查**：
   - [`upstream/dsh.lock`](../../upstream/dsh.lock#L261-L275) 注册 `[leaves."024"]`（`cordis-utils`，`depends_on = ["010"]`，`source_blob = "07f52e6477b2ecd7cc402c3025468c959cad7271"`）。
   - [`tools/dsh/verify.py`](../../tools/dsh/verify.py#L599-L633) 注册 `PLAN_SPECS["024"]`（`expected_vitest_count=0`、`expected_auto_cases=4`、`ts_use_rc_loader=True`、`ts_typeprobe_relaxed_any=True`、`auto_pac_deps` 含 `cosmokit` 与 `cordis`）。
   - [`upstream/maps/vendor/cordis/src/utils.toml`](../../upstream/maps/vendor/cordis/src/utils.toml#L136-L138) `[gaps]` 诚实记录两项语言/运行时表示差异：`js_proxy_callables_and_stacks`（Auto 无内建 JS Proxy / Promise / V8 `Error.stack` 自省，以确定性 proxy trap 分发、同步/已决/已拒 `JsThenable`、合成栈帧采集及完整 `handle_error` 拼接实现，并记录 `vendor/cosmokit/src/misc.at` 扩展不改 40 项桶导出）与 `auto_fn_collections_and_returns`（存储回调以 `pub spec JsCallable` 建模、`build_outer_stack` 返回供应器以 `pub type OuterStackFn` 建模）。

---

## 2. 独立验证命令与实测输出

### 2.1 `check-source` 与 `compare 024` 独立重放

| 命令 | 退出码 | 实测输出摘要 |
|---|---|---|
| `python -B tools/dsh/verify.py check-source 024 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=024 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=12` |
| `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41` |
| `python -B tools/dsh/verify.py compare 024 --repo D:/github/deepseek-harness --out-dir $env:TEMP\rev024-cmp` | `0` | `compare PASS plan=024 vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=0988a0231982a3fa` |

`compare 024` 回执（`compare-receipt.json`）逐项核对：
- `exits`：`pnpm_install=0`、`vitest=null`（`utils.ts` 无独立上游单测，按设计走探针驱动）、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`8`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案：`case_1_v01_disposable_list_and_symbols`、`case_2_v02_constructors_objects_and_prototypes`、`case_3_v03_with_props_traceable_shadow_and_callable`、`case_4_v04_stack_splicing_and_compose_error`）
- `binary_sha256`：`0988a0231982a3fa039a178ca3604b16d7be73a2dd8f8efbdc5e39f386f40a6f`
- `ts_resolved_imports`：直接从冻结 RC 解析 `./rc/vendor/cordis/src/utils.ts` 及 `@deepseek-ai/cosmokit`（`vendor/cosmokit/src/index.ts` 与 6 个子模块）。
- `auto_consumed_files`：独立加载 `cosmokit`（`pac.at` + 7 个 `src/*.at`）、`cordis`（`pac.at` + `src/utils.at`）与 `app`（`vendor/cordis/tests/utils.spec.at`）。
- 临时目录 `$env:TEMP\rev024-cmp` 已清理删除。

### 2.2 `unittest` 验收与变异负控

| 测试命令 | 退出码 | 实测结果 |
|---|---|---|
| `python -B -m unittest -v tests/test_dsh_024_cordis_utils.py` | `0` | `Ran 4 tests in 424.233s — OK` |

逐项通过详情：
- `test_v01_check_source_positive_and_negative`：正例（397 manifests / 9 vendor / 12 symbols / `source_blob=07f52e6477b2ecd7cc402c3025468c959cad7271`）+ 3 负例（错误 commit、缺失导出符号 `is_constructor`、绕过桶改为 `use cosmokit.misc.JsVal`）均按预期失败拦截。
- `test_v02_compare_parity_and_rc_loader`：`first_diff=None`、`type_probe=0`、`auto_cases == ts_cases`（4 案 8 步）、`engine="a2r"`、`legacy_dispatches=0`。
- `test_v03_ts_and_auto_cross_package_positive_and_negative`：`tsc` 正例 + 3 负例（`non-weakkey-push`、`wrong-tracker-field`、`wrong-symbol-type`）全过/拦截；Auto 跨包正例（`V03_024_POS_OK`）+ 3 负例（`wrong-arg-push-raw`、`wrong-tracker-type`、`missing-cordis-export`）全过/拦截。
- `test_v04_four_mandatory_mutation_negative_controls`：4 项变异负控（`clear-forward-instead-of-reverse`、`generator-treated-as-constructor`、`with-props-intercepts-constructor`、`handle-error-skips-anonymous-collapse`）全部导致 `compare 024` 失败。

---

## 3. RC 源码与 Cosmokit 扩展逐分支审计

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb:vendor/cordis/src/utils.ts`（第 1–318 行）逐模块核查 [`vendor/cordis/src/utils.at`](../../vendor/cordis/src/utils.at) 与 [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)：

1. **`vendor/cosmokit/src/misc.at` 的 `JS_FUNC` / `set_proto` / `reflect_set` / `mark_raw_ref`**：
   - `mark_raw_ref`（[`misc.at`](../../vendor/cosmokit/src/misc.at#L314-L360)）：以 `_gc_seen_fn_uids` 阻断 `JS_FUNC` 在 `ctor_proto`、`proto`、`props` 及 `ACC_GET_CONST` 间成环遍历；`fid == 2` 哨兵只读跟踪 `cell.current`。
   - `set_proto` / `set_null_proto` / `js_get_prototype_of`（[`misc.at`](../../vendor/cosmokit/src/misc.at#L2064-L2091)、[`L3878-L3886`](../../vendor/cosmokit/src/misc.at#L3878-L3886)）：支持 `JS_OBJECT` 与非 `volatile` 写函数（`fid != 2`）读写自定义原型链与 `null` 原型，默认函数回落 `Function.prototype`。
   - `weak_identity_key`（[`misc.at`](../../vendor/cosmokit/src/misc.at#L2162-L2173)）：容器返回正整数 `container_id() + 1`，函数返回负整数 `-fn_uid`，原始值返回 `0`（使 `WeakMap` 语义在对象、数组、函数与原始值间严格区分）。
   - `set_prop_with_receiver` 与 `call_accessor_setter`（[`misc.at`](../../vendor/cosmokit/src/misc.at#L2939-L2992)）：按 receiver 调用自有/原型 setter 并遵循 `writable` 与 `extensible` 检查。
2. **`DisposableList`（[`utils.at`](../../vendor/cordis/src/utils.at#L192-L429)）**：
   - 采用真实 `sn` 分离链接哈希表（`sn_buckets`/`sn_next`）与 `weak_identity_key` 分离链接哈希表（`weak_buckets`/`weak_sns`），负载 `>= 0.5` 自动倍增 rehash。
   - 原始值（`wkey == 0`）在 `push_raw` 抛出 `TypeError`；重复 `push_raw` 同一对象时保留所有旧 `sn` 槽位并将 `weak` 指针覆盖为最新 `sn`，故 `delete(obj)` 仅删除末次条目、二次 `delete(obj)` 返回 `false`，早期 `delete_sn(sn1)` 仍可生效；`clear()` 按 `slot_sns.len() - 1` 倒序收集存活元素并清空存活状态与计数。
3. **`symbols`、`is_constructor`、`is_object`、`join_prototype`、`get_property_descriptor`（[`utils.at`](../../vendor/cordis/src/utils.at#L493-L743)）**：
   - `symbols()` 返回全部 18 个 `Symbol.for('cordis.*')` 全局符号（`shadow`..`resolveConfig`）。
   - `is_constructor` 递归解包 Proxy，拒绝非函数、缺 `.prototype`、生成器（`FN_KIND_GENERATOR`）与异步生成器（`FN_KIND_ASYNC_GENERATOR`）。
   - `join_prototype` 在 `Object.prototype` 或 `null`/`undefined` 处终止并衔接 `proto2`，逐层拷贝自有数据属性与 accessor 描述符（保留 `writable`/`enumerable`/`configurable` 与 `getter_id`/`setter_id`）。
   - `get_property_descriptor` 沿 `js_get_prototype_of` 链最多 64 层解包 Proxy 查找，兼顾函数内建只读 `name` 与可写不可配置 `prototype`。
4. **Proxy 引擎与 ES6 `Reflect.set` receiver 穿透（[`utils.at`](../../vendor/cordis/src/utils.at#L749-L1242)）**：
   - `with_props` 对 falsy `props` 原样返回 `target`；`proxy_get` / `proxy_set` / `proxy_has` 对非 `'constructor'` 且存在于 `props` 链上的属性转至 `props` 并透传 `receiver`。
   - `reflect_set`（[`utils.at`](../../vendor/cordis/src/utils.at#L1065-L1094)）忠实还原 ES6 `OrdinarySet` 接收器穿透语义：检查 `target_obj` 描述符的可写性或带 receiver 的 accessor setter 调用后，解包 `receiver`（如 `with_props` 代理落至其底层 `target`）检查接收器自身可写/非 accessor 约束并写入 `recv_dest`，与 Node/V8 `ts-traces` 完全一致（例如 `wp.a = 200` 写入 `origTarget.a = 200` 而保持 `propsOverlay.a = 100`）。
   - `get_traceable`、`create_traceable`、`create_shadow`、`create_shadow_method`、`apply_traceable`、`create_callable` 完整覆盖 `symbols.shadow` 解包、`defSite`/`useSite` 分离、`symbols.original`/`symbols.caller`/`tracker.property` 读写守卫、`associate` 前缀转发（含 `symbols.receiver`）、`noShadow` 开关及 `symbols.invoke` 可调用转发。
5. **错误栈拼接（[`utils.at`](../../vendor/cordis/src/utils.at#L1248-L1558)）**：
   - `handle_error` 准确实现畸形非字符串 `reason.stack` 包装（JS 类型字符串化 + `outer_lines` 拼接）、`innerLines[2]` 对齐定位（未命中原错透传）、`idx -= info.offset`、向前折叠连续 ` (<anonymous>)` 帧及 `outer_lines` 拼接；`compose_error` / `compose_error_with_info` 覆盖同步抛错与 `JsThenable` 拒绝分支；`build_outer_stack(offset)` 按 `3 + offset` 切片。无硬编码测试答案或旁路 hack。

---

## 4. `$env:TEMP` 独立外部消费者包实测

在 `$env:TEMP` 下创建独立临时目录（`rev024-ext-*`，`TemporaryDirectory` 退出时自动删除），复制当前 worktree 的 `vendor/cosmokit` 与 `vendor/cordis`，由外部消费者包 `rev024ext`（`pac.at` 声明 `dep "cosmokit"` 与 `dep "cordis"`）以 `D:/autostack/auto-man/target/debug/auto.exe rust src/main.at`（`AUTO_ACE_RUST=ace` + `AUTO_ACE_RUST_PROOF`）及 `rustc --edition 2021` 编译并运行：

- **编译与 A2R 证明**：`BUILD_EXIT: 0`、`RUSTC_EXIT: 0`、`RUN_EXIT: 0`；`PROOF: {"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`。
- **实测输出**：
  - `EXT_DL=0|true|false|B,A`（`DisposableList` 重复推入 `A, B, A` -> `delete(A)` 删末次返回 `true` -> 二次 `delete(A)` 返回 `false` -> `clear()` 逆序返回 `B,A` 且 `length()==0`）
  - `EXT_JOIN=true|52|end`（`join_prototype` + `get_property_descriptor` 保留 `val` accessor，赋值 `50` 后读取 `50 + 2 = 52`，`proto2` 尾属性 `tail == "end"`）
  - `EXT_WP=true|10|99`（`with_props` 将 `'constructor'` 透传回 `RealCtor`，`proxy_set(wp, "k", 99, wp)` 经 receiver 穿透写入 `tgt.k = 99` 且 `ovl.k` 保持 `10`）
  - `EXT_TR=defSite|useSite|defSite:useSite:7`（`get_traceable` 分离 `symbols.caller = defSite` 与 `ctx = useSite`，`create_callable` + `call_callable` 经 `symbols.invoke` 输出 `defSite:useSite:7`）
  - `EXT_ERR=true|true`（`compose_error_with_info` 畸形字符串原因包装与 `<anonymous>` 多帧折叠拼接精确匹配预期字符串）

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`is_constructor` 中冗余的条件判断**：[`vendor/cordis/src/utils.at`](../../vendor/cordis/src/utils.at#L595-L600) 第 595–600 行连续写了两次等价布尔条件 `proto_val.is_falsy() && !unwrapped.has_func_prototype()` 与 `!unwrapped.has_func_prototype() && proto_val.is_falsy()`；此外，若某常规函数在以 `has_prototype=true` 创建后又被显式重写 `prototype` 为 `undefined`，`has_func_prototype()` 仍为真而会忽略 `proto_val.is_falsy()`。当前用例未触发该情形，后续顺手清理即可。
2. **探针字段命名 `target_a_unchanged`**：[`tools/dsh/probes/cordis-utils.ts`](../../tools/dsh/probes/cordis-utils.ts#L197) 与 [`vendor/cordis/tests/utils.spec.at`](../../vendor/cordis/tests/utils.spec.at#L394) 中该 trace 键名为 `target_a_unchanged`，而 ES6 `Reflect.set(propsOverlay, 'a', 200, wp)` 实际会穿透 `receiver=wp` 将 `origTarget.a` 改写为 `200`（`propsOverlay.a` 保持 `100`）；双端实测结果均为 `200`（行为完全对齐），仅字段命名略具误导性。
3. **Cordis 桶入口 `vendor/cordis/src/index.at` 顺延计划**：`PLAN-024` 按路线 R2-C 仅交付 `utils.at`，完整桶入口将在 `PLAN-027` 与 `Service` 同步落地；当前外部包直接从 `cordis.utils.*` 导入。
