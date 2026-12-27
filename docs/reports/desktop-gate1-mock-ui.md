# Desktop Gate 1 交付报告（AutoUI 原生桌面 + AutoDown + Mock DSH Gateway）

- **交付分支**：`auto-musk-dev-d1`（基线 `f51b79d`）
- **交付范围**：`apps/desktop-ui/`、`tests/test_desktop_gate1.py`、`docs/reports/desktop-gate1-mock-ui.md`
- **隔离承诺**：零修改 `tools/dsh/verify.py`、`upstream/dsh.lock`、`docs/roadmaps/native-harness.md` R4 行、`packages/**` 与既有 `src/front/`。

---

## 1. 架构与单源双轨设计

按 [设计 014 §3/§3.1](../designs/014-native-harness.md) 与 [移植路线](../roadmaps/native-harness.md) R6 Gate 1 约定，在 `apps/desktop-ui/` 下以 AutoUI 单源 `.at` 构建 DSH Desktop 工作台，不引入 Electron / Node.js / Chromium：

- **主轨道（原生桌面）**：AutoUI `AV` / Iced + `wgpu` 运行时（`auto run -r av`）+ 内置 `autodown` 渲染引擎（流式 Markdown、标题、列表、语法高亮代码块）。
- **辅轨道（Web 代码生成）**：同一份 `.at` 源码经 `auto gen` 生成 Vue 3 SFC 产物，保持零 `[HANDLER-CODEGEN]`、`[CODEGEN] dropping`、`S001` 与 `S004` 警告。
- **协议层**：纯 Auto 强类型 Mock DSH Gateway（`mock_protocol.at` + `dsh_store.at`），覆盖 3 个预置会话、审批门禁、工具调用卡片、思考折叠块、`@mention` 候选、Diff/Terminal/Info 右侧面板与设置面板。

---

## 2. 组件映射（对标 DSH Desktop）

| DSH Desktop 区域 | AutoUI 文件 | 组件 / 模块 | 说明 |
|:---|:---|:---|:---|
| AppFrame 根壳 | `apps/desktop-ui/src/front/app.at` | `App` | 三栏布局、`Auto` 主题（DeepSeek 蓝主色 `221 90% 60%`）、暗色默认 |
| 左侧边栏 | `apps/desktop-ui/src/front/sidebar.at` | `DshSidebar` | 品牌头、折叠/展开、`New Chat`、会话列表（状态圆点 + 工作区 + Token）、设置与主题切换 |
| 会话流与审批门禁 | `apps/desktop-ui/src/front/conversation_view.at` | `ConversationView` | 会话头（标题 / 状态徽章 / Token / Panel 开关）、用户气泡、手风琴思考块与工具卡、内置 `autodown` 富文本渲染、内联 Approve/Reject 审批卡 |
| 底部输入框 | `apps/desktop-ui/src/front/composer.at` | `DshComposer` | 输入框、`@mention` 下拉面板、模型 / 推理强度 / 审批策略切换 pill、Send 按钮 |
| 右侧检视栏 | `apps/desktop-ui/src/front/right_panel.at` | `RightPanel` | `Files`（文件列表与代码预览）/ `Diff`（红绿 Unified Diff）/ `Terminal` / `Info` 四页签 |
| 设置页 | `apps/desktop-ui/src/front/settings_panel.at` | `DshSettingsPanel` | 外观、模型与 Provider、Agent Loop 与 Gateway 传输模式说明（重命名避开内建 `settingspanel`） |
| 状态中心 | `apps/desktop-ui/src/front/dsh_store.at` | `DshStore` | 单根 store 托管全部展开态（`think_open` / `tool_open`）、分会话独立消息槽位与审批/发送状态机 |
| Mock 协议与类型 | `apps/desktop-ui/src/front/mock_protocol.at` | `MockSession` / `MockMessage` / `MockFile` / `MockMention` / `MockDiffLine` | 强类型 DTO 与确定性响应构造（`build_mock_reply`、`seed_*`、`update_session_*`） |

---

## 3. 关键工程发现与修复

