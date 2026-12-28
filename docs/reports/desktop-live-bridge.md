# Desktop Live Bridge 交付报告（Gate 1.7：桌面端直连原生 Auto Musk 引擎）

- **目标**：不等完整 `packages/api/gateway`，通过本地回环 HTTP 桥接复用已跑通的 `dsh-cli-host` 原生底层，让 `apps/desktop-ui` 真正具备多轮 LLM 对话、V4 `.v4.jsonl` 会话落盘/续聊、真实工作区文件读取、`git diff` 与审批命令执行能力；同时完整保留离线 Mock 回退。
- **交付范围**：
  - `apps/cli/host/src/desktop_bridge.rs`、`apps/cli/host/src/main.rs`（新增 `--profile desktop-bridge`，零新增 Cargo 依赖）
  - `apps/desktop-ui/src/front/{dsh_store.at,sidebar.at,settings_panel.at}`
  - `apps/desktop-ui/launch_live.py`（一键启动器）
  - `tests/test_desktop_live_bridge.py`
  - `docs/reports/desktop-live-bridge.md`
- **隔离承诺**：零修改 `packages/**`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`docs/roadmaps/native-harness.md` R4 行与既有 `src/front/`。

---

## 1. 架构与接口

```mermaid
flowchart LR
  UI["apps/desktop-ui (AutoUI AV/Iced + AutoDown)"]
  ENV{"AUTO_HTTP_BASE ?"}
  MOCK["mock_protocol.at (离线 Mock 回退)"]
  BR["dsh-cli-host --profile desktop-bridge (127.0.0.1)"]
  ENG["dsh-cli-host --profile headless --json (纯 Auto DSH 引擎)"]
  DISK["本地工作区 / git diff / V4 .v4.jsonl / pwsh"]

  UI --> ENV
  ENV -- "未设置" --> MOCK
  ENV -- "已设置" --> BR
  BR --> ENG
  BR --> DISK
```

| 路由 | 作用 |
|:---|:---|
| `GET /api/desktop/health` | 健康检查（模式、版本、工作区、模型） |
| `GET /api/desktop/bootstrap` | 扫描工作区文件（限深 4 / 限 60）、未暂存 `git diff`、已有 V4 `.v4.jsonl` 会话及最新消息 |
| `POST /api/desktop/session/load` | 按 `session_id` 从磁盘读取完整 `.v4.jsonl` 历史消息（拆分 `thinking`/`reasoning`） |
| `POST /api/desktop/file` | 读取工作区文件预览（含 canonical 越界检查，越界返 `403`） |
| `GET /api/desktop/diff` | 实时刷新 `git diff --no-color` |
| `POST /api/desktop/chat` | 拉起 `dsh-cli-host --profile headless --json` 完成真实 SSE 推理并自动续写 V4 会话 |
| `POST /api/desktop/command` | 审批通过后执行真实命令（30s 超时、16 KiB 输出截断），并刷新 `git diff` |

---

## 2. 关键 ACE 双端兼容发现

1. **AV 相对 URL 阻断**：无 `AUTO_HTTP_BASE` 时 `Http.get_json("/api/...")` 会直接触发 `unsupported url scheme` 且无法被 `try/catch` 捕获。现改为以 `Env.get("AUTO_HTTP_BASE")` 显式门控：空串保持离线 Mock 零请求，非空时全部使用完整基址 URL。
2. **ACE 静态类型解码**：遵循 `ace_back_api.rs` 契约，POST 统一使用 `json.stringify(...)` + `json.parse(Http.post_json(...))`，动态对象与数组使用类型化局部绑定（`let x str = obj.field`、`let rows List = obj.items` + `for` 遍历），避免 `??`。

---

## 3. 启动方式

```powershell
# 设置真实 DeepSeek API 密钥（可选，可用 --base-url / --api-key-env 覆盖）
$env:DEEPSEEK_API_KEY = "sk-..."

# 一键启动桥接 + 原生 AV/Iced 桌面端
python apps/desktop-ui/launch_live.py --workspace D:/autostack/auto-musk
```

在对话框中输入 `/run <command>` 会先弹出内联审批卡，点击 **批准执行** 后才真正执行命令并刷新右侧 Diff。

---

## 4. 验证结果

- `python -m unittest tests.test_desktop_gate1 -v` → **2/2 OK (19.172s)**（Vue `auto gen` 单源与 AV/Iced 离线回退均零警告）
- `python -m unittest tests.test_desktop_live_bridge -v` → **2/2 OK (11.695s)**：
  - `test_01_bridge_http_and_real_engine_e2e`：真实 git 工作区与文件读取、越界 `403` 拦截、Vue 双重 JSON 编码兼容、两轮真实纯 Auto DSH 引擎 SSE 推理（含 thinking）、V4 `.v4.jsonl` 落盘与跨进程续聊、`session/load` 回读、真实命令执行。
  - `test_02_desktop_av_live_mcp_e2e`：真实 AV/Iced 桌面端经 MCP 驱动 live 工作区引导、真实对话流式响应渲染、`/run echo LIVE_APPROVAL_OK` 审批执行、右侧 Dock 真实文件预览（`LIVE_FILE_MARKER`）。
- 视觉截图（`D:/autostack/plan-artifacts/desktop-live/`）：
  - `live_chat.png`
  - `live_right_dock.png`
- CLI 回归：`tests.test_cli_c2_native_host` + `tests.test_cli_c3_full`（`DSH_CLI_SKIP_PREPARE=1`）→ **11/11 OK (157.117s)**，零回归。

---

## 5. Gate 2 切换边界

后续 R4/R5 交付 `packages/api/gateway` 与 `packages/host/webserver` HTTP/WS 宿主后，只需将 `dsh_store.at` 内 6 个 `/api/desktop/*` 调用替换为正式网关端点，UI 组件与离线 Mock 回退无需重写。
