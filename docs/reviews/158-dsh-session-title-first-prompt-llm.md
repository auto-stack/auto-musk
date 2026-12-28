# PLAN-158 独立复审 · `@deepseek-ai/dsh-session-title-first-prompt-llm`（1/1，闭合 `session-title*` 3/3）

- **复审日期**：2026-12-28
- **被审提交**：`plan-158-dev` @ `4cf217e`（基线 `c08bacd`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`）

## 审计摘要

1. **Diff 与范围**：10 文件（`+1556`，零删除，无 `__pycache__`/`.pyc`），严格限定于 `PLAN-158`；确认上游 `packages/session/` @ `9c2670d3` 全部 3 个 `session-title*` 包（`session-title`、`session-title-llm`、`session-title-first-prompt-llm`）均已移植并锁定。
2. **源码等价（1/1）**：`name`、`inject_services`、`config_schema`、`stf_resolve_config`、`select_effort`（兼容 `TAG_ARRAY` + `TAG_FROZEN_ARRAY`）、`stf_system_prompt`（5 行逐字节一致）、`stf_frame_messages`、`stf_title_from_output`（贪心 `3,2,1` + 空白边界 + 内嵌标记守卫）、`stf_title_from_response` 与 `apply`（异步拒绝空消息与解析错误）均对齐固定锚点 `9c2670d3`。
3. **独立校验与纯度**：复审子代理独立运行 `check-source 158` 通过（`manifests=397 vendor=9 symbols=4`）；零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel；5 项变异锚点唯一、`ISO_ROOT_DIRS` + `max_workers=1`。

## 非阻塞意见（2）

1. `stf_first_non_empty_line` 除 `\n`/`\r\n` 外也按孤立 `\r` 切行，而上游 `text.split(/\r?\n/u)` 不切孤立 `\r`；仅影响含裸 `\r` 的极端输出，不影响常规模型输出及 `\r\n`/`\n`。
2. `plan-158-dev` 基于 `c08bacd`，`main` 新增了 2 笔无关桌面端提交（`9aac0b6`, `789856b`），合入前按规范执行 `git rebase main` 后 `--ff-only` 合并。