1. **工具链与渲染参数**：Windows 上旧 `--render=vm` 已退役为 `-r av`；`ace-candidate`（Dec 10）的 `auto-ui-tool.exe` 未编入 `autodown` 渲染特性（`has_autodown_render=False`），会渲染空 `col`；`plan-041` 的 `auto-ui-tool.exe`（Dec 27）已完整包含 `autodown`（`has_autodown_render=True`、`has_ace_book=True`、`has_autodown_editor=True`）。`tests/test_desktop_gate1.py` 通过 `AUTO_UI_TOOL_BIN` 自动探测并注入（优先本地 `auto-ui/target/{release,debug}`，回退至可用的 Dec 27 构建）。
2. **ACE 语法与所有权兼容**：
   - 根组件含 `use dsh_store: DshStore` 时，子组件调用使用带 prop 块形态（如 `DshSidebar { active: true }`）；
   - 列表长度统一使用 `.len()`；
   - 结构体字面量不直接嵌入 `.selected_model` 等 store 字段读写，先落局部变量 `cur_model`；
   - 列表赋值与 `push` 后不复用已移动槽位，规避 `mir.use-after-move`（先取 `a_id = a_msg.id` / `res_id = res_msg.id`，并为 `msgs_s1/2/3/custom` 写独立副本）；
   - 内建图标统一使用 `icon (name: "...", size: N) {}`，Markdown 统一使用内建 `autodown { content: m.content, streaming: false, dark_mode: .store.dark_mode }`，移除了冗余 `ports/` 适配目录。
3. **MCP 协议对齐**：实测运行中 MCP Server（`AUTOUI_MCP_PORT`）使用 `autoui_action`（`action: "press"`）、`autoui_type`（参数 `element_id`）及 `autoui_screenshot`（参数 `name`，返回保存路径后复制到工件目录）。

---

## 4. 验证结果

运行命令（无额外环境变量，验证自包含自动探测）：

```powershell
python -m unittest tests.test_desktop_gate1 -v
```

结果：**2/2 OK（9.737s）**

- `test_01_vue_single_source_codegen` ... **ok**（`gen/front/vue/` 成功产出 Vue SFC，零 `[HANDLER-CODEGEN]`、`[CODEGEN] dropping`、`[S001 INFO]`、`[S004 INFO]`）。
- `test_02_vm_iced_boot_and_interactive_mcp_e2e` ... **ok**：
  - 原生 AV/Iced 窗口正常启动并渲染三栏工作台；
  - 审批门禁 `Approve` 点击后状态从 `waiting_approval` 切至 `idle`，`autodown` 渲染出 `已批准并执行` 回复；
  - 输入框 `autoui_type` + `Send` 正常追加用户气泡与 Mock DSH 回复，`active_tokens` 更新为 `19.0k`；
  - 右侧面板 `Diff` / `Terminal` 切换、设置页进入与返回、`New Chat` 空态均通过；
  - 运行日志零 `stack overflow` / `panicked at` / `Undefined symbol`。

### 视觉复核（截图工件）

- 工件目录：`D:/autostack/plan-artifacts/desktop-g1/`（`desktop_initial.png`、`desktop_after.png`）。
- 复核要点：
  - 左栏 `[D] Musk` 单行对齐，会话卡片圆点与工作区/Token 清晰分层；
  - 中栏顶部单行无重叠，状态徽章（`等待审批` 琥珀色 → `空闲` 绿色）与 Token（`18.4k` → `19.0k`）变化明确；
  - 工具卡与思考块折叠箭头、状态 pill 清晰可读，`autodown` 原生渲染了 H3 标题、列表与带语法高亮的 `rust` 代码块；
  - 右栏 `Files` / `Diff` / `Terminal` / `Info` 四页签单行完整显示，`UNIFIED DIFF` 红绿行对比清晰；
  - 底部 Composer 圆角卡片与 DeepSeek 蓝 `Send` 按钮层次分明。

---

## 5. Gate 2 交接边界

Gate 2（真实 DSH Gateway 联调）只需在 `dsh_store.at` 内将 `mock_protocol.at` 的数据初始化、消息发送与审批门禁动作替换为 `packages/api/gateway` HTTP/WS 宿主调用：

- `seed_sessions` / `seed_messages_for` → 会话列表与 V4 JSONL 历史查询；
- `SendMessage` → 提交回合请求并订阅流式事件回写 `autodown`（`streaming: true`）；
- `ApproveGate` / `RejectGate` → 提交审批决策事件；
- `RightPanel` `Files` / `Diff` / `Terminal` → 绑定真实工作区文件、Git Diff 与终端流。
