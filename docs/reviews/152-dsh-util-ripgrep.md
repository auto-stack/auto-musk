# PLAN-152 独立复审 · `@deepseek-ai/dsh-util-ripgrep`（1/1）

- **复审日期**：2026-12-28
- **被审提交**：`plan-152-dev` @ `3e0d0df16134cfd6d95d3f21ed5e4460635081fa`（基线 `0e14e0c`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`）

## 审计摘要

1. **Diff 与范围**：10 文件（`+1636`，零删除，无 `__pycache__`/`.pyc`），严格限定于 `PLAN-152`。
2. **源码等价（1/1）**：`resolve_rg_path`（懒加载 Promise 记忆化、POSIX/Win32 `pkg` sidecar 探针、`@vscode/ripgrep` 回退、Electron `.asar` → `.asar.unpacked` 改写）、`spawn_ripgrep`（属性浅拷贝不改写原 `argv`、前置 `[executable, "--no-config"]`、同步异常转拒绝）、`RipgrepLinesResult` 与 `read_ripgrep_lines`（无 `stdout` 拒绝并清理、`setEncoding("utf8")`、异步迭代分帧、`\n`/`\0` 分隔符与尾部未终结记录刷新、早停排空剩余 chunk 且抑制后续回调、`finally` 销毁 `stdout` + `allSettled` + `waitForExit()` 静默等待）逐行对齐。
3. **纯度与规范**：零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel；5 项变异锚点唯一、`ISO_ROOT_DIRS` + `max_workers=1`。

## 非阻塞意见（2）

1. `packages/util/ripgrep/tests/dsh_util_ripgrep.spec.at`：`verify_host_resolution_branches` 中 `calls2`/`calls4` 记录了 `existsSync` 路径但未额外断言 `calls2.arr_get(0)`/`calls4.arr_get(0)`。
2. `packages/util/ripgrep/src/index.at`：`rg_win32_sidecar` 对混用 `/` 的 Windows 路径保留目录段内原斜杠而非全归一化为 `\`（真实 Win32 `process.execPath` 仅含 `\`）。
