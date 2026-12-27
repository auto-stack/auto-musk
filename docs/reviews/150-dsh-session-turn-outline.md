# PLAN-150 独立复审 · `@deepseek-ai/dsh-session-turn-outline`（4/4）

- **复审日期**：2026-12-27
- **被审提交**：`plan-150-dev` @ `e6ea69d66a38a268aa567d455b42122b3868b845`（基线 `26eddec`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 审计摘要

1. **Diff 与共享文件**：共 16 文件（`+1563`，零删除，无 `__pycache__`/`.pyc`），`tools/dsh/verify.py`（`+62`）与 `upstream/dsh.lock`（`+42`）纯新增。
2. **源码等价（4/4）**：
   - `projection.at` vs `src/projection.ts`（`bee33132658dbf16e5585de8ed2dcc8a98ffd322`）：常量（`PROMPT_PREVIEW_LIMIT = 50`、`RESPONSE_PREVIEW_LIMIT = 120`、`key = "turnOutline"`、`stateVersion = 2`、`wire.summary = false`、`wire.view = state => state.turns`）、`to_preview`（`cap = limit * 2`、非文本跳过、`raw_len == 0` 拼接语义、`unread` 标记、ECMAScript `\s` 折叠与 trim、`limit - 1` UTF-16 切片 + `\u2026` 省略号）、`to_validate_entries`/`to_validate_state`（strict own-key、IEEE-754 安全整数 17 项边界 0 偏差、UTF-16 长度上限、`session_seq` 品牌化、严格递增 `turn` 校验）、`to_dispatch`/`to_safe_wrap` 以及 `to_apply`（`turn/start`、`user/message`、`assistant/message`、`turn/end` 全分支及同引用保持语义）逐行对齐。
   - `index.at`（`a5dd6f2198e869d0052244f76d9aacaee079f6b8`）、`types.at`（`d7d50d3c3247c15831161eb1bfb484c0325e9be8`）、`client.at`（`9d15affea05aac9c38ee461ef131a89088acea33`）完整对齐。
3. **锁文件与映射**：6 个上游 blob SHA、`depends_on = ["010","027","052","053"]`、`scc_shared_targets = []`、`scc_deferred_sources = []` 及 4 份 `.toml` 映射完全一致。
4. **纯度**：零 `.rs`、零 CRLF、零禁用 token（`extern "C"`/`use.rs`/`prop_own_value`），跨包导入全部走 `*.index.*` barrel。
5. **探针与变异**：5 cases / 10 traces 1:1 对齐；5/5 变异锚点唯一且全绿击杀。

## 非阻塞意见（4）

1. `to_is_nonneg_int` 拒绝 `-0`（`TAG_NEG_ZERO`），而 Zod `z.number().int().nonnegative()` 接受 `-0`（与现有 `dsh-session-stats` `ss_is_nonneg_int` 约定一致）。
2. `to_validate_entries` 仅检查 `TAG_ARRAY`（tag 5），未显式放行 `TAG_FROZEN_ARRAY`（tag 9）。
3. `to_init()` 每次分配新的 `{ turns: [], draft: "" }`，未复用共享 `EMPTY_OUTLINE` 单例引用。
4. `to_utf16_slice`/`to_collapse_and_trim` 因 Auto `Str` 为 UTF-8 会将孤立 UTF-16 代理项替换为 `U+FFFD`；合法代理对解码与 UTF-16 预算/切片完全对齐。另 `pac.at` 列出 `dsh_session_projection` 镜像上游 `peerDependencies` 与 `dsh-session-stats/pac.at`。
