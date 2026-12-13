---
plan_id: PLAN-003
plan_revision: 1
stage: review
task_id: T-05
reviewed_commit: 7f8870670d2602716f7fb4605f589a48795b2ad9
reviewed_sha: 7f8870670d2602716f7fb4605f589a48795b2ad9
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
---

# PLAN-003 独立复审报告 · CosmoKit 基础类型、对象操作与隐藏属性

> **复审结论**：**`outcome: pass`**（`reviewed_commit: 7f8870670d2602716f7fb4605f589a48795b2ad9`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 2 项 S4 非阻塞提示）。

- **Plan**：[003-dsh-cosmokit-misc.md](../plans/003-dsh-cosmokit-misc.md)（`plan_id: PLAN-003`，`plan_revision: 1`，`status: in-progress`，`current_step: 4 / 6`）
- **复审任务**：T-05（`owner_stage: review`，AC-01～04）
- **Worktree**：`D:/autostack/.wt/musk-003/auto-musk`（分支 `plan-003-dev`）
- **reviewed_commit / reviewed_sha**：`7f8870670d2602716f7fb4605f589a48795b2ad9`（`feat(dsh-003): port vendor/cosmokit/src/misc.ts to pure Auto with TS/Auto parity verification`，12 files changed, +2750/-45）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审约束遵守**：全部源码、测试、`upstream/dsh.lock`、`upstream/maps/**`、`tools/dsh/**`、`docs/designs/**` 与 `docs/plans/003-dsh-cosmokit-misc.md` 严格只读；全程使用 `python -B`（工作树内无 `__pycache__`）；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；唯一仓内写入为本复审报告 `docs/reviews/003-dsh-cosmokit-misc.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在 `D:/autostack/.wt/musk-003/auto-musk` 上于本复审会话独立执行，未修改任何源码或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git -C D:/autostack/.wt/musk-003/auto-musk rev-parse HEAD` & `git status --short` & `git show --stat 7f887067...` | 0 | — | `HEAD` 确为 `7f8870670d2602716f7fb4605f589a48795b2ad9`；复审前工作树干净；仅含 12 个对应文件（+2750/-45） |
| `python -B tools/dsh/verify.py check-source 003 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-003/auto-musk` | 0 | — | `check-source PASS plan=003 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17` |
| `python -B tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-003/auto-musk --keep-rc` | 0 | 3m58s | `compare PASS plan=003 vitest=skip(probe) auto_cases=5 traces=25 bin_sha256=7b42d6fa7d76577b`；`exits.type_probe=0`、`first_diff=null`（事后已清理保留目录） |
| `python -B -m unittest -v tests/test_dsh_003_cosmokit_misc.py` | 0 | 351.452 s（5m52s） | `Ran 8 tests in 351.452s — OK`（全部 8 项通过，含源/许可/符号负控、Auto 编译期类型正反样例与 4 项变体负控） |
| `python -B tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-003/auto-musk` | 0 | 2m47s（与 001 连跑） | `compare PASS plan=002 vitest=2/2 auto_cases=5 traces=16 bin_sha256=7d4a63e364bd3d29` |
| `python -B tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-003/auto-musk` | 0 | — | `compare PASS plan=001 vitest=7/7 auto_cases=8 traces=79 bin_sha256=2f714dac9d5dac3b` |
| 独立 OS 临时目录 Auto 探针（`dsh003-rev-probe-*`，`misc.at` + `misc_consumer.at`） | 0（负控编译退出 1） | — | `PROBE_ORDER=0,3,100,02,b,a`、`PROBE_PICK=3,02\|5\|2`、`PROBE_OMIT=0,3,100,b,a`、`PROBE_SYM=...\|hidden_payload\|same=true\|pair_same=true\|mapped_3=15`、`PROBE_FALSY=false_tag:2:val:false\|zero_tag:3:val:0\|distinct:true`；`Promisify<int>.resolve("bad")` 编译拒绝退出 1 |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-003/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-003\auto-musk 下无任何 reparse point` |

### 工具链与产物哈希记录（来自本次 `source-check.json` / `compare-receipt.json`）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **A2R 代码生成证明（`a2r-proof.json`）**：`schema = auto.plan982.rust.proof/1`，`engine = a2r`，`a2r_dispatches = 1`，`legacy_dispatches = 0`。
- **关键文件 SHA-256**：
  - `upstream/licenses/cosmokit-LICENSE`：`034fb52b1d57360ecbae6cb1632a88f86fd7c3d3f5631a5f082710203dda0be7`（1071 字节）
  - `tools/dsh/probes/cosmokit-misc.ts`：`e9c9645440cbfeafcbc5fc59c9f61228018d436160e31bc714cc452b97c6089f`
  - `vendor/cosmokit/src/misc.at`：`11a47fadccfd8b462a138bb9a95af41abdf323c52733c4d0d03f3e242afd0397`（1100 行）
  - `vendor/cosmokit/tests/misc.spec.at`：`c9b2cdf149c155e649c089788333eaa272333d8f5d3788ebeec992dc19934336`（469 行）
  - `vendor/cosmokit/tests/misc_consumer.at`：`f4f3afa480169c0eb77fe60b959ef905a1f484c2e187d3a2c9880fd627b33d00`（39 行）
  - 编译产出原生可执行文件 `misc-verify.exe`：`7b42d6fa7d76577bc43bd411dd9cefbbbf187d7b57b66c7bdbb05dfb3414ec7e`

---

## 2. 上游来源与清单真实性核验（DSH RC `9c2670d3`）

直接对照 `D:/github/deepseek-harness` 冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`：

