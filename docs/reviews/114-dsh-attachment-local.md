# PLAN-114 独立复审 · `@deepseek-ai/dsh-attachment-local` 存储/文件流/请求图像/服务桶（第 2/2 片，9/9 闭合）

## R1 复审（PASS）

- **被审提交**: `d4c36a32be0b78234c2cc3fb051f8777bc416f17`（parent `35dca2bafb4f1500f97471e84d4ccc50eb4081d1`）
- **复审子代理**: `3084e38f-5653-48fb-b3bd-df8b7d3111d3`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 5`）
- **核查要点**:
  1. 全部 28 项映射符号（`request_image.at` 3 / `store.at` 9 / `file_store.at` 5 / `index.at` 11）与固定上游 `9c2670d3bce5275e0d1610272958121af87787bb` 导出、错误码与消息一致；`sharp.at:238-253` 正确实现单轴 `width` / `height` `withoutEnlargement` 缩放与宽高比舍入。
  2. `las_check_abort` (`index.at:171-183`) 与 `las_abort_reason` (`index.at:156-169`) 语义精确区分预中止原始 `signal.reason` 与在途取消非 `Error` 包装（含自有 `cause` 描述符）；`sha256_bytes_hex` 全部 64 个 `K` 常量与 8 个 `H` 常量核验无误，9 组向量（含空串、块边界 55/56/63/64/128、NIST 多块）与 `hashlib.sha256` 逐位一致；`file_leaf_name` 完整覆盖双斜杠剥离、控制字符过滤、Windows 非法字符替换、保留设备名加 `_`、255 UTF-8 字节截断及 `.`/`..`/空名回退；`commit_prepared_image_file` 与 `publish_immutable_object` 均执行纵深防御摘要校验；`LocalAttachmentStore.Config` 10 项字段约束与默认值精确对齐上游。
  3. `request-image.toml` / `store.toml` / `file-store.toml` `[gaps]` 如实披露纯 Auto 内存 VFS 与 Sharp 宿主接缝；全部 15 个改动文件均为 LF-only、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、跨包仅经 `.index` 桶导入、零已跟踪 `.pyc`。
  4. `upstream/dsh.lock` `[leaves."114"]` `scc_deferred_sources = []`、`scc_shared_targets = []`，全部 blob 哈希与上游 `git rev-parse` 完全一致；`tests/test_dsh_114_attachment_local.py` 全部 7 个锚点（2 负例 + 5 非等价变异）唯一且有效。
- **非阻塞问题**:
  1. `packages/attachment/attachment-local/src/index.at:253-255`: `las_shared_wait` 内构造的 `opts` (`{ once: true }`) 未作为第 3 参数传给 `addEventListener`（已有 `released` 守卫与 `removeEventListener` 清理）。
  2. `packages/attachment/attachment-local/src/index.at:171-183`: `las_check_abort` 直接读取 `signal.aborted`/`signal.reason` 而未调用 `signal.throwIfAborted()`。
  3. `packages/attachment/attachment-local/src/file_store.at:97` & `packages/attachment/attachment-local/src/store.at:953`: 空白裁剪覆盖 ASCII + U+00A0 / ASCII，未覆盖其余 Unicode 空白（如 U+FEFF / U+3000）。
  4. `packages/attachment/attachment-local/src/index.at:412`: `imageCompressionConcurrency` 仅接受 `TAG_INT`，未把整数值 float（如 `2.0`）视为安全整数。
  5. `packages/attachment/attachment-local/tests/attachment_local.spec.at:420`: Auto 侧 `disk_match` 为硬编码 `true`（未回读 `attachment_local_vfs_get_file` 验证）。
