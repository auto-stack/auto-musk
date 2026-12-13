---
plan_id: PLAN-006
status: archived
feature_name: CosmoKit · 字符串状态机、键名与类型别名
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-006 · 字符串状态机、键名与类型别名

## 0. 变更摘要

R2-A · 把字符串转换和属性路径完整移植到 Auto，分别验证运行时行为与 TS 字面量类型，供 Cordis 日志组件使用。

## 1. 目标

- AC-01 大小写、分隔和前瞻分支逐项等价。
- AC-02 别名的类型与运行时行为分别有证据。
- AC-03 属性、路径和消费者接线通过，错误变体被捕获。

## 2. 架构方案

字符串或属性键 → UTF-16 单元与状态转移 → 转换结果 → 日志名或属性后缀。符号、算法分支和行为均以固定 RC 为准。TS 用于对照，产品逻辑使用 Auto。

## 3. 技术栈

Windows x64 首验，Auto 原生 A2R、Node/TypeScript、Python 3.11+。复用 `tools/dsh/verify.py` 的 PlanSpec、check_source、compare 与 `TRACE|` 轨迹，沿用 `upstream/dsh.lock` 和 `upstream/licenses/cosmokit-LICENSE`。记录实际工具链版本、模块清单和编译产物哈希。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [R2-A 路线](../../roadmaps/native-harness.md#r2-a) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/string.ts)

- 基线为 auto-musk `1d6b48c`。调度前置为 005 的验证驱动。实施前核对前置提交、实际 Auto API 和验证器变化。
- DSH `dsh-v0.2.2-rc.5`，源文件 `vendor/cosmokit/src/string.ts`，Git blob `6f7084488196e9d73075dfcdb72cd5998ba6dfe6`。
- string.ts 无运行时导入。vendor/cordis/src/logger.ts 从包根取 hyphenate。上游同时有 const enum State、Letter 命名空间、运行时常量和同名类型。当前 compare 直接调用 node 执行 .ts，单纯擦除类型无法覆盖 const enum 的变换。

用户授权本轮制定计划。后续实施限本仓目标模块、必要的共享值表示、验证入口、测试、锁、映射与文档。按路线串行修改共用文件。通用能力缺口按设计 §4 记录最小源、预期、实测、归属及解除条件，外部仓另行立项。

## 5. 详细设计

1. capitalize、uncapitalize 只转换 charAt(0)，其后拼 slice(1)。camelCase 仅消费下划线或短横线紧跟 ASCII 小写的二元组。保留首字符转换扩成多个字符的情况，UTF-8 字节偏移不可代替 JS 的 UTF-16 下标。

2. 逐分支映射 State 的 DELIM、UPPER、LOWER 与 tokenize 的一次前瞻。连续大写遇到下一位小写时在当前大写前分词，分隔符连续时压成一次输出，其他码元原样保留且状态延续。paramCase 和 snakeCase 分别用短横线和下划线。

3. 运行时 camelize、hyphenate 对应 camelCase、paramCase 的别名。另对 Letter.LowerToUpper、UpperToLower、Upper、Lower、ToUpper、ToLower 和两个递归类型做类型探针。类型规则与运行时转换各自按 TS 源验证，避免用运行时小写转换替代编译约束。

4. formatProperty 的 ASCII 标识符、字符串 JSON 转义、数字与 symbol 分流。trimSlash 只去一个尾斜杠，sanitize 补首斜杠后再裁一次。给 compare 增加可声明的原始 TS 变换执行方式，Node 25.2.1 已用 --experimental-transform-types 读取该文件，记录实际参数并供 time/types/index 复用。

### 落点和证据

- 新增 `vendor/cosmokit/src/string.at`，建立 `upstream/maps/vendor/cosmokit/src/string.toml`。逐项登记公开与私有符号、分支、测试、消费者及剩余缺口。
- 注册 `PLAN_SPECS["006"]` 和锁条目，绑定源、探针、依赖与许可。新增 `tools/dsh/probes/cosmokit-string.ts` 和对应的 `cosmokit-string-types.ts`，分别验证运行时与类型使用。由隔离 RC 真正导入原始模块。
- 新增 `vendor/cosmokit/tests/string.spec.at` 与 `tests/test_dsh_006_cosmokit_string.py`。按实际模块登记 extra_auto_modules，消费者必须调用产品函数。变体在独立临时副本运行。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 string.ts 从待移植更新为本片实际覆盖范围，写明差异与能力缺口（AC-01～03）。交付时在 R2-A 路线本行链接报告、复审和归档计划，另核对下游前置。

## 6. 测试设计

T-02～03 接通以下新编号。命令均在专用工作树根执行，测试依赖、RC 副本和临时产物置于树外。以下为计划验收，尚未执行 Auto 实现。

```powershell
python -B tools/dsh/verify.py check-source 006 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 006 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_006_cosmokit_string.py
```

- V-01 参数 __HTTPServer2FA- 得 http-server2-fa- 与 http_server2_fa_，x--a_B-c 的 camelCase 得 x-A_BC。覆盖空串、连续分隔符、尾大写、数字穿插和混合中文，验证输出尾分隔符。
- V-02 capitalize('ßeta') 得 SSeta，首位为代理对、组合字符和空串的结果按码元序列比较。别名与原函数在同一入口行为和身份一致。类型 `camelize<'x_y'>` 保持 x_y，运行时同输入为 xY；类型 `hyphenate<'AB'>` 为 -a-b，运行时为 ab。
- V-03 属性 foo、$x、a.b、带引号和换行的键、数字 0 与 Symbol('x') 分别核对点号、方括号、转义和 symbol 文本。sanitize('/') 得空串，sanitize('a//') 得 /a/，trimSlash('a///') 得 a//。
- V-04 从独立消费者按 logger.ts 使用 hyphenate。变体取消 acronym 前瞻、去掉所有尾斜杠、删除同名类型别名，分别要求轨迹或编译断言失败。原始 RC 文件字节不得修改。

- V-05 回归编号 003、004、005。逐号替换上面的 compare 参数，运行受影响的 test_dsh 单测。要求真实 TS 与 Auto 进程成功、轨迹非空、用例名与数量匹配、first_diff 为空、A2R 派发且旧路径零派发。缺工具、必测跳过、来源不符或变体未被捕获均保留待验。上游原测和新增探针分列。

## 7. 验收标准

- AC-01 大小写、分隔和前瞻分支逐项等价（V-01）。
- AC-02 别名的类型与运行时行为分别有证据（V-02、V-03）。
- AC-03 属性、路径和消费者接线通过，错误变体被捕获（V-03、V-04）。
- AC-04 工作负责人完成 V-05、SD-01 和全部用例去向记录。独立复审重放 V-01～05 并比较上游控制流，合入负责人复核落地代码与证据身份。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-006/auto-musk`，分支 `plan-006-dev`。按 T 编号登记任务。Flash 指 DeepSeek Flash，仅在样例和期望冻结后派工。

- [x] T-01 核心负责人，前置 005 的验证驱动。核验UTF-16、大小写扩展和字面量类型的真实编译能力，验证 TS 变换选项可执行。在 §9 写入实测、决策或阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。按 §5 建立映射、锁条目和探针，保存 V-01～04 的原始参照与失败输入（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现 State、tokenize、转换函数和别名，串联键格式、路径与 logger 形态消费者。跑通新编号与 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 执行回归并整理，核心负责人核签，前置 T-03。跑 V-05，补齐 SD-01、来源和首差异证据（owner_stage: work，AC-04）。
- [x] T-05 独立复审，前置 T-04。绑定提交和计划修订，独立构造状态跨数字及非 BMP 输入，核对同名类型和运行时别名的差异，出具结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后执行 guard，快进、落地复验、发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-006 r1，outcome: pass，next: 确认 PLAN-005 的落地收据后进入 work T-01。已核对冻结版本与源码范围。实施和正式复审待执行。
- 2026-12-13，stage: work (T-01..T-04)，PLAN-006 r1：
  - T-01：实测 Auto `Str` 提供 `.len()`、`.char_at(i)`、`.to_codepoint()`、`char.from_codepoint(cp).to(Str)`、`.to_upper()`（Unicode `to_uppercase()`）、`.to_lower()`（Unicode `to_lowercase()`）；Node `v25.2.1` 支持 `--experimental-transform-types` 执行含 `const enum State` 的 `string.ts`；针对 `trim_slash`/`sanitize`/`resolve_logger_name` 暴露的 A2R 借用 `Str` 形参降低缺陷，已在兄弟工作树补齐 `auto-lang` commit `2a98ed8b7a221db67d92f51661f2e078f83837af`（`ace-a2x-rust` 含 `dsh_006_str_param_gaps` 全通过，重编 `auto.exe`）。TS 递归字面量类型与函数引用 `===` 身份按设计 §4 记入 `string.toml` `[gaps]`。
  - T-02～T-03：交付零运行时导入的纯 Auto `vendor/cosmokit/src/string.at`（UTF-16 码元队列、`STATE_DELIM`/`STATE_UPPER`/`STATE_LOWER` + `tokenize_utf16`、`capitalize`/`uncapitalize`/`camel_case`/`param_case`/`snake_case`/`camelize`/`hyphenate`/`format_property`/`trim_slash`/`sanitize`）、`string_consumer.at`、`string.spec.at`、`cosmokit-string.ts`、`cosmokit-string-types.ts`、`dsh.lock` `[leaves."006"]`、`string.toml`、`verify.py` `PLAN_SPECS["006"]`（记录 `ts_node_flags` 与 `ts_driver` 命令）及 `tests/test_dsh_006_cosmokit_string.py`。
  - T-04：Win64 A2R `check-source 006` PASS（397 manifests / 9 vendor / 14 symbols）；`compare 006` PASS（4 cases / 4 traces，`first_diff: null`，`type_probe: 0`，`ts_driver: 0`，`bin_sha256=88b391640e123eb8`）；`unittest tests/test_dsh_006_cosmokit_string.py` 7/7 OK（含前瞻删除、尾斜杠全删、类型别名删除三项负对照）；V-05 回归 `compare 003`（5 cases/25 traces）、`compare 004`（1/1 vitest + 5 cases/8 traces）、`compare 005`（4 cases/6 traces）及 001/003/004/005 单测 31/31 OK；已更新 SD-01。
- 2026-12-13，stage: review (T-05)，PLAN-006 r1，reviewed_commit: `bffd98051df9277a36087aa84873cac81ce78626`，outcome: `pass`，blocking_findings: `0`。独立复审重放 `check-source 006`、`compare 006`（`bin_sha256=c0daf7d13b73e9b2`）、`test_dsh_006_cosmokit_string.py` 7/7 OK、`compare 005`，并独立运行跨数字/标点状态保持、非 BMP UTF-16 与 `tsc --strict` 探针，产出 [`docs/reviews/006-dsh-cosmokit-string.md`](../../reviews/006-dsh-cosmokit-string.md)。
- 2026-12-13，stage: merge (T-06)，发布 [`docs/reports/006-dsh-cosmokit-string.md`](../../reports/006-dsh-cosmokit-string.md)，回标 `docs/roadmaps/native-harness.md` 并将本计划归档至 `docs/plans/archived/006-dsh-cosmokit-string.md`。

## 10. 待澄清事项

文本负责人确认码元迭代及大小写映射。通用 Unicode 能力缺失先交标准库；如 Auto 暂时无法表达字面量约束，保留编译消费者差异并按设计 §4 处理。
