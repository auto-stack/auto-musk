# PLAN-001 交付报告 · DSH Deque 环形双端队列与首个 Auto 原生对照

> 2026-12-13。[归档 Plan](../plans/archived/001-dsh-deque.md) · [独立复审](../reviews/001-dsh-deque.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/packages/util/deque/src/index.toml)

## 交付范围

- **纯 Auto 原生环形双端队列**：`packages/util/deque/src/index.at`（`Deque<T>` 与 `MIN_CAPACITY = 16`），以 `buffer`、`head`、`count` 实现环形存储、回绕下标、即时清槽（`pop_front` / `clear` 置 `None`）、翻倍扩容与四分之一缩容（`_size * 4 <= cap && cap > MIN_CAPACITY`，准确满足 `9 -> 8` 边界），全程 **零手写 Rust/FFI 代码**、零 `VecDeque`、零线性搬移。
- **Auto 原生测试**：`packages/util/deque/tests/deque.spec.at`，直接导入 `deque.Deque` 与 `deque.MIN_CAPACITY`（不复制任何队列实现），覆盖 RC 全部 7 项 `deque.spec.ts` 用例、等值不同对象引用身份探针、`9 -> 8` 与非零 `head` 扩容边界、以及 `Deque<int>` / `Deque<dynamic>` / `Deque<?int>`（含 `nil` / `Some(None)` 区分），输出 79 步确定性 `TRACE|{...}` 事件流。
- **冻结上游锁与来源证明**：
  - `upstream/licenses/dsh-LICENSE`：逐字节拷贝自冻结基线 `9c2670d3` `LICENSE`（blob `c1f7a78e89e4e4dc7b86664c3b3c76eb5eee1785`）。
  - `upstream/dsh.lock`：锚定 `D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）、`pnpm-workspace.yaml`（`02bb4f0fb5a0eefc776c69ef0133e99af7899640`）、`pnpm-lock.yaml`（`9a84d64b213cb37f074294d8f62c69eb789a8c9a`）、`expected_total_manifests = 397`、`expected_vendor_manifests = 9`，以及首轮 R1 四叶包（001–004）精确 blob 校验和。
  - `upstream/maps/packages/util/deque/src/index.toml`：14 项符号映射、11 条实现分支、7 项原测对照、10 处上游消费点与公开字段差异说明（`rust_ffi = false`, `open_gaps = []`）。
- **可复用双端对照入口与套件**：
  - `tools/dsh/verify.py`：`check-source`（清单数、静态导入与依赖边界分类、TS/Auto 符号核验）与 `compare`（隔离提取 RC `9c2670d3` `git archive`、`tsconfig.base.json` 映射检查、`pnpm --frozen-lockfile --ignore-scripts` 原测跑通、TS 轨迹驱动、Auto A2R 编译与代码生成审计、79 步逐事件差分）。
  - `tests/test_dsh_001_deque.py`：8 项自动化测试（`V-01` 正例 + 4 项来源/标签/篡改/缺符号负控、`V-02/V-03` 全量差分、`V-04` 清槽缺失与严格 `<` 缩容负控）。
- **设计记录**：更新 `docs/designs/014-native-harness.md` §2.1（`SD-01`）。

## 上游语言与标准库补齐（auto-lang）

按用户约定与设计 014 §4，优先在上游 `D:/autostack/auto-lang` 补齐能力缺口后重编 `auto.exe`，不在 `auto-musk` 堆叠 Rust 绕过代码：

- `D:/autostack/auto-lang`（合入主干 `5c6a029fdc`）：修复 `verify.rs` 三处 `ordinary_auto: false` 误报（`E0063`）、`agg_lower.rs` 重复 `ListSameRef` arm、`packages.rs` 泛型枚举 `template_identity` 回退、`project.rs` `ExprKind::GenericType` 泛型构造解析、`schema/*.atom` `expr.list_same_ref` 与 `a2x-rust/src/lower_coll.rs` `List` 字段引用别名（`a2x_coll_list_alias`），并新增端到端测试 `crates/auto-lang-ace-host/tests/dsh_001_deque_gaps.rs`。
- 编译工具链：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`AUTO_ACE_RUST=ace`，`a2r_dispatches = 1, legacy_dispatches = 0`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，`node v25.2.1`，`pnpm 11.6.0`。

## 提交记录（`plan-001-dev`）

| 提交 | 内容 |
|---|---|
| `bd2547d` | 实现纯 Auto `Deque<T>`、`deque.spec.at`、`upstream/` 锁与映射、`tools/dsh/verify.py`、`tests/test_dsh_001_deque.py`、SD-01 与 Plan 进度（9 files, +2297/-6） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/001-dsh-deque.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/001-dsh-deque.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 冻结基线、清单分类与许可对齐 | 达成 | `check-source 001` 验证 `9c2670d3`、`397` 份清单（`9` 份 vendor）、blob 一致、leaf `001` 无运行时依赖；`dsh-LICENSE` 与 RC 逐字节相同；`V-01` 四项负控全部具名拦截 |
| AC-02 纯 Auto 环形实现与 7 项原测全覆盖 | 达成 | `deque.spec.ts` 在隔离 RC 下 `vitest=7/7`；`deque.spec.at` 覆盖全部 7 项 + 对象引用/边界/泛型可空，8 组用例 79 步轨迹 `first_diff=null`；审阅生成 `generated.rs` 确认无 `VecDeque` 与线性搬移 |
| AC-03 语义边界与负控拦截 | 达成 | `V-04` 两位负控（不置 `nil` 与 `<` 替代 `<=` 缩容）均被逐项检出；`9 -> 8` 缩容、非零 `head` 扩容、`clear()` 重置为 `MIN_CAPACITY=16`、同值异引与 `Some(None)` vs `None` 全部实证通过 |
| AC-04 独立复审、线性合回与落地复验 | 达成 | 独立复审 `T-05`（`reviewed_commit: bd2547d`）`outcome: pass`，0 阻塞项；rebase + `wt-guard` + `--ff-only` 落地主干后全量重跑 §6 与 8 项单元测试全部通过 |

## 实测命令

独立复审（`bd2547d`）及主干落地（`main`）均完整运行以下三项检查并全部通过：

1. `python -B tools/dsh/verify.py check-source 001 --repo D:/github/deepseek-harness` -> `check-source PASS plan=001 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14`
2. `python -B tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness` -> `compare PASS plan=001 vitest=7/7 auto_cases=8 traces=79`（`a2r` 单派发、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_001_deque.py` -> `Ran 8 tests ... OK`（含正例与全部 6 项负控）
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-001/auto-musk` -> `wt-guard: clean`
