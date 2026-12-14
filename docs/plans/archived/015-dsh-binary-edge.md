---
plan_id: PLAN-015
status: completed
feature_name: Binary 两种解码环境与边界输入
author: [Codex]
created_at: 2026-12-14
updated_at: 2026-12-14
plan_revision: 2
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-015 · Binary 两种解码环境与边界输入

## 0. 变更摘要

R2-A 补差，前置为 PLAN-014 已复审并落地。按 Node Buffer 与无 Buffer 分支分别恢复字节、结果种类和拒绝方式。

## 1. 目标

- Node 与回退路径可区分。
- 真实字节和缓冲区身份符合原实现。
- 调用者和变体可复验。

## 2. 架构方案

vendor/cosmokit/src/types.at 的 Binary、misc.at 的视图表示。保留既有对外调用入口。先复现原偏差，再检查修复与故意退化的行为。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/types.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cosmokit/src/types.ts`，blob `0aab4420c16776750ae4c5891ec3d6c3a1a8231b`。
- types.at 的 base64_digit_val 只处理 + 和 /，decode_hex_fallback 首字符必须是十六进制数字。原 TS 的无 Buffer 分支对每对码元调用 parseInt 后转 Uint8Array。原脚本按环境走不同分支。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. Node 路径补 - 和 _ 的值、无填充、空白、截断和非法字符容忍边界。无 Buffer 路径按 atob 的空白和拒绝规则，不能复用 Node 的宽松准入。

2. 回退 hex 先按 UTF-16 长度裁掉奇数尾，再逐两单元按 parseInt(pair,16) 处理正负号、空白、有效前缀与 NaN，转 Uint8。Node 路径仍在首个非法字节对前停止。

3. 对照 fromSource 的非零 byteOffset、视图副本、SharedArrayBuffer 身份和四个别名。分别记录字节、类型、异常与输入别名。用独立进程隔离 Buffer 环境，消费路径不得泄漏到后一个用例。

### 文件与接口

复用原编号 008 对应的 `upstream/maps/vendor/cosmokit/src/`、`tools/dsh/probes/` 与 `vendor/cosmokit/tests/`；修改原验证条目并记录补差计划号。复用现有锁和产品入口。新增 `tests/test_dsh_015_binary_edge.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：把本轮识别的“恢复 URL 安全字母与回退 parseInt 语义”从待补证据更新为实测范围，保留原交付记录（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 008 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 008 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_015_binary_edge.py
```

- V-01 Node 解码 -_8= 为 fbff，____ 为 ffffff，和标准字母对照。无 Buffer 时对 URL 安全字符检查原 atob 例外；合法 AQI= 两端分别返回 ArrayBuffer、Uint8Array。
- V-02 无 Buffer 输入 ' a-1+f' 输出 0aff0f，ff1z22 输出 ff0122，Node 对后者为 ff。覆盖奇数尾、首字符非法、0x 与非 BMP 码元。
- V-03 比较全量字节往返、视图裁剪、底层修改和返回值类型，验证 Schema.arrayBuffer 预计调用的 isSource/fromSource 入口。检查 is 的单参数闭包和显式 undefined 两参数路径。
- V-04 分别回退 URL 字母映射、合并两种环境和扩大子视图，验证三种差异被单独断言。

- V-05 回归 008、009、010。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 Node 与回退路径可区分（V-01）。
- AC-02 真实字节和缓冲区身份符合原实现（V-02、V-03）。
- AC-03 调用者和变体可复验（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-015/auto-musk`，分支 `plan-015-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-014 已复审并落地。核定 Node 与回退环境的解码表和错误模型，核对运行时能力。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，按冻结用例制定两字符回退解析、URL 安全字母及正反夹具，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。复核两种解码器边界、视图和错误映射，保持 009 的共享 types.at 可复验。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按 T-03 的字母表和错误通道补回退 hex 二字符规则，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。在同一输入下分别有无 Buffer，核实返回种类和异常。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-015 r1，outcome: pass，next: 确认 014 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-14，stage: work (T-01～T-05)，PLAN-015 r2：
  - **Base64 双环境契约**：`types.at` 拆分 `base64_digit_val_strict`（仅 `A-Za-z0-9+/`）与 `base64_digit_val_node`（补充 URL 安全 `-` / `_`）；Node 分支 `decode_base64_node_tolerant` 按 UTF-16 码元低字节 `u % 256` 解码（兼容 `-_8= -> fbff`、`____ -> ffffff`，并在 `= ` 或高字节低 8 位为 `61` 如 `'😀'` 处停止）；无 Buffer 回退 `decode_base64_atob_strict` 在 UTF-16 单元层仅剥离 WHATWG ASCII 空白（9/10/12/13/32），遇 `u > 255`、`-`/`_`、`!`、内嵌 `=` 或余数 1 时按 `InvalidCharacterError` 抛出并返回 `Uint8Array`。
  - **Hex 双环境契约**：`decode_hex_node` 按 UTF-16 单元在首个非法对前停止；`decode_hex_fallback` 增补 `is_es_whitespace` 与 `parse_hex_pair_u8`，按 UTF-16 奇偶裁剪尾部后逐对按 JS `parseInt(pair, 16) -> Uint8Array` 处理正负号、空白、`0x` 归零与首字前缀（`' a-1+f' -> 0aff0f`、`'ff1z22' -> ff0122`、`'-1' -> ff`、`'f-1' -> 0f`），返回 `ArrayBuffer`。
  - **视图切片与底层篡改隔离**：`misc.at` 新增 `buffer_set_byte`，实测验证 `from_source(sub)` 与 `from_source(sab_view)` 切片后修改原 `ArrayBuffer` / `SharedArrayBuffer` 不影响已返回切片副本，同时保留未切片 `AB`/`SAB` 同一身份。闭合 `test_dsh_011_verify_contract.py` 第 4、5 项审计反例。
- 2026-12-14，stage: review (T-06)，PLAN-015 r2，commit `b6acf2f8c0c820b573edd52671815f2b2944309f`，`outcome: pass`，`blocking_findings: 0`（含 2 项非阻塞提示），详见 [复审报告](../reviews/015-dsh-binary-edge.md)。
- 2026-12-14，stage: merge (T-07)，完成交付报告 [015-dsh-binary-edge.md](../reports/015-dsh-binary-edge.md)、回标路线并归档。

## 10. 待澄清事项

缺标准库编码或视图能力时先做最小源。JS 的宽松解码规则保留在适配层。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
