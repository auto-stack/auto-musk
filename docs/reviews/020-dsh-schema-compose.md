---
plan: PLAN-020
plan_id: PLAN-020
plan_revision: 1
stage: review
task_id: T-06
commit: bdd43387a64b372705c56623a7d12f966e7fe81f
reviewed_commit: bdd43387a64b372705c56623a7d12f966e7fe81f
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-15
---

# PLAN-020 独立复审报告 · 容器、组合、写回与类型转换

> **复审结论**：**`outcome: pass`**（`commit: bdd43387a64b372705c56623a7d12f966e7fe81f`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 4 项非阻塞提示）。

- **Plan**：[020-dsh-schema-compose.md](../plans/020-dsh-schema-compose.md)（`plan_id: PLAN-020`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05 独立重放、纯 Auto 零 FFI 与 `wt-guard` 卫生、`cosmokit.index.*` 桶导入边界、`index.toml`/`dsh.lock`/`verify.py` 核对、RC 源码逐分支审计、`$env:TEMP` 全新独立外部消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-020/auto-musk`（分支 `plan-020-dev`）
- **待审提交**：`bdd43387a64b372705c56623a7d12f966e7fe81f`（`dsh(020): schemastery compose containers, writeback, transform & date/regexp/arrayBuffer factories`，15 files changed, +3202/-65）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/schemastery/src/index.ts` blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、计划或设计文件；所有验证命令均在 `D:/autostack/.wt/musk-020/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 独立外部消费者包已清理；唯一写入文件为本复审报告 `docs/reviews/020-dsh-schema-compose.md`。

---

## 1. 提交卫生、纯 Auto 与映射核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git rev-parse HEAD`：`bdd43387a64b372705c56623a7d12f966e7fe81f`
   - `git rev-parse --abbrev-ref HEAD`：`plan-020-dev`
   - `git status`：复审启动时 `nothing to commit, working tree clean`。
   - `git show --stat HEAD`：15 个文件变更（`docs/designs/014-native-harness.md`、`docs/plans/020-dsh-schema-compose.md`、`tests/test_dsh_020_schema_compose.py`、`tools/dsh/probes/schema-compose-types.ts`、`tools/dsh/probes/schema-compose.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/vendor/cosmokit/src/index.toml`、`upstream/maps/vendor/schemastery/src/index.toml`、`vendor/cosmokit/src/index.at`、`vendor/cosmokit/src/misc.at`、`vendor/cosmokit/src/time.at`、`vendor/cosmokit/src/types.at`、`vendor/schemastery/src/index.at`、`vendor/schemastery/tests/schema-compose.spec.at`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-020/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-020\auto-musk 下无任何 reparse point`（退出码 0，零 junction/symlink）。
   - `git ls-files "*use.rs*"`：返回空（退出码 0，零 `use.rs`）。
   - `git grep -n 'extern "C"' -- vendor/ tools/ tests/`：返回空（退出码 1，零 `extern "C"`，纯 Auto 实现、零 FFI）。
3. **桶导入与映射契约核对**：
   - [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 第 6–22 行共 17 条 `use`，全部来自 `cosmokit.index.*`（`Binary`、`Dict`、`JsKey`、`JsSymbol`、`JsVal`、`clone`、`deep_equal_loose`、`is_non_nullable`、`is_nullable`、`is_plain_object`、`js_builtin_ctor`、`js_get_prototype_of`、`js_instanceof`、`js_number_to_string`、`parse_iso_date`、`pick`、`str_to_utf16`），无绕过桶的模块直接导入。
   - [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at) 与 [`upstream/maps/vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml) 同步增补 `time.parse_iso_date`（`[auto_only_helpers]` `time = ["parse_iso_date"]`）。
   - [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml) 注册 `[plans."020"]`、14 项 `plan = "020"` `[[symbols]]`（`array`、`dict`、`tuple`、`object`、`union`、`intersect`、`transform`、`date`、`regExp`、`arrayBuffer`、`set`、`push`、`property`、`merge`）与 4 项 `[[tests]]`。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock) 注册 `[leaves."020"]`（`schemastery-compose`，`depends_on = ["010", "018", "019"]`，`source_blob = "6edc132c49e2d0a2d845ddd00a8dae7d2d525380"`）。
   - [`tools/dsh/verify.py`](../../tools/dsh/verify.py) 注册 `PLAN_SPECS["020"]`（`ts_use_rc_loader=True`、`expected_auto_cases=4`、`expected_case_steps` 含 4 案共 14 步、`auto_pac_deps=(("cosmokit","vendor/cosmokit"),("schemastery","vendor/schemastery"))`、`forbidden_tokens=("use.rs", "extern \"C\"")`）。

