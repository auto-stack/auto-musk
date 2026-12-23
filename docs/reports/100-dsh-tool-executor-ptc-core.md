# PLAN-100 交付报告 · `@deepseek-ai/dsh-tool-executor-ptc` 核心与 SDK 生成器（第 1/2 片，7/10）

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 2`）
- **功能提交**: `43ff443`（`plan-100-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/core/tool-executor-ptc/src/{types,errors,config,runtime-types,client,ts-types,py-types}.ts`（7/10；剩余 3 文件 `ptc-calls.ts`/`ptc.ts`/`index.ts` 推迟至 `PLAN-101`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`[package_imports]` 校验 `dsh_tools.index`/`dsh_llm.index`/`schemastery.index`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 100` | `PASS`（`manifests=397`, `vendor=9`, `symbols=12`, 3 项 `scc_deferred_sources`） |
| `compare 100` | `PASS`（Vitest `66/66`: `py-types.spec.ts` 53 + `ts-types.spec.ts` 13, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=751d9114779d4827`） |
| `test_dsh_100_tool_executor_ptc_core.py` + `011` | `7/7 OK`（`test_01`/`test_02` + `test_dsh_011` `4/4` 于 `task-32203`；修正 `errors.at` 变异锚点后 `test_03` 5/5 变异被杀于 `task-32213` `1025.510s`） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 2` |

## 关键记录

- **纯 Auto 编译适配**：替换科学计数法浮点字面量（`1.0e21d` → 累乘循环；`1.7976931348623157e308d` → `(f - f) != 0.0d`）；将保留字 `task` 重命名为 `cur_task`；补齐 `js_new_harness_error` 第 3 参数 `JsVal.of_undefined()`；将 `Str > Str` 替换为基于 `str_to_utf16` 的 UTF-16 字典序比较；将 `py_nfkc_decompose_cp`/`py_big_mul2`/`py_big_add_bit` 的 `List<int>` 原地修改改为 `JsVal` 数组；在 `py_str_in_arr` 补齐 `TAG_ARRAY` 守卫。
- **纯 Auto 精确 BigInt 十进制格式化**：`py_bigint_str_from_f64` 直接从 IEEE-754 `f64` 抽取二进制指数与有效位并执行十进制倍增，`2^60` 与 `1e21` 分别精确输出 `Literal[1152921504606846976]` 与 `Literal[1000000000000000000000]`。
- 2 项非阻塞备注（`py_field_name_ok` 的 `__`/`___` 边界及 `cjk_bare` 探针断言字符串 `-> str:`）与有界纯 Auto 近似范围已记录于复审报告，留待 `PLAN-101` 按需顺带收紧。
