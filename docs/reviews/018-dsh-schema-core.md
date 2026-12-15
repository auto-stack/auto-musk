---
plan: PLAN-018
plan_id: PLAN-018
plan_revision: 1
stage: review
task_id: T-06
commit: 7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91
reviewed_commit: 7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-15
---

# PLAN-018 独立复审报告 · Schemastery 构造、解析与标准验证接口

> **复审结论**：**`outcome: pass`**（`commit: 7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[018-dsh-schema-core.md](../plans/018-dsh-schema-core.md)（`plan_id: PLAN-018`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05 独立重放、`vendor/schemastery/pac.at` 跨包消费、`cosmokit.index.*` 桶约束、纯 Auto 零 FFI 卫生、`schemastery-LICENSE` 核对及 `$env:TEMP` 全新独立消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-018/auto-musk`（分支 `plan-018-dev`）
- **提交范围**：`7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91`（`dsh(018): implement schemastery core, standard interface, and multi-pkg checks`，14 files changed, +2637/-33）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/schemastery/src/index.ts` blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、计划或设计文件；所有命令均针对 `D:/autostack/.wt/musk-018/auto-musk` 与 `--repo D:/github/deepseek-harness` 并使用 `python -B` 执行；`$env:TEMP` 独立消费者包及临时输出目录均在检查后清理；唯一写入文件为本复审报告 `docs/reviews/018-dsh-schema-core.md`（未提交）。

---

## 1. 提交卫生、纯 Auto 与许可核查

1. **`git -C D:/autostack/.wt/musk-018/auto-musk show --stat 7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91`**（退出码 0）：
   - 改动限于 14 个目标文件：`docs/designs/014-native-harness.md`、`docs/plans/018-dsh-schema-core.md`、`tests/test_dsh_018_schema_core.py`、`tools/dsh/probes/schema-core-consumer-b.ts`、`tools/dsh/probes/schema-core-types.ts`、`tools/dsh/probes/schema-core.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/licenses/schemastery-LICENSE`、`upstream/maps/vendor/schemastery/src/index.toml`、`vendor/schemastery/pac.at`、`vendor/schemastery/src/index.at`、`vendor/schemastery/tests/schema-core.spec.at`、`vendor/schemastery/tests/schema_core_consumer_b.at`。
   - `HEAD` 确认为 `7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91`。
2. **禁止项与隔离边界扫描**：
   - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-018\auto-musk 下无任何 reparse point`（零 junction/symlink）。
   - `use.rs`：`git -C D:/autostack/.wt/musk-018/auto-musk ls-files "*use.rs*"` 返回零匹配。
   - `extern "C"`：`git -C D:/autostack/.wt/musk-018/auto-musk grep -n 'extern "C"' -- vendor/ tools/ tests/` 返回零匹配（纯 Auto 实现，零 FFI）。