---

## 2. 独立验证命令与实测输出（V-01～V-05）

### 2.1 `check-source` 与 `compare` 全量回归（`008`、`009`、`018`、`019`、`020`）

| 编号 | `check-source` 退出码与输出 | `compare` 退出码与回执摘要 |
|---|---|---|
| `008` | `0` · `check-source PASS plan=008 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14` | `0` · `compare PASS plan=008 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=bbebb59f72323813` |
| `009` | `0` · `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2` | `0` · `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=6 bin_sha256=056f73ee5c220a52` |
| `018` | `0` · `check-source PASS plan=018 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=20` | `0` · `compare PASS plan=018 vitest=skip(probe) auto_cases=3 traces=13 bin_sha256=d0e72e94ef7cb2aa` |
| `019` | `0` · `check-source PASS plan=019 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` | `0` · `compare PASS plan=019 vitest=skip(probe) auto_cases=3 traces=11 bin_sha256=9158e1ffd68c99f5` |
| `020` | `0` · `check-source PASS plan=020 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14` | `0` · `compare PASS plan=020 vitest=skip(probe) auto_cases=4 traces=14 bin_sha256=bd2fea749d146e33` |

`compare 020` 回执（`compare-receipt.json`）核对：
- `exits`：`pnpm_install=0`、`vitest=null`、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`14`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案）
- `binary_sha256`：`bd2fea749d146e33ece5e23e9ab58998d5cfe00b9d34e01dafa75c869028c0cc`
- `ts_resolved_imports`：`@deepseek-ai/schemastery` -> `vendor/schemastery/src/index.ts`，`@deepseek-ai/cosmokit` -> `vendor/cosmokit/src/index.ts`
- `auto_consumed_files`：独立加载 `cosmokit`（`vendor/cosmokit/pac.at` 及 7 个 `src/*.at`）、`schemastery`（`vendor/schemastery/pac.at` + `vendor/schemastery/src/index.at`）与 `app`（`vendor/schemastery/tests/schema-compose.spec.at`）。

### 2.2 `unittest` 验收套件

执行命令：`python -B -m unittest -v tests/test_dsh_020_schema_compose.py`
- **退出码**：`0`
- **结果**：`Ran 4 tests in 709.254s` — `OK`
  - `test_v01_check_source_positive_and_negative`：ok（`check-source` 正例 + 错误 commit、删除 `schema_intersect`、绕过桶导入 3 项负控）
  - `test_v01_to_v04_compare_parity_and_resolved_packages`：ok（`compare 020` 14 步全同、`type_probe=0`、`engine=="a2r"`、`legacy_dispatches==0`、TS/Auto 解析包核对）
  - `test_v04_compile_positive_and_negative_ts_and_auto`：ok（TS `tsc` 3 项负控 + Auto 跨包 1 正 3 负编译控）
  - `test_v04_four_mandatory_mutation_negative_controls`：ok（4 项变异负控 `transform-drop-second-callback`、`intersect-non-strict-branches`、`merge-objects-overwrite`、`arraybuffer-view-full-backing` 均触发失败）

---

