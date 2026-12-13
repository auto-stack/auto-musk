---
plan_id: PLAN-008
status: archived
feature_name: CosmoKit · types.ts 的类型判定与 Binary
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-14
plan_revision: 1
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-008 · types.ts 的类型判定与 Binary

## 0. 变更摘要

R2-A · 先交付 types.ts 从 GlobalConstructorNames 到 arrayBufferToHex 的连续范围，保留运行时判定、缓冲区身份和两条编解码路径。

## 1. 目标

- AC-01 两种重载、标签与二进制准入可区分。
- AC-02 缓冲区身份、切片和两条编解码路径均对齐。
- AC-03 别名与消费方验证通过，分段覆盖可追踪。

## 2. 架构方案

构造器名称和实际值 → 类型谓词 → buffer/view 准入 → 可见字节范围 → 编码或解码 → 真实消费者。符号、算法分支和行为均以固定 RC 为准。TS 用于对照，产品逻辑使用 Auto。

## 3. 技术栈

Windows x64 首验，Auto 原生 A2R、Node/TypeScript、Python 3.11+。复用 `tools/dsh/verify.py` 的 PlanSpec、check_source、compare 与 `TRACE|` 轨迹，沿用 `upstream/dsh.lock` 和 `upstream/licenses/cosmokit-LICENSE`。记录实际工具链版本、模块清单和编译产物哈希。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [R2-A 路线](../../roadmaps/native-harness.md#r2-a) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/types.ts)

- 基线为 auto-musk `1d6b48c`。调度前置为 005 的值表示、006 的 TS 变换入口，排在 007 后。实施前核对前置提交、实际 Auto API 和验证器变化。
- DSH `dsh-v0.2.2-rc.5`，源文件 `vendor/cosmokit/src/types.ts`，Git blob `0aab4420c16776750ae4c5891ec3d6c3a1a8231b`。
- types.ts 顶层导入 misc.isNullable 与 volatile.isVolatile，后半由 009 接续。vendor/schemastery/src/index.ts:625–632 消费 Binary.isSource、fromSource、fromBase64、fromHex。现有 JsVal 缺少独立缓冲区和视图的完整语义。

用户授权本轮制定计划。后续实施限本仓目标模块、必要的共享值表示、验证入口、测试、锁、映射与文档。按路线串行修改共用文件。通用能力缺口按设计 §4 记录最小源、预期、实测、归属及解除条件，外部仓另行立项。

## 5. 详细设计

1. 映射 GlobalConstructorNames、is 的两种重载和返回谓词。一个参数创建可复用闭包，第二参数显式 undefined 必须立即判定。复刻 instanceof 或 Object.prototype.toString 标签回退，覆盖普通值、跨 realm 值和 Symbol.toStringTag。

2. 逐项对应 isArrayBufferLike、isArrayBufferSource、Binary.Source<T>、is、isSource、fromSource。完整 ArrayBuffer 或 SharedArrayBuffer 保持身份；视图只复制 byteOffset 到 byteOffset+byteLength，结果独立。保留原始对象和复制件的种类与别名关系。

3. 映射 toBase64、fromBase64、toHex、fromHex 及 base64ToArrayBuffer、arrayBufferToBase64、hexToArrayBuffer、arrayBufferToHex。Node Buffer 存在与不可用分开验证。无 Buffer 时 fromBase64 返回 Uint8Array，fromHex 先去奇数尾再逐对 parseInt 转 Uint8；保留两种路径的错误、截断与空输出。

4. 008 拥有 types.at 与 types.toml 第一部分，按 plan_id 标注分段和已覆盖符号。009 继续同文件。锁内两个记录共享同一源 blob，探针、测试和覆盖集合按计划隔离，禁止把整个文件提前标为完成。

### 落点和证据

- 新增 `vendor/cosmokit/src/types.at`，建立 `upstream/maps/vendor/cosmokit/src/types.toml`。逐项登记公开与私有符号、分支、测试、消费者及剩余缺口。
- 注册 `PLAN_SPECS["008"]` 和锁条目，绑定源、探针、依赖与许可。新增 `tools/dsh/probes/cosmokit-binary.ts` 和对应的 `cosmokit-binary-types.ts`，分别验证运行时与类型使用。由隔离 RC 真正导入原始模块。
- 新增 `vendor/cosmokit/tests/binary.spec.at` 与 `tests/test_dsh_008_cosmokit_binary.py`。按实际模块登记 extra_auto_modules，消费者必须调用产品函数。变体在独立临时副本运行。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 types.ts 从待移植更新为本片实际覆盖范围，写明差异与能力缺口（AC-01～03）。交付时在 R2-A 路线本行链接报告、复审和归档计划，另核对下游前置。

## 6. 测试设计

T-02～03 接通以下新编号。命令均在专用工作树根执行，测试依赖、RC 副本和临时产物置于树外。以下为计划验收，尚未执行 Auto 实现。

```powershell
python -B tools/dsh/verify.py check-source 008 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 008 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_008_cosmokit_binary.py
```

- V-01 对 is('Date') 返回的谓词、is('Date',undefined)、跨上下文 Date、伪标签与非构造器类型负例做双端编译和运行比较。is(view) 的 Binary 版本为 false，isSource(view) 为 true。
- V-02 从 ff 01 02 fe 取偏移 1 长 2 的视图，输出 0102 与 AQI=。修改底层后复制件保持原字节，直接传原缓冲区仍返回原引用。另测零长度、非零偏移 DataView、SharedArrayBuffer 和普通数组拒绝。
- V-03 隔离运行 Buffer 可用和不可用两种环境，记录结果类型及字节。ff1z22 在 Node 得 ff，回退得 ff0122。AQI= 的 fromBase64 分别得 ArrayBuffer 与 Uint8Array。另测奇数尾、非法 base64、空值和 0…255 全范围往返。
- V-04 从独立消费文件走 Schemastery 的准入/编码分派，核对四个别名。把视图错误扩大到整块、把两个错误分支统一、把单参数判定改成值为空即返回闭包的变体均须失败。

- V-05 回归编号 003、004、005、006、007。逐号替换上面的 compare 参数，运行受影响的 test_dsh 单测。要求真实 TS 与 Auto 进程成功、轨迹非空、用例名与数量匹配、first_diff 为空、A2R 派发且旧路径零派发。缺工具、必测跳过、来源不符或变体未被捕获均保留待验。上游原测和新增探针分列。

## 7. 验收标准

- AC-01 两种重载、标签与二进制准入可区分（V-01）。
- AC-02 缓冲区身份、切片和两条编解码路径均对齐（V-02、V-03）。
- AC-03 别名与消费方验证通过，分段覆盖可追踪（V-03、V-04）。
- AC-04 工作负责人完成 V-05、SD-01 和全部用例去向记录。独立复审重放 V-01～05 并比较上游控制流，合入负责人复核落地代码与证据身份。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-008/auto-musk`，分支 `plan-008-dev`。按 T 编号登记任务。Flash 指 DeepSeek Flash，仅在样例和期望冻结后派工。

- [x] T-01 核心负责人，前置 005 的值表示、006 的 TS 变换入口，排在 007 后。核验字节容器、切片、共享引用、闭包和类型标签能力；验证两种 Buffer 环境能在隔离进程重放。在 §9 写入实测、决策或阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。按 §5 建立映射、锁条目和探针，保存 V-01～04 的原始参照与失败输入（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。在 types.at 实现判定、Binary 和别名，保持 Auto 端无 Node 运行依赖并登记分段映射。跑通新编号与 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 执行回归并整理，核心负责人核签，前置 T-03。跑 V-05，补齐 SD-01、来源和首差异证据（owner_stage: work，AC-04）。
- [x] T-05 独立复审，前置 T-04。绑定提交和计划修订，独立构造非零偏移共享视图、跨上下文对象和异常字节，复查错误类别与结果容器类型，出具结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后执行 guard，快进、落地复验、发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-008 r1，outcome: pass，next: 确认 PLAN-007 的落地收据后进入 work T-01。已核对冻结版本与源码范围。实施和正式复审待执行。
- 2026-12-14，stage: work (T-01～T-04 完成)，准备提交至 T-05 独立复审：
  - 上游语言缺口闭环：于 `D:/autostack/auto-lang` `35384d801107f9e03797cfd821ad77ee62495df4` 修复 `lower_coll.rs` `CreateClosure` `CaptureMode::Move` 捕获 `Str` 与 `CallClosure` 字面量/视图提升并重建 `auto.exe`；新增单测 `crates/a2x-rust/tests/dsh_008_closure_move_str.rs` 通过，`cargo test -p ace-a2x-rust` 退出 0。
  - 值模型与关键字处理：于 `vendor/cosmokit/src/misc.at` 扩充 `OBJ_ARRAY_BUFFER`..`OBJ_URL`、`sym_to_string_tag()` 与视图切片；`types.at` 内因 `is` 为 Auto 保留字映射为 `is_type` / `Binary.is_binary`。实测并修正 `is('Boolean', false)`/`is('Number', 0)`/`is('String', '')` 与 `fromHex` 无 `Buffer` 回退返回 `ArrayBuffer` 语义。
  - 双端与回归验证：`check-source 008` PASS（`manifests=397 vendor=9 symbols=14`），`compare 008` PASS（`auto_cases=4 traces=4`，`type_probe=0`，`first_diff=None`），`unittest tests/test_dsh_008_cosmokit_binary.py` 7/7 OK（含 3 项 V-04 必测变体）；`003`～`007` `check-source` 与 `compare` 全部 PASS。
- 2026-12-14，stage: review (T-05 通过)，`reviewed_commit: 9c4dd37070565e3103537415216eda0bfaca158a`，`outcome: pass`，`blocking_findings: 0`（详参 [复审报告](../../reviews/008-dsh-cosmokit-binary.md)）。
- 2026-12-14，stage: merge (T-06)，发布 [交付报告](../../reports/008-dsh-cosmokit-binary.md)、回标路线 `PLAN-008` 已完成并归档至 `docs/plans/archived/008-dsh-cosmokit-binary.md`。

## 10. 待澄清事项

二进制模块负责人先核对 Auto 标准库的缓冲区、编码、切片和类型能力。缺少某条执行路径时保留该分支待验，禁止用预生成编码数据替代真实转换。
