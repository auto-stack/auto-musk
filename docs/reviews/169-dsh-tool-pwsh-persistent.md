# PLAN-169 独立复审报告：`@deepseek-ai/dsh-tool-pwsh-persistent`

- **Reviewed Commits**: `3f2c57f` (round 1 `BLOCK`), `e52cbd5` (round 2 `PASS`) on `plan-169-dev`
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`24942e07-9e01-440c-b896-1d24bbaf9221`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 第 1 轮阻塞项与修复核验
1. **`TAG_FLOAT` 安全整数导致 `maxOutputChars` 截断为 0**：新增 `tpp_to_pos_int`，`apply` 中对 `<= 2147483647.0d` 的 `TAG_FLOAT` 归一化为 `TAG_INT`，并对 `timeoutMs`/`maxOutputChars` 补充 `is_nullable` 默认值检查。已核验通过。
2. **`init_remove_creating` 泄漏未移除的 `creating` Promise**：`rm_st` 改传 `shSt` 并通过 `sh_st.set_str("creating", next_c)` 写回。已核验通过。
3. **轮询阶段同步抛错跳过 `tpp_disarm(dl)`**：对 `tpp_find_session_status`、`readOutput()`、`tpp_read_page` 以及三处 `tpp_retained_scrollback`（timeout / complete / `stdin_read`）补充 `try/catch` 释放 deadline 后重抛，并修复 `complete` 分支 `latest.share()`。已核验通过。
4. **头部注释修正**：准确说明 `tpp_truncate_no_split` 独立实现纯 Auto UTF-16 标量截断。已核验通过。

## 核验记录
- `check-source 169`: `PASS`（`manifests=397 vendor=9 symbols=4`）
- `compare 169`: `PASS`（`vitest=48/48`, `auto_cases=3`, `traces=6`, `bin_sha256=d289a28550e4b20b`）
- `python -B -m unittest tests.test_dsh_169_tool_pwsh_persistent -v`: `4/4 OK`（`1251.747s`，含严格 ```` ```$a ```` 美元转义断言；5/5 变异全部被 `"TS vs Auto divergence"` 击杀）
- 代码纯净度：0 `.rs`、0 CRLF、0 禁用 token、barrel-only `*.index.*` 导入
