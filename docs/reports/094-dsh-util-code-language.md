# PLAN-094 交付报告 · `@deepseek-ai/dsh-util-code-language`

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`）
- **功能提交**: `6830412`（`plan-094-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/util/code-language/src/index.ts` (1/1，61 语言 / 115 扩展名)
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、barrel-only `cosmokit.index`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 094` | `PASS`（`manifests=397`, `vendor=9`, `symbols=3`, `scc_deferred_sources=[]`） |
| `compare 094` | `PASS`（Vitest `73/73`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=28dcc35caf607351`） |
| `test_dsh_094_util_code_language.py` + `011` | `7/7 OK`（2 负例 + 5/5 非等价语义变异被杀） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0` |

## 关键记录

- Auto 关键字避让：参数/局部变量 `ext` 重命名为 `suffix`。
- 转义约束：哨兵值 `\x00__NONE__` 改为 `"__NONE__"`（因 `ascii_lower_units` 将 ASCII `A`–`Z` 折叠为小写，数学上不可能碰撞）。
- 变异体有效性：原 `no-backslash-sep` 经分析为等价变异体（所有合法扩展名均为 `[a-z0-9]+` 不含 `\`），已替换为非等价变异体 `no-case-folding` 并验证 5/5 全杀。
- 已知非阻塞备注：`ascii_lower_units` 采用 ASCII 大小写折叠（`A`–`Z`），与纯 ASCII 扩展名语义等价。
