# PLAN-148 独立复审 · `@deepseek-ai/dsh-fs-observation-policy`（2/2）

- **复审日期**：2026-12-27
- **被审提交**：`plan-148-dev` @ `3a086fb`（基线 `323007c`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 审计摘要

1. **Diff 与共享文件**：共 12 文件（`+1061`，零删除），`tools/dsh/verify.py`（`+55`）与 `upstream/dsh.lock`（`+26`）严格纯新增。
2. **源码等价（2/2）**：`types.at` 镜像 `FsObservationActor`；`index.at` 完整对齐 `name`、`op_owner`、`ObservedStateGate` 引用身份隔离、`gate_write_intent`、`gate_require_present` / `editIntent` / `deleteIntent`（`FS_NOT_OBSERVED` / `FS_NOT_FOUND` 错误码与消息）、同步无抛错 `gate_observe`、`ctx.effect` 清理 disposer 及异步 Promise 拒绝包装（不调用 `next()`）。
3. **锁文件与映射**：4 个上游 blob SHA、`depends_on = ["010", "027", "066"]`、`scc_shared_targets = []`、`scc_deferred_sources = []` 及 2 份 `.toml` 映射全部与固定提交一致。
4. **纯度**：零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel。
5. **探针与变异**：4 cases / 8 traces 与 `PLAN_SPECS["148"]` 对齐；5/5 变异锚点唯一且全部击杀（`skip_dispose_gate_clear` 替换为 `wrong_delete_intent_verb` 并在隔离目录实测击杀）。

## 非阻塞意见（3）

1. `packages/fs/fs-observation-policy/src/index.at:50-53`：`op_owner` 仅检查 `TAG_OBJECT`/`TAG_FUNC`，未包含 `TAG_ARRAY`。
2. `packages/fs/fs-observation-policy/src/index.at:57-97`：`gate.owners` 使用强引用数组（挂载期不弱回收，销毁时清空）。
3. 双端探针未单列 dispose 后 remount 前返回 `undefined`、无 owner `fs/observed` 空操作与第二个 downstream decider 未调用（实现已对齐且由上游 `24/24` Vitest 覆盖）。
