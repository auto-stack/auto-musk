# PLAN-100 独立复审 · `@deepseek-ai/dsh-tool-executor-ptc` 核心与 SDK 生成器（第 1/2 片，7/10）

- **复审轮次**: R1（只读）
- **被审提交**: `43ff443cd830c35ead245198aecaeae3582a2fb2` (`43ff443`)
- **分支 / 工作树**: `plan-100-dev` / `D:/autostack/.wt/musk-100/auto-musk`
- **复审子代理**: `c28ae969-8120-4163-9a00-d34540b27c0b`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`
- **非阻塞问题**: `non_blocking_findings: 2`

## 核查要点

1. **纯 Auto 与卫生**：9 个包内文件（`pac.at`、7 个 `src/*.at`、`tests/tool_executor_ptc_core.spec.at`）零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零跨包 barrel 绕过，全部 LF-only。
2. **源码级语义对齐（对比固定提交 `9c2670d3`）**：`types.at`、`runtime_types.at`、`client.at`、`config.at`（`natural().min(1)` 默认 `1024`/`10`）、`errors.at`（`ToolCallLimitExceededError` 逐字文案及 `CodeRunFailedError`/`CodeResetFailedError` 继承与原型链）、`ts_types.at`（迭代栈、`TypeDocument`、`*/` 转义、bash 示例、UTF-16 排序）、`py_types.at`（`RESERVED` 35+`__debug__`、`TYPING_ORDER`、上限 `120`/`180`、Hangul L/V/T 组合、`py_bigint_str_from_f64`、迭代栈 `TypedDict`、`pass` 与指令文案 1474 字符全同）全部核验通过。
3. **锁、映射、验证器与收据**：`upstream/dsh.lock` `[leaves."100"]`（9 项 git blob 与全量 import 清单逐位一致，3 项 `scc_deferred_sources` 准确）、7 份 TOML、`PLAN_SPECS["100"]`（`66/66`, `extra_upstream_specs` 含 `py-types.spec.ts`）、`test_dsh_100_tool_executor_ptc_core.py`（2 负例 + 5 非等价变异锚点全部唯一）及收据目录 `C:/Users/zhaop/AppData/Local/Temp/auto-musk-dsh-100-nshp5klu`（`vitest=66/66`, `a2r`, `legacy_dispatches=0`, `bin_sha256=751d9114779d4827`, `auto-traces.jsonl == ts-traces.jsonl`, SHA256 逐位一致）均核验通过。

## 非阻塞问题

1. `packages/core/tool-executor-ptc/src/py_types.at:586`：`py_field_name_ok` 使用 `n >= 4` 判断 dunder，上游 `py-types.ts:669` 允许 `"__"` 与 `"___"`（将 `n >= 4` 改为 `n >= 2` 即可精确对齐；上游 `py-types.spec.ts` 未覆盖该边界）。
2. `tools/dsh/probes/tool-executor-ptc-core.ts:227` 与 `packages/core/tool-executor-ptc/tests/tool_executor_ptc_core.spec.at:382`：`cjk_bare` 断言字符串误写为 `-> 路径Output:`（夹具 `output` 为 `{ type: 'string' }`，实际输出 `-> str:`），导致双端均记录 `false`；实现本身正确。

## 有界纯 Auto 近似记录（信息性）

- `py_is_xid_start`/`py_is_xid_continue`（`py_types.at:85-127`）与 `py_nfkc`（`py_types.at:196`）采用覆盖上游用例的有界范围/兼容映射表，未内置完整 UCD 表或递归分解/CCC 重排。
- `py_describe`（`py_types.at:356`）省略 `LONE_SURROGATE` 转义（Auto UTF-8 `Str` 不支持孤立代理项）。
- `py_render_constrained_scalar`（`py_types.at:541-542`）以 `py_has_own` 判断 `const`/`enum`（对已校验 JSON Schema 与 `!== undefined` 等价）。
