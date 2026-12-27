# R5 CLI 路线交付报告（C1 + C2 + C3 完成）

- 日期：2026-12-28
- 冻结上游：`dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`）
- 设计依据：[设计 014](../designs/014-native-harness.md) §3 / §3.1（R5 保持上层 CLI/Headless 可观测契约，底层 CLI 与 OS I/O 生态迁移至 Auto 自研/原生生态）
- 并行约束：全程在独立目录与独立测试文件（`tests/test_cli_*.py`）内完成，零修改 `tools/dsh/verify.py`、`upstream/dsh.lock` 或 R4 包文件。

## 交付切片总览

| 切片 | 提交 / 位置 | 核心能力 | 验证结果 |
|---|---|---|---|
| **C1** | `f2cc2e8` · `packages/bundle/headless/` + `upstream/maps/packages/bundle/headless/` | 纯 Auto `@deepseek-ai/dsh-headless`（5/5 源文件）：`json_stream`、`runner_internals`、`startup_internals`、`startup`、`index` | `tests/test_cli_c1_headless.py` **4/4 OK**（双端 4 案 10 traces 零 diff、上游 Vitest 135/135、4/4 变异击杀） |
| **C2** | `23f6220` · `packages/host/cli-native/` + `apps/cli/host/` | 原生 OS 宿主桥（`tokio` + `reqwest 0.12` `rustls-tls`）：HTTP/HTTPS 流式 SSE（跨分片多字节 UTF-8 安全）、磁盘 DSH V4 `session.v4.jsonl` 持久化与跨进程 `--session-id` 续跑、原始 stdout/stderr 排出、Ctrl-C / 取消文件传播 | `tests/test_cli_c2_native_host.py` **6/6 OK**（全流程洁净构建 + 6 项 E2E） |
| **C3** | 本提交 · `apps/cli/host/src/{args,config_dump,diagnostics,shutdown,markdown,tui/}.rs` | 对齐上游 `apps/cli` 可观测契约（`parseDshArgs`、launcher/app 参数边界、简写展开、`plugin` 转发、`desktop` 保护、`--dump-config`/`--dump-default-config`/`--dump-config-schema`、`$DSH_HOME/logs/startup-*.log` 诊断、5s 递增关闭），并集成复用 `auto-ai-cli`（`linear/` 滚动回放 + 动态尾部 + CJK 宽字符修复）与 `auto-shell`（`tail_chat.rs` 思考字数折叠）的线性 TUI（非 TTY 自动回退管道多轮对话，支持 `--resume` 与斜杠命令） | `tests/test_cli_c3_full.py` **5/5 OK**（含 Rust 单元测试 + 契约 E2E + 多轮 `dsh tui` + `--resume`），C2 回归 **6/6 OK** |

## 关键架构与生态复用

- **核心引擎**：复用已移植的纯 Auto DSH 核心栈（`Cordis` + `SessionStore` + `SessionProjectionRegistry` + `AgentRegistry` + `LlmRuntime` + `DeepSeekAdapter` + `dsh-llm-deepseek-api-key` + `AgentDefaultModelConfig` + `AgentLoop` + `dsh-headless`），经 `auto.exe rust` 编译为原生 Rust。
- **CLI 与宿主层**：参考并复用 `D:/autostack/auto-ai/crates/auto-ai-cli`（`linear/` 主屏 `Viewport::Inline` + `insert_before` + `sanitize_commit_buffer` CJK 续格修复、`markdown.rs` `tui-markdown` → `ratatui 0.29` 桥接）与 `D:/autostack/auto-shell`（`tail_chat.rs` 思考块折叠统计与流式输出节奏）。
- **单二进制一致路径**：`dsh tui` 每轮调用自身可执行文件的 `headless --json` 模式并共享磁盘 `session.v4.jsonl`，保证交互式与 headless 执行语义完全一致、取消零泄漏、`--resume` 原生打通。

## 待 R6 衔接边界

- `web` / `acp` / `sdk` / `sdk-minimal` profile 已被 CLI 参数契约完整识别并输出明确诊断（写入 `$DSH_HOME/logs/startup-*.log` 并以退出码 `1` 返回），待 R6 `packages/api/gateway` 与 HTTP/WS 宿主就绪后接入。
- 按既定顺序（2026-12-26），CLI 路线完成后可进入 **Desktop 门禁 1（Mock 协议驱动）**。
