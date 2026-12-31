# PLAN-217 · `@deepseek-ai/dsh-api-session-controller` Host 基础与子控制器模块（第 1 批，10/40）

- **状态**: `executing`
- **工作树**: `D:/autostack/.wt/musk-217/auto-musk`（分支 `plan-217-dev`）
- **上游锚点**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **包**: `@deepseek-ai/dsh-api-session-controller`（manifest blob `66a868209fb7e4ea973fc9852d7bfe4df80837c0`）

## 目标与范围

移植 `packages/api/session-controller/src/` 第 1 批 10 个 Host 基础与子控制器模块为纯 Auto（无 `.rs` / 无 FFI）：

1. `types.ts` → `types.at` (`49cd7c0f9d1d36b0d05af5a90dc30fe4cbc34392`)
2. `remote-events.ts` → `remote_events.at` (`f9112e9e1fb6d0fd96a315d77285b4bb8ddcfc80`)
3. `archived-session-gate.ts` → `archived_session_gate.at` (`b1f556b397b330871b804bb5383f8d0c484601d6`)
4. `assistant-stream.ts` → `assistant_stream.at` (`b34ec2ed73afaef69954d7b92e53422ac721b4ba`)
5. `catalog.ts` → `catalog.at` (`842f15429f8ed48042bff4724e8f250ea489cdb8`)
6. `continuation.ts` → `continuation.at` (`3be2a2be1d05090948912bc44a7b8fcd5a6579d7`)
7. `control.ts` → `control.at` (`7a9d04021ef7f561fa44f1aeb7b7cf5bd0b62e2e`)
8. `file-references.ts` → `file_references.at` (`44d3417928b033fec8191fa51c1e0bb51f99739a`)
9. `media-references.ts` → `media_references.at` (`7effd7a18e81836fdee4780e01c241a557872ac9`)
10. `history.ts` → `history.at` (`91cc3508da3890746d6d2b50ab00bf096eb9d542`)

其余 30 个源码文件列入 `upstream/dsh.lock` `[leaves."217"].scc_deferred_sources`，留待后续批次闭合。

## 上游单测与双端对比

6 个上游 unit host spec：
- `archived-session-gate.host.spec.ts` (`f85750bafe1cc9af52086168fd0f5645070d5cb2`)
- `assistant-stream.host.spec.ts` (`bc69bb88f81d21194993acae3e8cc7ff844d5104`)
- `continuation.host.spec.ts` (`e7d339761d1d72fc08dc3d66d276ccbf8f83b24c`)
- `control-queue.host.spec.ts` (`fee05cb5854e7fd3db4c88c7f9e318b8f18c0b1d`)
- `file-references.host.spec.ts` (`89e6e9f667e056bbd1bce01da0e27438d6e99a01`)
- `media-references.host.spec.ts` (`d25885ed7fa6fcf9e7c906d2fc31e275a1b75151`)

双端 probe：`tools/dsh/probes/dsh-api-session-controller-core.ts` 与 `packages/api/session-controller/tests/dsh_api_session_controller_core.spec.at`，4 case / 8 trace 覆盖全部 8 个运行时模块。

## 验收标准

- `check-source 217` PASS；零 `.rs` / 零 CRLF / 零禁用 token / 零符号链接。
- `compare 217` PASS（TS 与 Auto trace 逐字节一致，TS 类型探针通过）。
- `python -B -m unittest tests.test_dsh_217_api_session_controller_core -v` 4/4 OK（8/8 变异均因 `TS vs Auto divergence` 被击杀）。
- 独立复审 `VERDICT: PASS`（`blocking_findings: 0`）。
- 遵循 `AGENTS.md`：归档文档、`wt-guard.ps1` clean → `git rebase main` → `git range-diff` → rebase 后 `check-source` → `--ff-only` 合回 `main` → 清理 worktree 与分支 → `main` 回放 `test_01`/`test_02`/`test_04`。
