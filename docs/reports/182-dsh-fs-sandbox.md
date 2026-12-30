# 交付报告 — PLAN-182 (`@deepseek-ai/dsh-fs-sandbox`，2/2 完整包闭合)

- **状态**: 已完成（已通过独立只读复审 `VERDICT: PASS`，0 blocking）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `2/2` **完整包闭合**（纯 Auto，零 `.rs`）
  - `packages/fs/fs-sandbox/src/containment.ts`（`d3706c3b9d56ad277f79ae0b2c869ae32d8b6aad`）→ `packages/fs/fs-sandbox/src/containment.at`
  - `packages/fs/fs-sandbox/src/index.ts`（`164f3534c61fa28c11c9fc52aa7e46ab5d545dd5`）→ `packages/fs/fs-sandbox/src/index.at`
- **前置叶节点**: `027`（`cordis`）、`065`（`dsh-sandbox`）、`066`（`dsh-fs`）、`067`（`dsh-sandbox-policy`）、`180`/`181`（`dsh-fs-local`）
- **分支提交**: `b0533e8`（修复 `fsio.at` `mem_resolve_link` 分段解析 `..`）、`ff45c15`（`PLAN-182` 整包实现）

## 交付内容

1. **前置修复 (`b0533e8`)**: 修复 `packages/fs/fs-local/src/fsio.at` `create_memory_fs_host` 中的 `mem_resolve_link`，由直接字面量查表改为 POSIX 左到右分段解析（正确处理 `.`/`..`、相对/绝对符号链接及 `ENOENT`/`ENOTDIR`/`ELOOP`），使 `resolve("/base/ws/../sibling-escape.txt")` 与真实 POSIX `realpath` 对齐。
2. **`containment.at`**: 实现 `is_path_under(path, root, case_sensitive)`，覆盖词法快路径（等值、分隔符边界、大小写折叠）及基于 `(dev, ino)` 的祖先身份回退（`ENOENT`/`ENOTDIR` 视为缺失，其余错误经 `fs_error_from_errno` 分类）。
3. **`index.at`**: 实现 `SandboxedFileSystem extends LocalFileSystem`（完整原型链 `SandboxedFileSystem -> LocalFileSystem -> FileSystem -> Service`）、`static inject = ["sandboxPolicy"]`、`static Config`、`sandboxMode` 能力事实，全部读操作直通，5 项写变异经 `sbf_checked_target` 围栏校验并返回 `FS_SANDBOX_DENIED` 或传播 `SANDBOX_INVALID_ROOT`。

## 验证结果

- `check-source 182`: `PASS`（`symbols=3`, `manifests=397`, `vendor=9`）
- `compare 182`: `PASS`（`vitest=27/27`、`pending=5`、`total=32`、`auto_cases=3`、`traces=6`、`bin_sha256=33e0d277694090f8`）
- 回归 `compare 180`: `PASS`（`vitest=74/74`、`auto_cases=3`、`traces=6`、`bin_sha256=a41337725d6270f9`）
- 回归 `compare 181`: `PASS`（`vitest=117/117`、`auto_cases=3`、`traces=6`、`bin_sha256=30ff3f1a2b08bb3d`）
- `tests.test_dsh_182_fs_sandbox`: `4/4 OK`（`1777.111s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 独立复审: `VERDICT: PASS`（0 blocking，[复审报告](../reviews/182-dsh-fs-sandbox.md)）
- Windows 下排除的 5 项非特权 symlink `EPERM` 用例已逐条记录于归档计划 [182-dsh-fs-sandbox.md](../plans/archived/182-dsh-fs-sandbox.md)。
