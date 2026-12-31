# PLAN-218 · `@deepseek-ai/dsh-api-session-controller` Host 子控制器批次（第 2 批，6/40，累计 16/40）

- **状态**: `executing`
- **工作树**: `D:/autostack/.wt/musk-218/auto-musk`（分支 `plan-218-dev`）
- **上游锚点**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **包**: `@deepseek-ai/dsh-api-session-controller`（manifest blob `66a868209fb7e4ea973fc9852d7bfe4df80837c0`）

## 目标与范围

移植 `packages/api/session-controller/src/` 第 2 批 6 个 Host 子控制器模块为纯 Auto（无 `.rs` / 无 FFI）：

1. `history/listener.ts` → `history/listener.at` (`cb41847dbfa462416e5e962ac0482e4f98c70051`)
2. `history/assistant-stream.ts` → `history/assistant_stream.at` (`b42a0aba29f12348ebb8cb1140658b376bdc1a41`)
3. `history/controller.ts` → `history/controller.at` (`1899aff823aad1c315bbf99d4e39407ac947cc74`)
4. `state/listener.ts` → `state/listener.at` (`15633a7cd8604263b7c238af8df07cb717a571a0`)
5. `state/controller.ts` → `state/controller.at` (`60b97776d979d3a528e72da02764512666555277`)
6. `web/controller.ts` → `web/controller.at` (`7e849e4cca5e503f9169bb3c0cef136fcba13b27`)

其余 24 个源码文件（5 个 Host 文件 + 19 个 `client/**/*.ts`）列入 `upstream/dsh.lock` `[leaves."218"].scc_deferred_sources`。

## 上游单测与双端对比

3 个上游 unit host spec：
- `listeners.host.spec.ts` (`d8f97b924435b723bbb122f512070e0a602cb85f`)
- `history-controller.host.spec.ts` (`1f71f48e5e8165b1f57c7321044d5cd65101b0fc`)
- `state-controller.host.spec.ts` (`5fc74006ff2deb75843534c0797ac03477ca441f`)

双端 probe：`tools/dsh/probes/dsh-api-session-controller-subcontrollers.ts` 与 `packages/api/session-controller/tests/dsh_api_session_controller_subcontrollers.spec.at`，4 case / 8 trace 覆盖全部 6 个子控制器模块。

## 验收标准

- `check-source 218` PASS；零 `.rs` / 零 CRLF / 零禁用 token / 零符号链接。
- `compare 218` PASS（TS 与 Auto trace 逐字节一致，TS 类型探针通过）。
- `python -B -m unittest tests.test_dsh_218_api_session_controller_subcontrollers -v` 4/4 OK（8/8 变异均因 `TS vs Auto divergence` 被击杀）。
- 独立复审 `VERDICT: PASS`（`blocking_findings: 0`）。
- 遵循 `AGENTS.md`：归档文档、`wt-guard.ps1` clean → `git rebase main` → `git range-diff` → rebase 后 `check-source` → `--ff-only` 合回 `main` → 清理 worktree 与分支 → `main` 回放 `test_01`/`test_02`/`test_04`。
