# PLAN-218 交付报告 · `@deepseek-ai/dsh-api-session-controller` Host 子控制器批次（第 2 批，6/40，累计 16/40）

- **状态**: `completed`
- **上游锚点**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **包**: `@deepseek-ai/dsh-api-session-controller`（manifest blob `66a868209fb7e4ea973fc9852d7bfe4df80837c0`）
- **开发分支**: `plan-218-dev`（基于 `0e18b28`）
- **复审结论**: [Round 2 PASS](../reviews/218-dsh-api-session-controller-subcontrollers.md)（`blocking_findings: 0`, `non_blocking_findings: 6`）

## 交付范围（6/40 源码文件，累计 16/40，纯 Auto / 零 `.rs` / 零 FFI）

| 上游文件 | Auto 目标 | 上游 blob |
|:---|:---|:---|
| `history/listener.ts` | `packages/api/session-controller/src/history/listener.at` | `cb41847dbfa462416e5e962ac0482e4f98c70051` |
| `history/assistant-stream.ts` | `packages/api/session-controller/src/history/assistant_stream.at` | `b42a0aba29f12348ebb8cb1140658b376bdc1a41` |
| `history/controller.ts` | `packages/api/session-controller/src/history/controller.at` | `1899aff823aad1c315bbf99d4e39407ac947cc74` |
| `state/listener.ts` | `packages/api/session-controller/src/state/listener.at` | `15633a7cd8604263b7c238af8df07cb717a571a0` |
| `state/controller.ts` | `packages/api/session-controller/src/state/controller.at` | `60b97776d979d3a528e72da02764512666555277` |
| `web/controller.ts` | `packages/api/session-controller/src/web/controller.at` | `7e849e4cca5e503f9169bb3c0cef136fcba13b27` |

其余 24 个源码文件（5 个 Host 文件 + 19 个 `client/**/*.ts`）登记于 `upstream/dsh.lock` `[leaves."218"].scc_deferred_sources`。

## 验证结果

- `check-source 218`: PASS（`manifests=397`, `vendor=9`, `symbols=15`）。
- `compare 218`: PASS（3 份上游 unit host spec：`vitest=66/66`, `pending=0`, `total=66`；完整 6 模块 TS 类型探针开启 `exactOptionalPropertyTypes: true` 并复用 `vendor/{schemastery,loader,include}` `.d.ts`；4 用例 / 8 轨迹双端逐字节一致；双端对拍早期捕获并修复 `ListenerBuffer.items()` 重复消费异步拒绝语义）。
- `unittest` 与 8/8 变异击杀：`test_01`/`test_02`/`test_04` PASS；`task-7183`（`1976.275s`）击杀变异 #1–#6 与 #8；修正第 7 项 `state_ctrl_drop_rpc_id` 瞄准 `nextTurn` 后 `task-7189`（`3m16s`）确认触发 `TS vs Auto divergence`（`$.q0HasRpc`: TS `true` vs Auto `false`）。
- 纯度核验：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接。

## Rebase 提交映射（rebase 至 `main @ e098592`）

`git range-diff 0e18b28..2ae7f96 main..plan-218-dev` 全部 3 条提交补丁等价（第 1 条仅上下文行因相邻 `PLAN-254` 变动，`19 files changed, 5491 insertions(+)` 完全一致）：

| 旧提交（基线 `0e18b28`） | 新提交（基线 `e098592`） | 说明 |
|:---|:---|:---|
| `901dc2a` | `e32e049` | `feat(dsh): port @deepseek-ai/dsh-api-session-controller sub-controllers (PLAN-218)` |
| `035d7ab` | `256f5a2` | `fix(dsh): resolve PLAN-218 review findings (lazy iterator/async parity)` |
| `2ae7f96` | `e27aae4` | `docs(plan-218): archive review, report, and roadmap`（随后 `--amend` 补录本表） |
