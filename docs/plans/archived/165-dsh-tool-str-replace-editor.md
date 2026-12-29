# PLAN-165 · `@deepseek-ai/dsh-tool-str-replace-editor`

> 状态：实施中（`plan-165-dev`） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-tool-str-replace-editor`（1/1 源文件：`src/index.ts`）

## 范围

- `packages/fs/tool-str-replace-editor/src/index.at` ← `packages/fs/tool-str-replace-editor/src/index.ts`（blob `fa3c5a74e685710cc39c6e38cffcb2245c2c8140`）
- 映射：`upstream/maps/packages/fs/tool-str-replace-editor/src/index.toml`
- 探针：`tools/dsh/probes/dsh-tool-str-replace-editor{,-types}.ts`
- Auto 规范：`packages/fs/tool-str-replace-editor/tests/dsh_tool_str_replace_editor.spec.at`
- 单测：`tests/test_dsh_165_tool_str_replace_editor.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 165` PASS（manifest、blob、symbol map）。
2. `packages/fs/tool-str-replace-editor/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 165` PASS（含 `tests/tools.spec.ts` 全量上游 Vitest `16/16` 与 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
