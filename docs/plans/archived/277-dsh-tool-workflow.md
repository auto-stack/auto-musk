# PLAN-277: `@deepseek-ai/dsh-tool-workflow`（整包闭合 3/3）

- **状态**: 已完成（已归档）
- **上游包**: `@deepseek-ai/dsh-tool-workflow`（`packages/workflow/tool-workflow`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **依赖**: `010`, `022`, `027`, `036`, `048`, `049`, `052`, `056`, `058`, `089`, `133`

## 范围（3/3）
- `src/types.ts` → `packages/workflow/tool-workflow/src/types.at`
- `src/record.ts` → `packages/workflow/tool-workflow/src/record.at`
- `src/index.ts` → `packages/workflow/tool-workflow/src/index.at`

## 验收与结果
- `check-source 277`: PASS（`manifests=397 vendor=9 symbols=10`）
- `compare 277`: PASS（`vitest=33/33 auto_cases=3 traces=3 bin_sha256=fe24418686688d51 first_diff=None`）
- `unittest tests.test_dsh_277_tool_workflow`: `test_01`/`test_02`/`test_04` PASS（原运行 `1809.600s`），修复 `case_3` 延迟 `resultPromise` 后 `test_03_mutations_killed` **`Ran 1 test in 1367.506s — OK`**（5/5 变异严格击杀）
- 独立复审: Round-1（`81a7817`）& Round-2（`7465244`）均 **`VERDICT: PASS`**（0 阻塞项，详见 [复审](../../reviews/277-dsh-tool-workflow.md)）
