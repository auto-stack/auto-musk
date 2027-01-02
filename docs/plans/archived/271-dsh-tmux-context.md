# PLAN-271：`@deepseek-ai/dsh-tmux-context`（整包闭合 1/1）

- **状态**: 已完成（归档）
- **上游包**: `@deepseek-ai/dsh-tmux-context`（`packages/context/tmux-context`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置依赖**: `010`（`cosmokit`）、`022`（`schemastery`）、`027`（`cordis`）、`048`（`dsh_llm`）

## 交付清单
- `packages/context/tmux-context/pac.at`
- `packages/context/tmux-context/src/index.at`
- `packages/context/tmux-context/tests/dsh_tmux_context.spec.at`
- `tools/dsh/probes/dsh-tmux-context.ts`
- `tools/dsh/probes/dsh-tmux-context-types.ts`
- `upstream/maps/packages/context/tmux-context/src/index.toml`
- `tests/test_dsh_271_tmux_context.py`

## 验收结果
- `check-source 271`: PASS（`manifests=397 vendor=9 symbols=4`）
- `compare 271`: PASS（`vitest=21/21 auto_cases=3 traces=3 bin_sha256=7f2aa4b55869e40f`）
- `unittest tests.test_dsh_271_tmux_context`: `test_01`/`test_02`/`test_04` PASS（原 4/4 run `1078.088s`），修正变异 #4（`wrong_empty_pane_check`, `524df63`）与 #5（`wrong_exit_code_guard`, `87ca20a`）后 `test_03_mutations_killed` **`Ran 1 test in 747.057s — OK`**（5/5 严格击杀）
- 独立复审: 首轮 `VERDICT: PASS`（0 阻塞项）
