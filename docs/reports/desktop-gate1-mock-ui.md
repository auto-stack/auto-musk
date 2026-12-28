# Desktop Gate 1 / 1.5 交付报告（AutoUI 原生桌面 + AutoDown + DSH 高保真界面）

- **Gate 1 基线**：`81531db`（跑通原生 AV/Iced + AutoDown + Mock DSH 协议闭环）
- **Gate 1.5 分支**：`auto-musk-dev-d15`（对照 5 张 DSH Desktop 真机截图与上游 `packages/client/ui-*` 重构视觉与信息架构）
- **交付范围**：`apps/desktop-ui/**`、`tests/test_desktop_gate1.py`、`docs/reports/desktop-gate1-mock-ui.md`
- **隔离承诺**：零修改 `tools/dsh/verify.py`、`upstream/dsh.lock`、`docs/roadmaps/native-harness.md` R4 行、`packages/**` 与既有 `src/front/`。

---

## 1. Gate 1.5 高保真对齐内容

对照上游 [design-platform.css](file:///D:/github/deepseek-harness/packages/client/ui-theme/src/styles/design-platform.css)、[AppFrame.module.css](file:///D:/github/deepseek-harness/packages/client/ui-layout/src/client/AppFrame.module.css)、[SidebarRoot.tsx](file:///D:/github/deepseek-harness/packages/client/ui-sidebar/src/client/SidebarRoot.tsx)、[ChatView.tsx](file:///D:/github/deepseek-harness/packages/client/ui-chat/src/client/chat/ChatView.tsx)、[SidebarRight.tsx](file:///D:/github/deepseek-harness/packages/client/ui-sidebar-right/src/client/shell/SidebarRight.tsx) 及 5 张 DSH Desktop 实机截图，完成以下对齐：

| 区域 | 文件 | 对齐要点 |
|:---|:---|:---|
| 配色与外壳 | `pac.at`、`app.at` | 移除藏青 `scaffold` 色偏，改为 DSH 炭灰体系（侧栏/顶栏 `#1b1b1c`、主内容区 `#151517`、Composer `#232427`、用户气泡 `#27282c`、边框 `#26272b` / `#313237`）；Windows 顶栏 `[panel-left] 应用 编辑`；主舞台左上 `16px` 圆角内嵌；蓝 `#4e80ee`/`#5686fe` 仅作点缀 |
| 左侧边栏 | `sidebar.at` | 4 段式：`[M] musk HARNESS` 品牌头 → 扁平无边框炭灰 `+ 新会话` → `插件` / `自动化任务` / `更多` → 可折叠 `工作区` 树（`auto-jade`、`auto-pacs`、`auto-lang`、`auto-musk`、`auto-ui`、`auto-down` 及相对时间）→ 底部 `133******56` 与 `新版本` 徽章 |
| 会话流与欢迎页 | `conversation_view.at` | **空态**：居中 `[M] 探索未至之境 [预览版]` + 工作区/模式选择 + 居中 Composer；**会话态**：双行头（`1389` / `标准模式`、`对话` 蓝下划线 / `轨迹`）+ 居中限宽阅读流、`已到会话开头`、灰底用户气泡、goal 横幅、可展开扁平步骤条、原生 `autodown` 正文、单行内联审批卡（`批准执行` / `拒绝`）及底部遥测状态栏 |
| 底部输入框 | `composer.at` | 炭灰圆角大输入盒（`#232427`），左侧圆形 `+`（触发 `@` / `/` 面板）+ `完全权限`，右侧模型选择 + 圆形蓝色 `↑` 发送钮 |
| 右侧 Dock 面板 | `right_panel.at` | **默认收起**；展开后提供 `文件` + 可关闭 `args.rs ×` / `Diff ×` / `终端 ×` 标签栏、`+` 新建标签、全屏切换与收起按钮 |
| 设置弹窗 | `settings_panel.at` | 原生 `dialog` 居中双栏弹窗：左侧 `账号与余额` / `通用设置` / `模型` / `Agent 预设`；右侧 `打开配置文件` + `×`、`语言`、三卡 `外观`（`浅色` / `深色` / `跟随系统`）、`字号大小` 与完整 4 项 `会话偏好` |
| 状态与类型 | `dsh_store.at`、`mock_protocol.at` | 切回原生 `use mock_protocol:` 导入（双端 `auto gen` 与 `auto run -r av` 均零警告）；新增 `MockWorkspace`、`MockTrajectoryStep` 及工作区折叠/Dock 标签状态 |

---

## 2. 验证结果

运行命令（自动发现 `AUTO_BIN` 与含 `autodown` 特性的 `AUTO_UI_TOOL_BIN`）：

```powershell
python -m unittest tests.test_desktop_gate1 -v
```

- `test_01_vue_single_source_codegen` ... **ok**（零 `[HANDLER-CODEGEN]`、`[CODEGEN] dropping`、`[S001 INFO]`、`[S004 INFO]`）
- `test_02_vm_iced_boot_and_interactive_mcp_e2e` ... **ok**（**2/2 OK, 22.173s**；验证默认右侧栏收起、审批执行、`autoui_type` + 圆形发送钮、展开右侧 Dock、打开/关闭设置弹窗、点击 `新会话` 进入 `探索未至之境` 欢迎页，日志零 panic/stack overflow）

### 视觉对照截图（工件目录 `D:/autostack/plan-artifacts/desktop-g15/`）

- `desktop_conversation.png`：活跃会话（纯炭灰外壳、`HARNESS` 徽章、`对话/轨迹`、扁平步骤条、完整未裁剪的单行审批卡、底部遥测栏）
- `desktop_right_dock.png`：展开右侧 Dock（`文件 | args.rs × | +`、代码预览、审批执行后的 AutoDown 输出）
- `desktop_settings_modal.png`：双栏居中设置弹窗（`外观` 三卡片 + 全部 4 项 `会话偏好`）
- `desktop_welcome_new.png`：新会话欢迎页（`探索未至之境` + `预览版` + 居中 Composer）

---

## 3. Gate 1.6（像素级排版、间距、缩进与字体精细对齐）

对照上游 `packages/client/ui-*` CSS（`base.css`、`SidebarRoot.module.css`、`WorkspaceBrowser.module.css`、`ConversationRoot/HeroShell/InputBar.module.css`、`ChatView/MessageItem/TurnProcessNodeView.module.css`、`SettingsRoot/GeneralSection.module.css`）及 5 张真机截图完成进一步精细对齐：

- **字号层级对齐**：welcome hero `26px`、品牌/设置标题 `18px`、设置导航 `16px`、用户气泡 `15px`、输入框与设置行标签 `14px`、导航/工作区/会话/步骤/工具栏/Dock 标签 `13px`、说明/代码/Diff/按钮 `12px`、时间戳与遥测 `11px`、`HARNESS` 徽章 `10px`。
- **缩进、对齐与间距**：会话行在 `<button>` 内层 `row` 使用 `pl-6 pr-3.5`，与工作区文件夹文字对齐并避开右侧滚动条；主阅读流与 Composer 通过外层 `items-center` 居中（避开 Iced 忽略 `mx-auto` 的行为）；欢迎页标题/徽章、`HARNESS`、`打开配置文件`、单行审批卡与底部遥测栏均采用显式宽度且避免额外 `flex-1` / `whitespace-nowrap` 触发 Iced 裁剪。
- **验证与截图**：`python -m unittest tests.test_desktop_gate1 -v` **2/2 OK (16.973s)**，零警告；更新截图位于 `D:/autostack/plan-artifacts/desktop-g16/`（`desktop_conversation.png`、`desktop_welcome_new.png`、`desktop_right_dock.png`、`desktop_settings_modal.png`），均已逐张核验无裁剪、无异常换行、配色统一。
- **记录的两项 `auto-ui` 上游引擎边界（未做 hack 绕过）**：
  1. `style_obj: { fontFamily: "..." }` 在独立 widget 上支持 `StyleClass::FontFamily`，但在绑定 store 的 widget（`use dsh_store: DshStore`）中会触发 ACE `source.fstr-arg`；因此界面默认字体（`Microsoft YaHei UI` / `PingFang SC` 显式覆盖）待 `auto-ui` 上游修复后再启用，当前采用系统默认无衬线字体，代码/Diff/终端/命令块保留 `font-mono`（Windows 下为 `Consolas`）。
  2. `font-mono` 在 `style_iced_adapter.rs:158` 会设置 `is_code_mono = true` 并激活深色代码语法高亮（覆盖文本颜色），因此非代码类 UI 徽章（`HARNESS`、`预览版`）与底部遥测栏改用无衬线样式以保持纯正 `#151517` / `#7aaaff` / `#7d828b` 色值，仅代码/Diff/终端/路径/命令横幅保留 `font-mono`。
  3. 含 `text-[11px]` 的绑定文本统一使用头部标签语法 `text expr { style: "..." }`（避免旧体式 `text { style: "..." text expr }` 忽略字号与截断样式）。

---

## 4. Gate 2 交接边界

后续 R4 完成后，只需在 `dsh_store.at` 中将 `mock_protocol.at` 的数据初始化、发送、审批与文件/Diff 读取替换为 `packages/api/gateway` HTTP/WS 宿主调用，UI 层无需重写。
