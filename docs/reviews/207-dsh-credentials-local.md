# PLAN-207 独立复审报告 · `@deepseek-ai/dsh-credentials-local`（**整包闭合 1/1，闭合 `packages/credentials/` 4/4**）

- **最终裁决**：`VERDICT: PASS`（Round 2）
- **阻塞项**：`0`
- **非阻塞项**：`3`（Round 1 为 `4`；其中 `migrate_locked` 的 `TAG_UNDEF` 守卫与计划文档 Vitest 计数已随 `0885473` 修复）
- **复审对象**：
  - Round 1（`VERDICT: FAIL`，`5` 阻塞 / `4` 非阻塞）：`plan-207-dev @ 7188f4d`
  - Round 2（`VERDICT: PASS`，`0` 阻塞 / `3` 非阻塞）：`plan-207-dev @ 0885473`（`7188f4d..0885473`）
- **复审代理**：`1b3feb28-6d22-4bc7-8868-0aefee28ebdd`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## Round 1 → 修复 → Round 2 核验结论

- **阻塞项 #1 已解决（非 BMP / 代理对字符）**：`cl_cp_to_str` 对孤立代理项（`0xD800..0xDFFF`）返回 `"\uFFFD"`；`cl_normalize_lf`、`cl_split_lines`、`cl_trim`、`cl_ascii_lower`、`cl_escape_dq` 改为遍历 `cl_utf16_to_cps(str_to_utf16(...))`；`cl_slice_u`、`cl_parse_single_quoted`、`cl_parse_double_quoted`（含 `\uD800..\uDBFF\uDC00..\uDFFF` 转义对）在调用 `cl_cp_to_str` 前合并代理对。已在 `case_1`（解析）与 `case_2`（`"sk-😀×17"` `set`/`describe`）验证通过。
- **阻塞项 #2 已解决（`unset` 非首条多行条目后接空行触发 `AutoTrap::TextIndex`）**：`cl_patch_section_entry` 中 `rm_end` 注释回退循环补齐 `t_rm.len() > 0 && t_rm.sub(0, 1) == "#"` 守卫。已在 `case_2` 验证通过。
- **阻塞项 #3 已解决（非空行内 flow map 写入损坏 / 删除失步）**：`cl_patch_section_entry` 对 `sec_after` 以 `"{"` 开头的情形通过 `cl_parse_flow_val` 解析，执行 `delete_own`/`set_str` 后以 `section: {}` 或 `cl_format_key_value_lines` 块格式重写。已在 `case_2`（`refs: { FOO: bar }` → `set(BAR)` → `unset(FOO)` → 落盘重解析）验证通过。
- **阻塞项 #4 已解决（`Object.prototype` 键冲突）**：`write_ref_commit`、`resolve` 与 `describe` 均改用 `cl_has_own`（注：`vendor/cosmokit` 与 `vendor/cordis` 的 `Object.prototype` 未定义 `toString`，保留 `cl_has_own` 作为对上游的防御性等价实现）。已在 `case_2`（`toString` 的 `unset`/`resolve`/`describe`）验证通过。
- **阻塞项 #5 已解决（YAML 指令与文档标记）**：新增 `cl_is_doc_start`/`cl_is_doc_end`；`cl_parse_yaml_doc` 跳过前导 `%` 指令与单条 `---`，将 EOF 或 `...` 视作 `null` 文档；块序列/块映射在顶层 `...` 处正常终止；`render_flat_layout_migration` 原文拒绝指令/`---`/`...` 的行为保持不变。已在 `case_1`（`%YAML 1.2\n---\nversion: 1\nrefs:\n  M_KEY: "m-val"\n...\n`）验证通过。
- **随附修复的非阻塞项**：
  - `migrate_locked` 在 `text_v.tag() != TAG_STR` 时返回带 `code: "ENOENT"` 的 rejected promise，避免在锁内文件消失时误解包。
  - `docs/plans/207-dsh-credentials-local.md` 同步修正为 `8` 项变异与 `118/119` Vitest（`1` 项 win32 `skipIf`）。
  - 探针与 Auto 规范补充 5 类回归断言；`tests/test_dsh_207_credentials_local.py` 更新 `env_beats_file_precedence` 锚点并新增 `skip_absent_unset_guard` 与 `skip_inline_flow_map_set`（共 8/8 唯一变异）。
- **验证回执**：
  - `check-source 207`：`PASS plan=207 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9`
  - `compare 207`：`PASS plan=207 vitest=118/118 auto_cases=4 traces=8 bin_sha256=540a19eba0064c3c`（Round 2 复审独立复验；修复提交自验 `bin_sha256=6f0cd4f24d36420e`）
  - `tests.test_dsh_207_credentials_local`：`test_01`/`test_02`/`test_04` 通过；`test_03_mutations_killed`（8/8 变异全部被 `"TS vs Auto divergence"` 击杀）`Ran 1 test in 857.177s — OK`

## 残留非阻塞发现（3）

1. **Disposal 测试快捷方式**：`packages/credentials/credentials-local/tests/dsh_credentials_local.spec.at` 仍通过直接置 `_closed = true` 触发销毁断言，而非显式调用 `ctx.effect` 注册的 `dispose_drain` 回调。
2. **受限作用域纯 Auto YAML 边界**（已记入 `[gaps].yaml_library`）：
   - `parse_credentials_document` 拒绝 `version: 1.0`（`TAG_FLOAT`），上游 JS 将 `1.0 === 1` 视为等价。
   - 块映射内的多行引号标量与多行 flow 值（以及多行行内 flow map 修补）未实现；单行 flow 值未拒绝 `}`/`]` 后尾随垃圾字符。
   - `cl_parse_block_scalar` 忽略显式缩进数字（如 `|2-`）与尾随非法指示符。
   - `cl_parse_double_quoted` 省略 `\UXXXXXXXX`、`\a`、`\e`、`\v`、`\ ` 与行续接。
   - `render_flat_layout_migration` 要求 `isBlockMap`（拒绝 `{ FOO: bar }` 等 flow map）。
   - `cl_patch_section_entry` 删除唯一条目时会丢弃 `refs: # comment` 行内注释。
3. **其余探针覆盖机会**：POSIX `0o077` 权限拒绝（`set_credentials_local_win32(false)`）、watcher 钩子热重载与排空以及 `ctx.effect` 销毁器调用尚未在 Auto 探针/规范中覆盖。