| 对象 | `upstream/dsh.lock` / `misc.toml` 声明 | `git -C D:/github/deepseek-harness rev-parse/cat-file 9c2670d3:...` 实测 | 结论 |
|---|---|---|---|
| `LICENSE` | `c1f7a78e89e4e4dc7b86664c3b3c76eb5eee1785` | `c1f7a78e89e4e4dc7b86664c3b3c76eb5eee1785` | ✅ |
| `vendor/cosmokit/LICENSE` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6`；本地 `upstream/licenses/cosmokit-LICENSE` 1071 字节与上游逐字节一致（`exact_match=True`） | ✅ |
| `pnpm-workspace.yaml` | `02bb4f0fb5a0eefc776c69ef0133e99af8799640` | `02bb4f0fb5a0eefc776c69ef0133e99af8799640` | ✅ |
| `pnpm-lock.yaml` | `9a84d64b213cb37f074294d8f62c69eb789a8c9a` | `9a84d64b213cb37f074294d8f62c69eb789a8c9a` | ✅ |
| `vendor/cosmokit/package.json` | `68a8153db08b194a688a51684f512eeeb4ff0928` | `68a8153db08b194a688a51684f512eeeb4ff0928` | ✅ |
| `vendor/cosmokit/src/misc.ts` | `11ed0a8597b12314f99cf39db10fec71cede8067` | `11ed0a8597b12314f99cf39db10fec71cede8067` | ✅ |

- **工作区清单与无依赖边核验**：`workspace-graph.json` 统计 **397** 份成员清单（其中 `vendor` **9** 份）。叶 `003`（`vendor/cosmokit/src/misc.ts`）`static_imports: []`，`manifest_edges.runtime: []`（无外部运行时依赖）。
- **上游原测缺位与探针核验**：上游 `vendor/cosmokit` 无随包单测目录（`test_blob: null`、`vitest: null`）；`verify.py compare 003` 使用 `git archive` 导出 `9c2670d3` 到工作树外临时目录，验证 `tsconfig.base.json` 的 `paths["@deepseek-ai/cosmokit"] == ["./vendor/cosmokit/src"]`，在冻结 RC 副本中执行 `pnpm install --frozen-lockfile --ignore-scripts --filter @deepseek-ai/cosmokit...`，依次通过 `tsc --noEmit --strict` 类型探针（`cosmokit-misc-types.ts`，含 7 组 `@ts-expect-error`）及直接导入 RC `misc.ts` + `array.ts`（`makeArray`）的运行时探针（`cosmokit-misc.ts`，5 组 / 25 步轨迹）。
- **上游消费者核验**：`git -C D:/github/deepseek-harness grep -n "misc" 9c2670d3 -- "vendor/cosmokit/src/*.ts"` 命中包内 `array.ts`、`types.ts` 与 `index.ts`（`export * from './misc.ts'`）；`git grep -l "cosmokit" 9c2670d3 -- "packages/**/src/*.ts" "vendor/**/src/*.ts"` 命中 27 份跨包消费文件及 `vendor/cosmokit/src/volatile.ts`。`misc.toml` `[consumers].upstream_files` 登记了 29 项（27 份外部消费文件 + `array.ts`、`types.ts`；未列 `index.ts`，详情见第 6 节 F-2）。

---

## 3. AC-01～04 与 V-01～04 逐项核验表

| 判据 | 要求摘要 | 实测证据 | 结论 |
|---|---|---|---|
| **AC-01 / V-01** | 7 个类型工具（`Dict`、`Get`、`Extract`、`MaybeArray`、`Promisify`、`Awaitable`、`Intersect`）与全部运行时导出均有映射及证据；对 TS 与 Auto 做正反编译对照，单列不可表达项；源错版/篡改/删符号均拒绝 | `check-source 003` 验证 17 项符号映射（7 类型工具 + 9 运行时导出 + `valueMap` 别名）；`cosmokit-misc-types.ts` 通过 `tsc --strict`（`exits.type_probe=0`）；`test_auto_compile_time_type_utilities_positive_and_negative` 通过正例与 5 项 Auto 编译期拒收负例；`misc.toml` `[gaps]` 显式记录条件类型代数映射与递归 `Promisify<Promisify<T>>` 边界；`unittest` 4 项源/许可/blob/符号负控全过 | ✅ |
| **AC-02 / V-02** | `noop`、`isNullable`、`isNonNullable`、`isPlainObject` 在 `undefined`/`null`/`false`/`0`/`""`/`[]`/`{}`/`Date`/`fn` 上输出值与类型一致，并用 `array.ts` `makeArray` 模式验证空值与标量区分 | `run_case_1`（11 步）与 TS 探针逐行一致：`noop -> undefined`、`isNullable` 仅对 `undefined`/`null` 为 `true`、`isPlainObject` 对 `false` 返回 `bool:false`、对 `0` 返回 `int:0`、对 `""` 返回 `str:`、对 `[]`/`fn` 返回 `bool:false`、对 `{}`/`Date` 返回 `bool:true`；`make_array_consumer`（跨模块 `misc_consumer.array_from_consumer`）输出 `lens=[0,0,1,1,1,2]`、`items=["bool:false","int:0","str:","int:7","int:8"]` | ✅ |
| **AC-02 / V-03** | `filterKeys` `(key, value)`、`mapValues` `(value, key)` 与 `valueMap` 别名按 ES 自有可枚举字符串键顺序（数值索引升序后接插入序）遍历，排除 symbol/不可枚举/原型链键，中途抛错立即终止，无后续回调 | `run_case_2`（2 步）与 `run_case_3`（2 步）验证插入序 `["b","10","2","a"]` 产出回调序 `2, 10, b, a`，严格排除 `sym`、`hidden` 与原型 `inherited`；在 `"10"` 处 `fail(...)` 后仅记录 2 次回调（`["2:3","10:2"]` / `["2<-300","10<-200"]`）；`value_map` 与跨模块 `misc_consumer.value_map_alias` 输出完全一致 | ✅ |
| **AC-03 / V-04** | `pick`/`omit` 在缺失 `keys`、空数组、重复键、缺失键、显式 `undefined` 及 `forced` 下行为与浅复制身份一致；`defineProperty` 支持 string 与 symbol 键，返回原对象，不可枚举且可写，按不可配置规则拒绝重定义；变体负控失败 | `run_case_4`（5 步）与 `run_case_5`（5 步）与 TS 探针 25 步全同（`first_diff: null`）；嵌套对象共享同一 `Rc` 身份标签且原对象不变；`define_property_str`/`sym` 返回原对象、写后可读、对 `own_enumerable_string_keys`/`pick`/`filter_keys` 不可见，不可配置属性重定义抛出 `TypeError`；`test_v04_mutation_negative_controls` 4 项变体均被捕获失败 | ✅ |
| **AC-04 + T-05** | 独立复审核实源码、映射、探针归属和负控，确认无未解释简化或手写 Rust 替代；独立探针验证数字字符串键（含前导零 `"02"`）、重复键、隐藏 symbol、`false`/`0` 真实返回与编译负例 | 见第 4、5 节；`misc.at` 100% 纯 Auto（零 `use.rs` / `extern "C"`），`generated.rs` 零手写 stub；独立临时探针全部通过 | ✅ |

---

## 4. Auto 源码与生成 Rust 代码审计

### 4.1 `vendor/cosmokit/src/misc.at` 审计（1100 行，100% 纯 Auto）

- **纯 Auto 边界**：经文件检查与全文扫描，`misc.at`、`misc.spec.at` 与 `misc_consumer.at` 中**不存在任何 `use.rs` 或 `extern "C"`**。
- **7 个类型工具映射**（`misc.at:800-955`）：
  - `Dict<T>`：使用 `List<JsKey>`（仅允许 `JsKey.str` 与 `JsKey.sym` 构造）与 `List<?T>`，编译期强约束值类型 `T` 及键类型 `JsKey`。
  - `Never`（对应 `Get<T, K>` 缺失键分支）与 `ExtractResult<U> { Matched(U), NoMatch(Never) }`：以不可构造 `Never` 与 tagged enum 表达无返回值/提取失败语义，禁止宽泛 `any` 退化。
  - `MaybeArray<T> { One(T), Many(List<T>) }`（提供 `to_list()`）与消费辅助 `make_array_from_nullable(item_val JsVal)`。
  - `Promisify<T>`（`resolve(v T)`, `await_val() T`）与 `Awaitable<T> { Ready(T), Pending(T) }`（`resolve() T`）。
  - `IntersectLeft` + `IntersectRight` → 多父规约 `pub spec IntersectBoth: IntersectLeft + IntersectRight` 与 `accept_intersect(item IntersectBoth)`，由编译器在类型解析期拒绝只实现单侧规约的类型。
- **JS 运行时语义与 ES `OrdinaryOwnPropertyKeys` 排序**（`misc.at:89-798, 959-1100`）：
  - `is_canonical_array_index(s)`（`misc.at:89-109`）严格按 ES2015+ 规范判别 `[0, 4294967294]` 且无前导零（`n > 1 && s[0] == '0'` 返回 `false`，因此 `"02"` 不会归入数组索引），`own_enumerable_string_keys()` 先对数组索引做数值比较排序（`compare_array_index_strs`），再按插入序附加其余自有可枚举字符串键。
  - `is_plain_object(data)`（`misc.at:972-977`）复刻 `data && typeof data === 'object' && !Array.isArray(data)` 短路：`if data.is_falsy() { return data }` 保留 `undefined`/`null`/`false`/`0`/`""` 原值及标签，其余仅 `data.tag() == JS_OBJECT` 返回 `true`（`OBJ_PLAIN` 与 `OBJ_DATE` 均具 `JS_OBJECT`，而 `JS_ARRAY`/`JS_FUNC` 返回 `false`）。
  - `filter_keys` / `map_values` / `value_map` / `pick` / `omit` / `define_property`（含 `define_property_str` 与 `define_property_sym`）在参数顺序、缺失键/重复键/显式 `undefined`、`forced` 开关、`Rc` 共享引用浅复制、原型链只读查找与 `configurable`/`writable`/`enumerable` 校验上与上游实现一致。

### 4.2 `vendor/cosmokit/tests/misc_consumer.at` 与 `misc.spec.at` 审计

- `misc_consumer.at`（39 行）通过 `pub use misc.*` 与 `pub use misc.map_values as value_map_alias` 重导出全部公开类型与函数，并提供跨模块消费函数 `array_from_consumer` 与 `attach_hidden_pair`。
- `misc.spec.at`（469 行）无任何重复库逻辑，直接导入 `misc` 与 `misc_consumer` 执行 `run_case_1`～`run_case_5`，并输出 `TRACE|` JSON 与 `CASE_PASS|` / `ALL_SPEC_PASS|5`。

### 4.3 生成 Rust 代码（`generated.rs`）审计

检查 `--keep-rc` 保留目录 `auto-pkg/rust/src/generated.rs`（3873 行，编译产物后已按要求清理）：
- **100% A2R 产出**：`a2r-proof.json` 报告 `engine = "a2r"`、`a2r_dispatches = 1`、`legacy_dispatches = 0`；`generated.rs` 中零 `extern "C"`、零手写 stub。
- **跨模块别名与消费调用实化**：
  - `run_case_3` 中调用的 `misc_consumer.value_map_alias` 在 `generated.rs:848` 直接编译为 `fn_p3_appm4_misc_map_values(&l2_obj, move |p0: RecT3_appm4_misc_JsVal, p1: A2xStr| fn___closure_p3_appm4_main_run_case_3_1(a2x_dyn_share(&__cap_dyn_103_0)?, &p0, p1.as_str()))`；`misc.value_map` 定义于 `generated.rs:3400-3404` 并转发至 `fn_p3_appm4_misc_map_values`。
  - `run_case_5` 中调用的 `misc_consumer.attach_hidden_pair`（`generated.rs:1569`）编译为真实跨模块函数 `fn_p3_appm13_misc_consumer_attach_hidden_pair`（`generated.rs:3592-3599`），依次调用 `fn_p3_appm4_misc_define_property_str`（`generated.rs:3569`）与 `fn_p3_appm4_misc_define_property_sym`（`generated.rs:3577`），再进入 `fn_p3_appm4_misc_define_property`（`generated.rs:3473-3566`）。
- **共享捕获与引用身份**：闭包日志对象通过 `a2x_dyn_share` 共享底层 `Rc`，`define_property` 原地更新 `props` 表并返回克隆的 `JsVal` 句柄，`same_ref` 经 `a2x_dyn_eq`（`Rc::ptr_eq`）维持对象引用身份一致。

---

## 5. 独立 OS 临时目录 Auto 探针（T-05 必验）

在工作树外隔离 OS 临时目录（`dsh003-rev-probe-*`，`TemporaryDirectory` 退出即自动清理）构造独立 Auto 包，直接复制导入 `misc.at` 与 `misc_consumer.at`（未修改仓内任何源码），经 `auto.exe rust src/main.at`（`AUTO_ACE_RUST=ace`）与 `rustc --edition 2021` 编译运行，并交叉对照 Node `Object.keys`：

1. **数字字符串键与前导零 `"02"` 排序**：
   - 插入顺序 `"0", "02", "100", "3", "b", "a"`：`own_enumerable_string_keys()` 输出 `PROBE_ORDER=0,3,100,02,b,a`（与 Node `Object.keys` 实测 `0,3,100,02,b,a` 一致）。
   - 另加对照插入顺序 `"b", "02", "100", "0", "3", "a"`：输出 `0,3,100,b,02,a`（与 Node `Object.keys` 实测 `0,3,100,b,02,a` 一致），证明 `"02"` 保持在 `"b"` 之后、不被当作数组索引排序。
2. **`pick` / `omit` 重复键与缺失键**：
   - `pick(obj, true, ["3", "3", "02", "missing"], false)` 输出 `PROBE_PICK=3,02|5|2`（重复 `"3"` 去重保留值为 `5`，`"02"` 保留值为 `2`，缺失键不生成）。
   - `omit(obj, true, ["02", "02", "missing"])` 输出 `PROBE_OMIT=0,3,100,b,a`。
3. **隐藏 symbol 属性与跨模块消费者**：
   - `define_property_sym(obj, hsym, JsVal.of_str("hidden_payload"))` 后再经 `misc_consumer.attach_hidden_pair(obj, "h_str", esym, ...)` 追加隐藏 string/symbol 属性：
   - `obj.own_enumerable_keys()` 仍仅含 `0,3,100,02,b,a`（隐藏 symbol 与隐藏 string 均不可枚举），`obj.get_prop(JsKey.sym(hsym)).as_str()` 读出 `"hidden_payload"`，`same=true`、`pair_same=true`；经 `misc_consumer.value_map_alias` 映射 `picked` 得出 `mapped_3=15`。
4. **`is_plain_object(false)` 与 `is_plain_object(0)` 精确返回值**：
   - 实测 `PROBE_FALSY=false_tag:2:val:false|zero_tag:3:val:0|distinct:true`，精确对应 `JS_BOOL(2)` 布尔 `false` 与 `JS_INT(3)` 整数 `0`，二者标签与引用均严格区分（并非统一折叠为布尔 `false`）。
5. **独立编译期负例**：
   - `Promisify<int>.resolve("bad")` 经 `auto.exe rust src/main.at` 编译退出码 `1`，报错 `verify.type-mismatch expr e1: param 0 (i32) does not match eval_args[0] (str)`。

---

## 6. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 文档前置引用 | `docs/designs/014-native-harness.md:38` 已包含链接 `[交付报告](../reports/003-dsh-cosmokit-misc.md)`，该报告按流程在 T-06 创建，当前工作树中尚未生成 | T-06 合入阶段务必按该路径生成 `docs/reports/003-dsh-cosmokit-misc.md`，并同步更新 `docs/roadmaps/native-harness.md` 的 PLAN-003 状态列 |
| F-2 | S4（非阻塞） | 映射消费者清点粒度 | `upstream/maps/vendor/cosmokit/src/misc.toml` `[consumers].upstream_files` 登记了 29 个文件（27 份外部消费文件 + `vendor/cosmokit/src/array.ts`、`vendor/cosmokit/src/types.ts`），未单独列示包聚合导出文件 `vendor/cosmokit/src/index.ts`（`export * from './misc.ts'`） | 保持现状即可；后续若统一 `[consumers]` 收集规则，可补充 `vendor/cosmokit/src/index.ts` 或区分直接/聚合重导出 |

---

## 7. 交接建议

PLAN-003 在 committed baseline `7f8870670d2602716f7fb4605f589a48795b2ad9` 上通过全部 T-05 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-06（合入阶段）**：核实 `wt-guard.ps1`、rebase 到最新 `main`、快进合回、在主检出落地复验、生成 `docs/reports/003-dsh-cosmokit-misc.md`、更新计划与路线状态并归档至 `docs/plans/archived/003-dsh-cosmokit-misc.md` 后清理 worktree。