3. **桶导入与许可证核对**：
   - [`vendor/schemastery/pac.at`](../../vendor/schemastery/pac.at) 声明 `dep "cosmokit" { path: "../cosmokit" }`。
   - [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 第 7–13 行仅从 `cosmokit.index.*` 导入（`Dict`、`JsKey`、`JsSymbol`、`JsVal`、`clone`、`is_non_nullable`、`is_nullable`），零绕过桶导入。
   - [`upstream/licenses/schemastery-LICENSE`](../../upstream/licenses/schemastery-LICENSE) 与 `9c2670d3bce5275e0d1610272958121af87787bb:vendor/schemastery/LICENSE` 字节完全一致（SHA-256 `034fb52b1d57360ecbae6cb1632a88f86fd7c3d3f5631a5f082710203dda0be7`，1071 字节）。
   - [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml) 含 `[package_imports]`（`pac_path = "vendor/schemastery/pac.at"`、`dep_name = "cosmokit"`、`dep_path = "../cosmokit"`、`barrel_prefix = "cosmokit.index"`）、20 项 `[[symbols]]`、3 项 `[[tests]]`、分阶段 `[deferred]`（`plan_019`～`plan_022`）及如实登记的 `[gaps].first_class_closure_table`，未见伪造指标或绕过逻辑。

---

## 2. 独立验证命令与实测输出（V-01～V-05）

| 检查项 | 命令 | 退出码 | 实测输出摘要 |
|---|---|---|---|
| `check-source 010` | `python -B D:/autostack/.wt/musk-018/auto-musk/tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-018/auto-musk` | 0 | `check-source PASS plan=010 commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=41` |
| `check-source 018` | `python -B D:/autostack/.wt/musk-018/auto-musk/tools/dsh/verify.py check-source 018 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-018/auto-musk` | 0 | `check-source PASS plan=018 commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=20` |
| `compare 010` | `python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --out-dir $out010` | 0 | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=6d8daafe7b706604`；`exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `compare 018` | `python -B tools/dsh/verify.py compare 018 --repo D:/github/deepseek-harness --out-dir $out018` | 0 | `compare PASS plan=018 vitest=skip(probe) auto_cases=3 traces=13 bin_sha256=2c1de2a3126ec6c2`；`exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `010` + `018` 单测 | `python -B -m unittest -v tests/test_dsh_010_cosmokit_index.py tests/test_dsh_018_schema_core.py` | 0 | `Ran 9 tests in 1592.341s` — `OK`（`test_dsh_010_cosmokit_index.py` 5/5、`test_dsh_018_schema_core.py` 4/4 全通） |

`compare 018` 回执实测跨包消费记录核对：
- **TS 侧（`ts_resolved_imports`）**：`@deepseek-ai/schemastery` 解析至 `vendor/schemastery/src/index.ts`（SHA-256 `a6647b51...`），`@deepseek-ai/cosmokit` 解析至 `vendor/cosmokit/src/index.ts`（SHA-256 `1087da74...`）及 6 个子模块（`array.ts`、`misc.ts`、`types.ts`、`volatile.ts`、`string.ts`、`time.ts`）。
- **Auto 侧（`auto_consumed_files`）**：真实加载独立包 `cosmokit`（`pac.at` + 7 个 `src/*.at`）、`schemastery`（`pac.at` + `src/index.at`）及应用消费模块 `schema-core.spec.at`、`schema_core_consumer_b.at`。

---

## 3. 逐项源码与验收标准核查（AC-01～AC-04）

- **AC-01 / V-01（可调用身份、单调 UID 与二元返回）**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 实现 `Schema.from_options`（复制自有可枚举字符串键、非枚举只读 `uid`、初始化 `meta`、`kSchema` 原型）、`schema_callable`（取 `resolve` 第 0 项）、`schema_bind_to_string`（绑定 `uid` 支持解构后调用 `toString`）及 `ResolveResult`（区分 `single(v)`、`pair(v, undefined)` 与 `pair(v, 0)`）。跨消费模块 `schema_core_consumer_b.at` 与 `schema-core.spec.at` 共享 `_schemastery_index` 产生 `[0, 1, 3]` 单调 `uid`。
- **AC-02 / V-02～V-03（默认值隔离、ignore/required/loose 次序与错误分流）**：`resolve_impl`（第 804–856 行）严格保持无 schema 直返、`ignore` 先于 `required`/`default`、`is_nullable(cur_data) && s_type != "lazy"` 下先校验 `required` 再 `clone(fallback)`；缺失解析器（`rk == 0`）在 `try/catch` 外部抛出 `ValidationError` 不被 `loose` 吞掉；自定义或内置解析器抛错在 `!loose` 时透传，在 `loose` 时返回 `schema.meta().get_default()`。`ValidationError` 格式化保留原始 `options.path` 引用，对非 `[]`/未传路径省略前缀，对字符串/整数/`JsSymbol` 片段分别格式化为 `.seg`、`[0]`、`[Symbol(Symbol(desc))]`。`validation_error_is` 通过原型链读取 `JsSymbol.for_key("ValidationError")`，不以 `.name` 字符串判断。
- **AC-03 / V-04（类型分工与双端正反控）**：`tools/dsh/probes/schema-core-types.ts` 与 `test_dsh_018_schema_core.py::test_v04_compile_positive_and_negative_ts_and_auto` 覆盖 TS 3 组负控（非法 `path`、3 元 `Resolve`、错配 `Schema<string>`）与 Auto 跨包 1 组正控 + 3 组负控（错配 `TypedSchema<int, int, ModePlain>`、错参 `schema_resolve`、错签名回调）；`test_v04_three_mandatory_mutation_negative_controls` 分别篡改桶导入（`cosmokit.types.clone`）、`pac.at` 依赖路径、`validation_error_is` 改按 `name` 判断、以及 `ResolveResult.pair` 吞掉 `adapted`，4 次变异均按预期拒绝或触发 `divergence`。
- **SD-01**：[`docs/designs/014-native-harness.md`](../../docs/designs/014-native-harness.md) §2.1 第 47 行已登记 `vendor/schemastery/src/index.ts`（`core` 切片，PLAN-018）的符号映射、实测范围及前置多包编译能力闭合情况。

---

## 4. `$env:TEMP` 全新独立外部消费者包实测

在 `$env:TEMP` 下新建独立外部包 `plan018-external-probe`（仅含 `pac.at` 与 `src/main.at`），`pac.at` 显式声明：
- `dep "cosmokit" { path: "D:/autostack/.wt/musk-018/auto-musk/vendor/cosmokit" }`
- `dep "schemastery" { path: "D:/autostack/.wt/musk-018/auto-musk/vendor/schemastery" }`

`src/main.at` 仅通过 `cosmokit.index.*` 与 `schemastery.index.*` 导入，使用 `D:/autostack/auto-man/target/debug/auto.exe rust src/main.at`（`AUTO_ACE_RUST=ace`）生成 Rust 并经 `rustc --edition 2021` 编译执行，独立注入两类错误至 `schema_resolve_with_custom`、`standard_validate_with` 与 `validation_error_is`：

- **构建与 A2R proof**：`[a2r] project form: 9 modules -> rust/src (entry \`main\`)`、`AUTO_EXIT=0`、`RUSTC_EXIT=0`、`RUN_EXIT=0`，`proof.json` 为 `{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`。
- **实测原样输出**：
  - `(a)` 伪造普通错误对象 `{ name: "ValidationError", message: "spoof" }`（无 `Symbol.for("ValidationError")`）：
    `PROBE_A|spoof_is_ve=false|resolve_threw=true|resolve_is_ve=false|rethrown=true|name=ValidationError|msg=spoof|caught_is_ve=false`
  - `(b)` 在外部包手工构造带 `Symbol.for("ValidationError")` 标记与 `options.path = ["ext", 1]` 的跨模块 `ValidationError`（未调用 `new_validation_error`）：
    `PROBE_B|foreign_is_ve=true|resolve_threw=true|resolve_is_ve=true|ok=false|cnt=1|msg=$.ext[1] foreign boom|has_path=true|path_len=2|p0=ext|p1=1|same_path_ref_self=false`
- **核验结论**：`validation_error_is` 对伪造同名对象返回 `false` 且 `standard_validate_with` 将其原样重抛（`take_thrown_error` 取回 `{name:"ValidationError", message:"spoof"}`）；对外部包手工构造的跨模块 `ValidationError` 返回 `true`，且 `standard_validate_with` 将其捕获为 `StandardResult`（`ok=false`、`cnt=1`、`msg=$.ext[1] foreign boom`、保留原 `path` `["ext", 1]`）。实测后 `$env:TEMP` 临时目录已彻底清理（`TEMP_CLEANED=True`）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`Schema.from_options` 的 `meta` 缺省判定边界**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 第 393–396 行以 `!has_meta || schema_obj.get_str("meta").tag() == undef_tag` 初始化空 `meta`；上游 `index.ts` 第 281 行为 `schema.meta ||= {}`（会同时替换显式传入的 `null`/`false`/`0`/`""` 等假值）。常规传入 `{}` 或省略 `meta` 时等价，后续 `019`～`022` 若涉及 `meta: null` 夹具可顺手对齐 `is_falsy()`。
2. **自定义解析器在 `StandardSchemaProps.validate` 与 `standard_validate_with` 的入口分工**：因 Auto A2R 尚不支持将 `fn(...)` 指针存入 `List` 或结构体字段（已在 [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml) `[gaps].first_class_closure_table` 如实登记），内置类型走 `s.standard().validate(item)`，自定义运行时解析器通过 `standard_validate_with(s.standard(), item, resolver_cb)` 传入闭合分发回调；该边界对后续 `019`～`022` 保持透明。
