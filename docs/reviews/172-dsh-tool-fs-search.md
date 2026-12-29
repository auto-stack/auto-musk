# PLAN-172 独立复审报告：`@deepseek-ai/dsh-tool-fs-search` Tools & Plugin Entry (Slice 2/2)

- **Reviewed Commit**: `2654f78` (`plan-172-dev`)
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`d10997f7-87a4-4cb9-af78-74bcc70818dc`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 检查项与结论
1. **上游锚点与 Blob 一致性**：`package.json` (`9c4c8a1b688cc169e3695393c26fc9416a5a3fef`)、`glob.ts` (`0552736c6810742c9442c860949be8b02486d3e7`)、`grep.ts` (`ef4f33df26370db8322526cd18cf03b7cc80e1a7`)、`index.ts` (`9b81eb458493f7e3ba21f066599a896592f27f03`)、`tests/tools.spec.ts` (`41a1510f8cc1da48ce675794c88abeb05d9c98b7`) 全部与 lock/map 一致；30/30 关键诊断/提示/错误/spill 文件名字符串逐字匹配。
2. **源码等价性**：
   - `glob.at` 对齐 `GLOB_MAX_RESULTS=100`、`glob_vcs_excludes`、`parse_glob_args`、`build_glob_command`（前缀剪枝 + 8 KiB 预算 + 双 VCS 排除）、`sample_across_top_level`（`List<JsVal>` 分隔符盒与轮询采样）、`format_glob_output`、`present_glob_call`/`present_glob_result`、`apply_glob_tool`（`TOOL_GLOB` 与 `tools/post-execute` spill hook 经 `promise_then` 安全包裹）。
   - `grep.at` 对齐 `GREP_MAX_MATCHES=250`、`GREP_MAX_LINE_BYTES=2000`、`parse_grep_args`（允许纯空白正则、空 `include` 视为省略、拒绝 `!` 取反与花括号外逗号）、`build_grep_command`、`parse_grep_matches`/`gr_parse_record`、`format_grep_matches`/`format_grep_output`、`present_grep_call`/`present_grep_result`、`apply_grep_tool`（条件 `read` 提示与全量预览 spill）。
   - `index.at` 闭合 **6/6 完整包**：重导出、`name="tool-fs-search"`、`inject_services` 4 项服务、无 default export、`config_schema`（`schema_boolean().required(true)`）与异步 `apply` 校验（含 `TAG_FLOAT` `graceMs > MAX_TIMER_DELAY_MS`）。
3. **纯净度、并发隔离与验证证据**：
   - 0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token、跨包导入均走 `*.index.*` barrel。
   - `[leaves."172"]`（`scc_deferred_sources = []`）与 `PLAN_SPECS["172"]` 严格位于 `"171"` 与 `"201"` 之间，未触碰 Desktop 负责包。
   - `check-source 172`: `PASS`（`manifests=397 vendor=9 symbols=23`）；`compare 172`: `PASS`（`vitest=159/159`, `pending=1`, `auto_cases=3`, `traces=6`, `bin_sha256=c35d8424698b2459`）；`tests.test_dsh_172_tool_fs_search`: `4/4 OK`（`2300.817s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）。

## 非阻塞备注（6 项）
1. `grep.at:305`：`parsed.tag() != TAG_OBJECT` 对裸数组 `[]` 抛 `"a record is not an object"`（ripgrep 不会产出裸数组）。
2. `grep.at:248-289`：`gr_has_trailing_json_tokens` 仅扫描以 `{`/`[` 开头的行（原始值带尾随垃圾仍以 `"a record is not an object"` / `SEARCH_FAILED` 拒绝）。
3. `index.at:112-120`：`idx_pos_int` 将全部 `TAG_FLOAT` 配置上限钳位到 `MAX_TIMER_DELAY_F64`（实际仅 `graceMs` 需要）。
4. `index.at:124-129`：`idx_reject_msg` 返回普通 `{ name, message }` 对象而非 `Error` 实例。
5. `dsh_tool_fs_search.spec.at:573-575`：`registered` 列表为字面量构造（后续工具执行已实际验证注册成功）。
6. 归档计划已更新为最终实测状态；`grep.at` 含少量别名包装函数 `gl_gp_t`/`gl_arg_t`/`gl_call2_t`，`glob.at` 分组表使用 `JsVal.of_object()` + `has_own`。
