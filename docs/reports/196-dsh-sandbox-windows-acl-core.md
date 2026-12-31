# PLAN-196 交付报告 — `@deepseek-ai/dsh-sandbox-windows-acl`（第 1/2 片，6/11 文件）

- **实现提交**: `0908875`, `97c588e`
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/sandbox/sandbox-windows-acl/src/{win32_abi,workspace_sid,path_boundary,ffi,token,acl}.at`（余下 5 文件交接 `PLAN-197`）
- **复审结论**: Round-2 `VERDICT: PASS`（[196-dsh-sandbox-windows-acl-core.md](../reviews/196-dsh-sandbox-windows-acl-core.md)）

## 关键实现
- `win32_abi.at`：镜像全部 60 项 Win32 ACL/token 常量（`SE_GROUP_LOGON_ID` 与 `GENERIC_READ` 以 `f64` 存储避免 `i32` 溢出）。
- `workspace_sid.at`：复用 `dsh_attachment_local.store.sha256_bytes_hex`，采用纯 32 位整数 `2^30 ≡ 1 (mod 2^30 - 1)` 归约实现 `workspaceWriteSid` / `tempWriteSid`（含 `"temp\0"` 域分离前缀与 `"-1"` 后缀）。
- `path_boundary.at`：实现 `isTempRootInsideWorkspace` / `assertTempRootOutsideWorkspace` / `assertPrivateTempDisjoint`（`realpathSync.native` 可注入 host seam）。
- `ffi.at`：复用 `dsh-win32-process` 共享纯 Auto Koffi host seam 与 `dsh-lazy-require`，实现 `isInvalidHandle` / `decodePtrAt` / `sameSidAt` / `getTempPath` 及完整 23 项 Win32 绑定签名（Round-2 修复 6 项截断签名）。
- `token.at` / `acl.at`：完整镜像 `openCurrentProcessToken` / `findLogonSid` / `makeWellKnownSid` / `setTokenDefaultDaclGrant` / `restrictTokenIntegrity` / `createRestrictedToken` 以及 `buildExplicitAccess` / `lockFilePath` / `withPathLock` / `buildLowLabelAcl` / `grantWrite` / `revokeWrite`（均在 `with_path_lock` 排他锁内执行）。

## 验证收据
- `check-source 196`: `PASS` (`manifests=397 vendor=9 symbols=34`)
- `compare 196`: `PASS` (`vitest=91/91 auto_cases=3 traces=6 bin_sha256=65acbd356082d2ca`)
- `python -B -m unittest tests.test_dsh_196_sandbox_windows_acl_core -v`: `4/4 OK`（`2505.310s`，含 5/5 变异击杀）
  - `drop_temp_sid_domain_sep`: killed
  - `skip_boundary_self_eq`: killed
  - `skip_same_sid_max_subauth`: killed
  - `skip_ww_empty_write_sids_throw`: killed
  - `skip_revoke_null_dacl_false`: killed
