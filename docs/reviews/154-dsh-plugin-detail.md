# PLAN-154 独立复审 · `@deepseek-ai/dsh-plugin-detail`（5/5）

- **复审日期**：2026-12-28
- **被审提交**：`plan-154-dev` @ `2ef6f5876408dfa8b6ca3cbd713734699947268f`（基线 `294af1a`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 审计摘要

1. **Diff 与范围**：18 文件（`+3338`，零删除，无 `__pycache__`/`.pyc`），严格限定于 `PLAN-154`。
2. **源码等价（5/5）**：`types.at`、`response.at`（200/404/413/502/403/503/400 状态映射、`nosniff`、sandbox CSP、大小写无关 `headers.get`）、`files.at`（`DetailFailure`、`README_NAMES`/`readmeName`/`readmeByName`、VFS `localFiles` realpath 越界与 symlink 拦截、`fetchBody` 同源 3 跳重定向与流式 `maxBytes`/取消原因保持、`npmFileSourceOrder`/`encodePath`/`npmFiles` 404 信任与多 CDN 回退）、`document.at`（`languageChain`、`detailPath`、`markdownOf` BOM 与 YAML front matter 剥离、`readPackageDocument` 双格式区域码回退与缺失报错、`detailImage` 严格 UTF-8 解码与越界/后缀过滤）及 `index.at` 全部 26 项符号逐行对齐。
3. **纯度与规范**：零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel；5 项变异锚点唯一、`ISO_ROOT_DIRS` + `max_workers=1`。

## 非阻塞意见（3）

1. `packages/util/plugin-detail/src/files.at`：`local_readme` 使用 `pd_norm_posix(root)` 而非 `pd_vfs_realpath(root)`，当 `root` 本身是 VFS symlink 时目录列举不会先解引用 `root`。
2. `packages/util/plugin-detail/src/response.at`：`rp_ascii_lower` 直接将 UTF-16 码元推入字节表（对 ASCII HTTP header 名无影响，与 `pd_ascii_lower` 略有差异）。
3. `packages/util/plugin-detail/src/files.at`：`pd_readme_step` 调用 `read_fn` 时未包 `try/catch` 将同步抛出转为 rejected Promise（正常异步 `ReadFile` 契约不受影响）。