## 3. RC 源码逐分支审计结论

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb:vendor/schemastery/src/index.ts`（第 317–370、520–555、597–647、759–869、941–959 行）核查 [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 与 [`vendor/cosmokit/src/{misc,types,time,index}.at`](../../vendor/cosmokit/src/index.at)：

1. **`ResolveFrame` 栈式求值器（[`index.at`](../../vendor/schemastery/src/index.at#L2689-L3605)）**：
   - `FR_RESOLVE` 保持 `ignore` 先于 `required`/`default`、可空分支按 `intersect` 首个子项迭代追溯 `meta.default` 并执行 `clone(fallback)`、`rk == 0` 缺省解析器在 `loose` 捕获边界之外抛错、`phase == 3` 仅捕获解析体异常并按 `meta.loose` 回落 `meta.default`。
   - `strict` 传播语义与 RC 一致：`FR_ARRAY`/`FR_DICT`/`FR_TUPLE`/`FR_OBJECT`（模拟 `property`）固定向子属性传入 `strict=false`；`FR_UNION` 透传 `fr.strict`；`FR_INTERSECT` 与 `FR_TRANSFORM` 强制向子项传入 `strict=true`。
2. **`array` / `dict` / `tuple` / `object` / `property` / `merge_objects`**：
   - `FR_ARRAY`：非空 `inner.meta.default` 时 `skip_min=true`（仍检查 `max`），`JsVal.of_sparse_array(alen)` 保留稀疏槽，`autofix` 时删除槽位并写回 `inner.meta.default`。
   - `FR_DICT`：`phase == 1/2` 先用 `sKey` 解析键（`strict=true` 时跳过失败键），`phase == 3` 写入 `result[rKey]`、按原件写回 `data[rKey] = data[key]` 并在 `key != rKey` 时删除旧键；`{ a: 1, A: 2 }` 改名冲突结果一致。
   - `FR_TUPLE`：按 `list` 顺序解析，写入 `adapted`（不含 `undefined`），`strict=false` 保留原数组尾部（含稀疏空洞），`strict=true` 截断尾部。
   - `FR_OBJECT` 与 `merge_objects`：按 `dict` 定义键序依次解析，仅当 `!isNullable(val) || key in data` 时写入 `result[key]`；`strict=false` 时调用 `merge_objects` 按 `has_prop` 先到优先合并未知键。
   - `property`：仅在 `res.adapted_is_defined()`（即 `has_adapted && tag != JS_UNDEFINED`）时写回 `data[key]`，确保 falsy `0` 写回而 `undefined` 不写回；`autofix` 失败删除原键并返回 `schema.meta.default`。
3. **`union` / `intersect` / `transform`**：
   - `FR_UNION`：直接传递 `fr.data.share()`（无预深拷贝），使后续分支可见前一失败分支对输入的就地变更；全失败时抛出 `expected <toString()> but got <JSON.stringify(data)>`。
   - `FR_INTERSECT`：空列表原引用透传；各子项以 `strict=true` 求值，跳过 nullable 结果，按 `typeof` 冲突、`object` 先到优先合并（`merge_objects`）及原始值严格不等抛错；`!strict && isPlainObject(data)` 时补充 `data` 剩余字段。
   - `FR_TRANSFORM`：先以 `strict=true` 解析 `inner`，`adapted = data` 仅在 `adapted_is_defined()` 为真时取 `res.adapted`；`preserve=true` 仅调用 1 次回调并返回 `single`，`preserve=false` 依次以 `result` 和 `adapted` 调用 2 次回调并返回 `pair`。
4. **`Schema.date` / `Schema.regExp` / `Schema.arrayBuffer` 与 CosmoKit 支撑**：
   - `cosmokit/src/misc.at` 新增 `_js_date_ms64` 与 `JsVal.of_date_ms64` / `date_ms64`（修复 `types.at` `clone_with_refs` 与 `compare_objects` 对 >32 位毫秒时间戳的保留与等值比较）；`cosmokit/src/time.at` 新增 `parse_iso_date`（空串返回 invalid Date）并在 `cosmokit/src/index.at` 桶导出。
   - `schema_date`、`schema_reg_exp`、`schema_array_buffer` 均复用 `schema_union` + `schema_is` + `schema_transform_internal`；`Binary.from_source` 对 `Uint8Array` 非零 `byteOffset` 视图通过 `buffer_bytes()` 切片 `[byteOffset, byteOffset + byteLength)`。
5. **`set` / `push` 与格式器**：
   - `Schema.set` / `Schema.push` 就地修改 `dict` / `list` 并返回原引用和原 `uid`；`array`/`dict`/`tuple`/`object`/`union`/`intersect`/`transform` 格式器括号与 `?` 可选标记与 RC 第 940–960 行一致。

---

## 4. `$env:TEMP` 全新独立外部消费者包实测

在 `$env:TEMP` 下创建两个独立外部包（仅依赖 `D:/autostack/.wt/musk-020/auto-musk/vendor/cosmokit` 与 `vendor/schemastery`，通过 `AUTO_ACE_RUST=ace` 与 `AUTO_ACE_RUST_PROOF` 编译执行）：

1. **核心组合与写回探针**（`AUTO_EXIT=0`、`RUSTC_EXIT=0`、`RUN_EXIT=0`、`PROOF_JSON={"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`，输出 `REVIEW020_EXT_PASS`）：
   - 有状态 `transform`：`preserve=false` 调用 2 次（`out.n == 4`、`in.n == 5`），`preserve=true` 调用 1 次（`out.n == 13`、`in.n == 3`）；`adapted=0` 写回原对象（`in.z == 0`），`adapted=undefined` 不写回（`in.u == 8` 且 `"u" in out` 保持 `undefined`）。
   - `dict` 改名冲突：`{ a: 1, A: 2 }` 经 `upperKey` 后 `out == { A: 1 }`、`!has_own("a")`、`in.A == 1`。
   - `union` 无预深拷贝变异可见：首分支 `+10` 写回后因缺 `req` 失败，次分支观察到 `11` 并返回 `{ k: 11 }`。
   - `intersect`：`strict=true` 丢弃 `extra` 并合并 `b: "ok"`，`strict=false` 合并 `extra: true` 且 `a: 5` 先到优先。
   - `schema_date`（`1704164645000` + `clone` 非同引用 + `deep_equal(strict=true/false)` 相等且 `1704164645001` 不等）、`schema_reg_exp("i")`、`schema_array_buffer` 非零 `byteOffset=1, byteLength=3` 视图切片 `[20, 30, 40]` 全部通过。
2. **边界扩展探针**（`AUTO_EXIT=0`、`RUSTC_EXIT=0`、`RUN_EXIT=0`、`PROOF_JSON={"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`，输出 `REVIEW020_EDGE_PASS`）：
   - 验证嵌套 `intersect` `default` 回溯、`transform.loose().default_val(42)` 捕获回调 `ValidationError`、`SharedArrayBuffer` 视图非零偏移切片（`[2, 3]` 且保留 `SharedArrayBuffer` 身份）及 `dict`/`tuple` `autofix` 删除写回。
- 两个 `$env:TEMP` 临时目录在执行完毕后均已自动删除。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`eval_builtin_transform_cb` hex/base64 异常边界**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at#L2026-L2029) 中 `TF_AB_HEX` 与 `TF_AB_BASE64` 直接调用 `Binary.from_hex` / `Binary.from_base64`，未像 `TF_REGEXP` 那样包一层 `try...catch` 转 `ValidationError`。当前 `Binary.from_*` 默认走 Node-tolerant 解码（`has_buffer=true`）不会抛错，与 Node 行为一致；若后续引入浏览器严格 `atob` 模式（`has_buffer=false`），需同步补齐 `ValidationError` 包装（对应 RC 第 629–635 行）。
2. **独立 `property()` 与状态机内联分支**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at#L2205-L2230) 导出的 `property()` 内部调用 `schema_resolve(...)`，不透传自定义 `tf_cb`/`ignore_fn`/`resolver_fn`（容器帧 `FR_ARRAY`/`FR_DICT`/`FR_TUPLE`/`FR_OBJECT` 已在 `resolve_impl` 内联实现以保持上下文透传）；`volatile` 写回特例按映射表 `[deferred]` 归属 `PLAN-022`。
3. **`Schema.date()` 的 ISO 解析范围**：[`vendor/cosmokit/src/time.at`](../../vendor/cosmokit/src/time.at#L834-L839) `parse_iso_date` 已正确拒绝空串 `""` 并支持 ISO 8601 日期时间（含 64 位毫秒时间戳与时区偏移），未覆盖非 ISO 英文自然语言日期格式（如 `"Jan 2, 2024"`），符合 `cosmokit` 既有有界解析器设计。
4. **局部冗余语句**：`property()` 第 2206 行 `var obj_s = schema_any()` 与 `FR_RESOLVE`/`FR_TRANSFORM` `phase == 3`（第 3018–3019、3589–3590 行）存在无副作用的冗余赋值 `has_ret = false; has_ret = true`，不影响语义或编译。
