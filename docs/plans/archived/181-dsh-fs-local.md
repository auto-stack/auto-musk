# PLAN-181: `@deepseek-ai/dsh-fs-local`（第 2/2 片：`index.ts`，**3/3 完整包闭合**）

- **状态**: 已完成（已通过独立复审 `VERDICT: PASS`，0 blocking；合入 `main` 后归档）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `3/3` **完整包闭合**
  - `packages/fs/fs-local/src/index.ts`（blob `e9ee2b8395a85c802205867558c5bcd6e45f81d8`）→ `packages/fs/fs-local/src/index.at`
- **前置叶节点**: `022`（`schemastery`）、`027`（`cordis`）、`062`（`dsh-fs-patch`）、`066`（`dsh-fs`）、`180`（`fs-local` core）
- **上游测试**: `packages/fs/fs-local/tests/filesystem.spec.ts`（`ca380257`）+ `patch-mutations.spec.ts`（`dd7f6ef5`）+ `watch.spec.ts`（`9aca3120`）

## 目标与契约

1. `LocalFileSystem` 继承 `FileSystem.prototype`（`js_file_system_ctor()`），注册为 `ctx.fs`。
2. `Config` 与 `diffBasisMaxBytes` 校验（默认 `10_485_760`，上限 `536_870_888`）。
3. 字典序 `withLock`/`withLocks`（复用 `fsio_str_gt`）、`resolve`/`processPath`/`processPathFromHostPath`/`fileUrl`/`contains`/`stat`/`lstat`（含空白裁剪）/`readText`/`streamText`/`readBytes`/`readByteRange`/`listDir`/`writeText`/`editText`/`patchText`/`deleteFile`/`moveFile`/`watch`（`set_fs_watcher_factory` 接缝）。

## 验收结果

- `check-source 181`: PASS（`symbols=2`, `manifests=397`, `vendor=9`）
- `compare 181`: PASS（`vitest=117/117`、`pending=7`、`total=124`、`traces=6`；Windows 下通过 `vitest_exclude_names` 排除 5 项非特权 symlink `EPERM` 用例）
- `tests.test_dsh_181_fs_local`: `4/4 OK`（`1468.021s`，5/5 变异被 `TS vs Auto divergence` 击杀）
- 独立只读复审: `VERDICT: PASS`（0 blocking，[复审报告](../../reviews/181-dsh-fs-local.md)）
- 交付报告: [181-dsh-fs-local.md](../../reports/181-dsh-fs-local.md)

### Windows 非特权 symlink 排除项（`tools/dsh/verify.py`）
1. `reports path metadata without following the final symlink component`
2. `lists files and directories in stable name order with resolved child targets`
3. `createIfAbsent rejects and preserves a dangling symbolic link`
4. `two paths to the same file via a symlink share one version and write the real target`
5. `a stale change is detected across both paths`
