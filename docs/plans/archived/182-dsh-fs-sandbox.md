# PLAN-182: `@deepseek-ai/dsh-fs-sandbox`（**2/2 完整包闭合**）

- **状态**: 已完成（已通过独立复审 `VERDICT: PASS`，0 blocking；合入 `main` 后归档）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `2/2` **完整包闭合**
  - `packages/fs/fs-sandbox/src/containment.ts`（blob `d3706c3b9d56ad277f79ae0b2c869ae32d8b6aad`）→ `packages/fs/fs-sandbox/src/containment.at`
  - `packages/fs/fs-sandbox/src/index.ts`（blob `164f3534c61fa28c11c9fc52aa7e46ab5d545dd5`）→ `packages/fs/fs-sandbox/src/index.at`
- **前置叶节点**: `027`（`cordis`）、`065`（`dsh-sandbox`）、`066`（`dsh-fs`）、`067`（`dsh-sandbox-policy`）、`180`/`181`（`dsh-fs-local`）
- **上游测试**: `packages/fs/fs-sandbox/tests/fs-sandbox.spec.ts`（`389911b0`）+ `containment.spec.ts`（`c77fbcf4`）

## 目标与契约

1. `is_path_under(path, root, case_sensitive)`: 词法快路径（等值/边界/大小写敏感）与基于 `(dev, ino)` 的祖先身份回退（`ENOENT`/`ENOTDIR` 视为缺失，其余错误经 `fs_error_from_errno` 分类）。
2. `SandboxedFileSystem extends LocalFileSystem`: 注册为 `ctx.fs`（`static inject = ["sandboxPolicy"]`、`static Config`），暴露 `sandboxMode` 能力事实，全部读操作直通，5 项写变异（`writeText`/`editText`/`patchText`/`deleteFile`/`moveFile`）均经 `checked_target` 围栏校验并返回 `FS_SANDBOX_DENIED` 或传播 `SANDBOX_INVALID_ROOT`。

## 验收结果

- `check-source 182`: PASS（`symbols=3`, `manifests=397`, `vendor=9`）
- `compare 182`: PASS（`vitest=27/27`、`pending=5`、`total=32`、`auto_cases=3`、`traces=6`、`bin_sha256=33e0d277694090f8`；Windows 下通过 `vitest_exclude_names` 排除 5 项非特权 symlink `EPERM` 用例）
- 回归 `compare 180` / `compare 181`: 均 PASS（因前置提交 `b0533e8` 修复 `fsio.at` `mem_resolve_link` 分段解析 `..`）
- `tests.test_dsh_182_fs_sandbox`: `4/4 OK`（`1777.111s`，5/5 变异被 `TS vs Auto divergence` 击杀）
- 独立只读复审: `VERDICT: PASS`（0 blocking，[复审报告](../../reviews/182-dsh-fs-sandbox.md)）
- 交付报告: [182-dsh-fs-sandbox.md](../../reports/182-dsh-fs-sandbox.md)

### Windows 非特权 symlink 排除项（`tools/dsh/verify.py`）
1. `recognizes an alias-equivalent root by filesystem identity for a missing target`
2. `classifies an ancestor inspection fault as a filesystem error`
3. `rejects an extra directory replaced by a symlink to an ungranted sibling`
4. `a symlinked directory inside the workspace pointing OUT is denied (canonicalized before containment)`
5. `a NEW file created under a symlinked-out directory is denied (deepest-ancestor realpath)`
