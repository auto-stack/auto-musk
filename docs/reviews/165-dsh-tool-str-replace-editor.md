# PLAN-165 独立复审报告 · `@deepseek-ai/dsh-tool-str-replace-editor`

- **裁决**：`VERDICT: PASS`（两轮复审闭环）
- **阻塞项**：`0`
- **非阻塞项**：`3`
- **复审对象**：`plan-165-dev`（初审 `8d0b7d8` `BLOCK` → 终审 `0d107ae` `PASS`，`D:/autostack/.wt/musk-165/auto-musk`）
- **复审代理**：`761370e9-b9da-4b7b-ae14-722e4db6f5fe`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 复审发现与修复闭环

1. **初审阻塞 1（已修复于 `0d107ae`）**：`tsre_maybe_truncate` 原比较 Unicode 标量计数而非 UTF-16 码元长度。已新增 `tsre_utf16_len(s)`（基于 `byte_pos < s.len()` + `tsre_cp_utf8_len` 计数，非 BMP 计 2，零 `str_to_utf16`）对齐上游 `content.length <= maxOutputChars`。
2. **初审阻塞 2（已修复于 `0d107ae`）**：`insert` 非整数 `insert_line`（如 `1.5`）报错原调用 `il_v.as_str()` 返回空串。已导入 `cosmokit.index.js_number_to_string`，新增 `TAG_NAN = 10` 与 `tsre_format_val(v)`，并在双端 `case_2` 增加 `badFloatOk`（`insert_line: 1.5`）回归断言。

## 非阻塞发现

1. `tsre_codepoint_compare` 按标量码点比较（仅在 `U+E000..U+FFFF` 与非 BMP `U+10000+` 排序时与 JS UTF-16 码元顺序存在差异）。
2. `tsre_format_val` 未显式处理 `JS_POS_INF` (14) / `JS_NEG_INF` (15)。
3. 模拟 `fs_stat.size` 使用 UTF-8 字节长度（工具逻辑与轨迹均不读取），且非 BMP 截断、`fs/edit-intent` 覆盖与 `FS_NOT_OBSERVED -> FS_ALREADY_EXISTS` 映射由上游 Vitest `16/16` 覆盖。

## 核验结论

- 范围与纯净度：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` / `str_to_utf16`；全部导入为 `*.index.*` 桶路径。
- 锁文件与映射：`[leaves."165"]` 与 `PLAN_SPECS["165"]` 均严格置于 `201` 之前；`index.toml` v1 覆盖 5 个符号；5 项变异锚点全部唯一且被 `"TS vs Auto divergence"` 击杀。
