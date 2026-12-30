# PLAN-214 独立复审记录 · `@deepseek-ai/dsh-api-terminal-controller` Host 基础模块（第 1/3 片，5/16 文件）

- **审查对象**：`D:/autostack/.wt/musk-214/auto-musk` 分支 `plan-214-dev` 提交 `630e0c7de3357bc7980dd120306d9c0446e51ad7`（基线 `2de8732`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`D:/github/deepseek-harness`）
- **独立复审结论**：**`VERDICT: PASS`**（Round 1 一次通过）
- **`blocking_findings`**：`0`
- **`non_blocking_findings`**：`7`

## 审查证据

- `check-source 214`：`PASS`（`symbols=23`）。
- `compare 214`：`PASS plan=214 vitest=31/31 auto_cases=4 traces=8 bin_sha256=67d76020011d22a6`。
- `tests.test_dsh_214_api_terminal_controller_core`：`Ran 4 tests in 1952.281s, OK`（8/8 变异全部被 `"TS vs Auto divergence"` 顺序击杀）。
- Blob 与映射：`upstream/dsh.lock`（`[leaves."214"]`）与 5 份 `upstream/maps/packages/api/terminal-controller/src/{types,screen,shells,stream,retention}.toml` 的所有 blob 哈希与冻结上游一致；16/16 源文件完整登记（1 source + 4 peers + 11 deferred）；23 个符号均为 `rust_ffi = false`。
- 纯净度：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean`。

## 非阻塞发现（7 项）

1. **`screen.at:134-200`（`sc_tail_within` 简化字素簇切分）**：未含完整 ICU `Intl.Segmenter`（省略 CRLF、Hangul Jamo L/V/T 及部分组合符/tag 序列），对纯 Auto 无 ICU 环境可接受。
2. **`screen.at:32-40`（`sc_to_int`）**：非整数有限 `f64` 经 `.to(i32)` 截断/饱和，终端行列与字节上限内安全。
3. **`shells.at:147-156`（`disc_catch`）**：未限定 `typeof err === 'object'`（可能误吞带同名属性的 rejected 函数或对原始值做 `proxy_get`）。
4. **`stream.at:126-141, 225-228, 255-285`**：`st_pop` 使用头索引数组而非 `dsh_deque`（已出队槽位在清空前保持引用）；`r_throw` 未判断 `started` 标记。
5. **`retention.at:294-305`（`rt_close`）**：捕获 `terminate()` 同步抛错并转为 rejected Promise 触发重试（对 `() => Promise<void>` 更安全）。
6. **`retention.at:541-546`（`disp_wait_ok`）**：`obs` 两个分支均传 `noop`；若 `failed` 自身抛错，TS 侧 `dispose()` 会 reject。
7. **跨端探针覆盖小缺口**：4 组对拍未直接覆盖 ZWJ/RI/组合符截断、`MAX_TIMER_DELAY_MS` 钳位重排、`inspect()` 拒绝回退、`dispose()` 等候在途 `observation` 同时保留 `close()` 错误、以及 `TerminalFollower` 等待中 abort/return 等边缘分支（上游 Vitest 31/31 与逐行审查已覆盖）。

## 核验通过要点

- `types.at`（13 类型）、`screen.at`（`last_content_row`/`cursor_line_start`/`render_lines`/`page_lines` 与 UTF-8 字节计数/ECMAScript `trimEnd`）、`shells.at`（`resolve_shell`/`find_shell`/`discover_shells` 与异常重抛/去重）、`stream.at`（`TerminalFollower` 精确字节上限、溢出消息、`finish` 排水、`close` 清空、`read` 预中止/清理）、`retention.at`（虚拟时钟队列、`MAX_TIMER_DELAY_MS` 钳位、`retain` 独立持有与 `terminal/unavailable`、`close` 幂等与重试、`dispose` 双向等待、`observe` 单飞/epoch 失效/idle 重置/unattended 回收）均逐行对齐冻结上游。
