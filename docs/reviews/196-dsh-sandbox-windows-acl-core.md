# PLAN-196 独立复审 — `@deepseek-ai/dsh-sandbox-windows-acl`（第 1/2 片）

- **复审对象**: `0908875` → Round-2 `97c588e` (`plan-196-dev`)
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`D:/github/deepseek-harness`)
- **复审方式**: 独立只读 `research` 子代理核验

## Round-1 阻塞项与修复
- `packages/sandbox/sandbox-windows-acl/src/ffi.at:342-353`：`f_build_acl_bindings` 中 6 个 Win32 绑定函数（`createRestrictedToken`, `setNamedSecurityInfoW`, `getNamedSecurityInfoW`, `createFileW`, `lockFileEx`, `unlockFileEx`）的参数类型数组被截断。
- **修复提交**: `97c588e` — 新增 `f_arr6_v`..`f_arr9_v`，恢复全部 6 个函数的完整上游参数类型签名并确认 `pvoid_t`/`ppvoid_t` 所有权移交顺序正确。

## 核验结果
1. 12 个上游 blob SHA 完全一致；`[leaves."196"]` 与 `PLAN_SPECS["196"]` 严格位于 `"195"` 与 `"201"` 之间；`scc_deferred_sources` 准确列出其余 5 文件。
2. `win32_abi.at`、`workspace_sid.at`（纯 32 位 `2^30 ≡ 1 mod (2^30-1)` 取模）、`path_boundary.at`、`ffi.at`、`token.at`、`acl.at` 全部无未守卫 `.as_*()`、无 32 位溢出、错误路径清理完备。
3. 零 `.rs` 文件、零 CRLF、零禁用 token；全部 host seam 已在 `[gaps]` 中登记。
4. `tests/test_dsh_196_sandbox_windows_acl_core.py` 5/5 变异锚点唯一且被有效击杀（`4/4 OK`）。

## 非阻塞备注
- `ffi.at:473-482`: `decode_utf16le` 未处理 UTF-16 代理对。
- `acl.at:155-161`: `a_append_utf8_lower` 仅转小写 ASCII `A-Z`。
- `acl.at:217-230`: `a_alloc_buf` 固定 `dec: "0"`。
- `path_boundary.at:105-110`: `pb_split_segs` 对相对输入丢弃前导 `..`。
- `token.at:167`: `group_count` 超过 `0x7FFFFFFF` 时转 `int` 会回绕。
- `tests/dsh_sandbox_windows_acl_core.spec.at`: 存在少量未使用的辅助函数与占位分支。

## 结论
Round-2 `VERDICT: PASS`（0 阻塞项）
