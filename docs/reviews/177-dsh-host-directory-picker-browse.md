# PLAN-177 独立复审报告：`@deepseek-ai/dsh-host-directory-picker-browse`

- **Reviewed Commit**: `9006674`（首轮 **`PASS`**，0 阻塞）
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`a5b6ab0e-5ba0-4d65-a851-c6e67b1c6e7f`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 检查项与结论
1. **源码等价性**：`fully_qualified`（POSIX 与 Windows 盘符/完整 UNC，拒绝无盘符与不完整 UNC）、`bounded_insert`（O(1) 尾部拒绝、二分插入、精确驱逐返回值）、`race_abort`（`promise_with_resolvers`、已中止/晚到中止监听清理与吞弃）、`bd_ancestry_crumbs`、`bd_make_entry_row`（符号链接 `stat` 探测与坏链过滤、`hidden` 标记）、`BrowseDirectoryPicker`（继承 `DirectoryPicker.prototype`、`Config` 默认 `1000`、稳定 `browse` capability）、`bd_list_impl`/`bd_create_dir_impl`（全路径 `try/catch -> promise_reject`、绝对路径与单段校验、`EEXIST -> directory-exists`、`maxEntries + 1` 窗口与 `truncated`、`dir.close()` 清理）及可注入 host-FS 适配层均与上游对齐。
2. **元数据、纯净度与验证证据**：
   - `source_blob=01fe5b9cd23e9c3318ed94db4f0f4a1488e46ba5`、`test_blob=a96984563632634ebbb3139869d2f5fe8c492829`、`package_manifest_blob=35e27eb47bc5609392b33b3d4436d9e3214a768a`。
   - `[leaves."177"]`（`scc_deferred_sources = []`）与 `PLAN_SPECS["177"]` 严格位于 `"201"` 之前。
   - 0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token。
   - `check-source 177`: `PASS`（`symbols=6`）；`compare 177`: `PASS`（`vitest=13/13`, `auto_cases=3`, `traces=6`, `bin_sha256=42f44f6984f9b608`）；`test_02` OK、`test_04` OK、`test_01`+`test_03` `2/2 OK`（`783.716s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）。

## 非阻塞备注（6 项）
1. `bd_locale_cmp` 采用 ASCII 忽略大小写比较而非完整 ICU `localeCompare`。
2. `bd_platform` 未注入适配层时默认 `"win32"`。
3. `bd_dirname` 默认回退未保留 Windows UNC 根（注入 Node `dirname` 时不受影响）。
4. `bd_as_error` 以 `name`+`message` 字符串鸭子类型识别 `Error`。
5. `bd_make_entry_row` 假定 `ops.stat` 返回 rejected Promise（对齐 `node:fs/promises.stat`）。
6. `bd_list_build_rows` 存在未使用的 `_m`、`_e` 局部变量。
