# 独立复审报告 — PLAN-182 (`@deepseek-ai/dsh-fs-sandbox`，2/2 完整包闭合)

- **计划**: `PLAN-182`（`containment.ts` + `index.ts`，**2/2 完整包闭合**）+ 前置修复 `b0533e8`（`fsio.at` `mem_resolve_link`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **复审对象**: `D:/autostack/.wt/musk-182/auto-musk`（`b0533e8`、`ff45c15`）
- **独立复审代理**: `f7673747-88a4-41a9-b05d-7ae0ce1261b2`（只读，未执行构建或编辑）
- **最终结论**: **`VERDICT: PASS`（0 blocking）**

## 核验要点

- **`b0533e8` (`packages/fs/fs-local/src/fsio.at` `mem_resolve_link`)**: 改为 POSIX 左到右分段解析，正确处理根路径、`.`/`..`、`ENOENT`/`ENOTDIR`/`ELOOP`、符号链接后跟 `..` 与 `follow_last`。回归验证 `compare 180`（`74/74`）与 `compare 181`（`117/117`）均 PASS。
- **`containment.at`**: 与 `containment.ts`（`d3706c3b`）逐项对齐：`isPathUnder`、`isLexicallyUnder`、`statIfPresent`（`ENOENT`/`ENOTDIR` → `undefined`，其余经 `fs_error_from_errno` 分类）、`sameIdentity`（`dev`/`ino`）、祖先回退与默认 `caseSensitive`。
- **`index.at`**: 与 `index.ts`（`164f3534`）逐项对齐：`SandboxedFileSystem -> LocalFileSystem -> FileSystem -> Service` 原型链、`static inject = ["sandboxPolicy"]`、`static Config`、`sandboxMode` 只读自有属性，5 项写变异（`writeText`/`editText`/`patchText`/`deleteFile`/`moveFile`）均经 `sbf_checked_target` 围栏校验（`moveFile` 依次校验源与目标）。
- **映射与缝隙披露**: `containment.toml` 与 `index.toml` 的 blob hash 与 `[gaps]`（`host_fs_seam`、`unicode_case_fold`、`dual_memory_fs_seam`、`own_method_delegation`、`readonly_sandbox_mode_prop`）均如实核验。
- **隔离与排除**: `upstream/dsh.lock` 与 `tools/dsh/verify.py` 顺序均为 `['180', '181', '182', '201', '202']`；5 项 Windows 非特权 symlink `EPERM` 排除项与归档计划逐字一致且受 `sys.platform == "win32"` 门控。未触碰任何 Desktop 线包。
- **验证证据**: `check-source 182 PASS`（`symbols=3`）、`compare 182 PASS`（`vitest=27/27`, `pending=5`, `total=32`, `traces=6`, `bin_sha256=33e0d277694090f8`）、`compare 180 PASS`（`vitest=74/74`）、`compare 181 PASS`（`vitest=117/117`）、`tests.test_dsh_182_fs_sandbox` `4/4 OK`（`1777.111s`，5/5 变异击杀）。

## 非阻塞备注

- `fsio.at` `mem_resolve_link`: 相对 symlink 目标使用 `fsio_resolve` 会词法折叠内部 `..`（可选改用 `fsio_join`）；普通文件末尾带 `/` 未报 `ENOTDIR`；`is_win_drive` 可顺带检查索引 2 分隔符。
- `index.at`: `sandboxPolicy.resolve()` 未包裹 `try/catch`（自定义实现同步抛错时不转为拒绝 Promise）；第 142 行使用了字面量 `2` 而非 `TAG_BOOL` 常量。
- `dsh_fs_sandbox.spec.at`: `case_3` 可后续补充 `outside -> inside` 的 `moveFile` 及 `workspace-write`/`danger-full-access` 下 `patchText`/`deleteFile` 覆盖。
