# PLAN-001 独立复审报告 · DSH Deque 环形双端队列与首个 Auto 原生对照

> **复审结论**：**`outcome: pass`**（`reviewed_commit: bd2547dcf7d836e8e8a1d029827022219d41dc37`，`plan_revision: 1`，无 S1–S3 阻塞项，仅 2 项 S4 非阻塞提示）。

- **Plan**：[001-dsh-deque.md](../plans/001-dsh-deque.md)（`plan_id: PLAN-001`，`plan_revision: 1`，`status: in-progress`，`current_step: 4 / 6`）
- **复审任务**：T-05（`owner_stage: review`，AC-01～04）
- **Worktree**：`D:/autostack/.wt/musk-001/auto-musk`（分支 `plan-001-dev`）
- **reviewed_commit**：`bd2547dcf7d836e8e8a1d029827022219d41dc37`（`feat(dsh): implement PLAN-001 Deque in pure Auto with RC differential verification`，9 files changed, +2297/-6）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；本地仓 `HEAD` 为较新的 `da0d9842537f4ce472691d53ad9467eaa5a0b0a8`）
- **复审约束遵守**：全部实现、测试、lock/map 与计划文件严格只读；全程使用 `python -B`（工作树内无 `__pycache__`）；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；唯一写入为本复审报告 `docs/reviews/001-dsh-deque.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在 `D:/autostack/.wt/musk-001/auto-musk` 上于本复审会话亲手重放，未修改任何源码或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git -C D:/autostack/.wt/musk-001/auto-musk show --stat bd2547dcf7d836e8e8a1d029827022219d41dc37` | 0 | — | 仅含 9 个对应文件；`HEAD` 确为 `bd2547dc...` |
| `python -B tools/dsh/verify.py check-source 001 --repo D:/github/deepseek-harness` | 0 | 2.74 s | `check-source PASS plan=001 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14` |
| `python -B tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness --keep-rc` | 0 | 44.34 s | `compare PASS plan=001 vitest=7/7 auto_cases=8 traces=79 bin_sha256=0c7c1d74f7e18a35`；`first_diff = null` |
| `python -B -m unittest -v tests/test_dsh_001_deque.py` | 0 | 201.646 s (PS 201.82 s) | `Ran 8 tests in 201.646s — OK`（全部 8 项通过，含 6 项负控） |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-001/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-001\auto-musk 下无任何 reparse point` |

### 工具链与产物哈希记录（来自本次 `source-check.json` / `compare-receipt.json`）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **A2R 代码生成证明（`a2r-proof.json`）**：`schema = auto.plan982.rust.proof/1`，`engine = a2r`，`a2r_dispatches = 1`，`legacy_dispatches = 0`。
- **关键文件 SHA-256**：
  - `packages/util/deque/src/index.at`：`f6d3c1d8a874abb779b4649389adbcf0c25366a3c01772b670ffc468d7d038f4`
  - `packages/util/deque/tests/deque.spec.at`：`2fa5b0aa5c9f102694721302f790013cf830f0a30d8e51bdb2899411b44d6042`
  - 编译产出原生可执行文件 `deque-verify.exe`：`0c7c1d74f7e18a357d9de8ead081309c7a9efa8d4eaf58988394dd21c4234713`

---

## 2. 上游来源与清单真实性核验（DSH RC `9c2670d3`）

直接对照 `D:/github/deepseek-harness` 冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`（独立于本地仓 HEAD `da0d9842`）：

| 对象 | `upstream/dsh.lock` / `index.toml` 声明 | `git -C D:/github/deepseek-harness rev-parse/show 9c2670d3:...` 实测 | 结论 |
|---|---|---|---|
| `LICENSE` | `c1f7a78e89e4e4dc7b86664c3b3c76eb5eee1785` | `c1f7a78e89e4e4dc7b86664c3b3c76eb5eee1785`；本地 `upstream/licenses/dsh-LICENSE` 1065 字节逐字节相等（`exact_bytes_match=True`） | ✅ |
| `pnpm-workspace.yaml` | `02bb4f0fb5a0eefc776c69ef0133e99af7899640` | `02bb4f0fb5a0eefc776c69ef0133e99af7899640` | ✅ |
| `pnpm-lock.yaml` | `9a84d64b213cb37f074294d8f62c69eb789a8c9a` | `9a84d64b213cb37f074294d8f62c69eb789a8c9a` | ✅ |
| `packages/util/deque/package.json` | `5085edca4d883f1af03b69e9b5c6cee50a7dd3c0` | `5085edca4d883f1af03b69e9b5c6cee50a7dd3c0` | ✅ |
| `packages/util/deque/src/index.ts` | `8d117b749980fbc413b4ff1a549cbc920949fd2d` | `8d117b749980fbc413b4ff1a549cbc920949fd2d` | ✅ |
| `packages/util/deque/tests/deque.spec.ts` | `d5852834619f6c86ff8345bef326d2c81db0126f` | `d5852834619f6c86ff8345bef326d2c81db0126f` | ✅ |

- **工作区清单枚举**：`workspace-graph.json` 统计为 **397** 份清单（`packages: 374`、`vendor: 9`、`native: 6`、`apps: 5`、`benchmarks: 1`、`python: 1`、`website: 1`），正确排除根 `package.json` 与 16 份嵌套模板/夹具 `package.json`。
- **依赖边核验**：叶 `001`（`packages/util/deque/src/index.ts`）`static_imports: []`，`manifest_edges.runtime: []`，`@deepseek-ai/cordis` 仅存于 `peerDependencies` 与 `devDependencies`。
- **上游消费方核验**：`git -C D:/github/deepseek-harness grep -n "@deepseek-ai/dsh-deque" 9c2670d3...` 命中 10 个源码消费文件，与 `upstream/maps/packages/util/deque/src/index.toml` 的 `[consumers].upstream_files` 10 项完全一致。
- **RC 隔离与解析核验**：`verify.py compare` 使用 `git archive` 导出 `9c2670d3` 到工作树外临时目录，并断言 `tsconfig.base.json` 的 `paths["@deepseek-ai/dsh-deque"] == ["./packages/util/deque/src"]`（直接解析 RC 源码而非预构建 `lib/`），确保测试跑在冻结 RC 而非 DSH `HEAD`。

---

## 3. AC-01～04 与 V-01～04 逐项核验表

| 判据 | 要求摘要 | 实测证据 | 结论 |
|---|---|---|---|
| **AC-01 / V-01** | 固定来源可验证；397 清单（含 vendor 9）；4 项首批叶子校验；alpha、错 blob、删符号、子进程失败均非零退出并指出原因 | `check-source` 通过（397 清单、vendor 9、14 符号）；`unittest` 中 `test_v01_negative_wrong_commit_alpha_rejected`（`wrong upstream commit`）、`test_v01_negative_tampered_blob_rejected`（`blob mismatch`）、`test_v01_negative_deleted_symbol_rejected`（`push_front`）、`test_v01_negative_failing_subprocess_rejected`（`failed`）全部具名失败 | ✅ |
| **AC-02 / V-02** | 原测 7 项在 RC 隔离副本全过；Auto 与 TS 逐项对应覆盖 FIFO、头插、未扩容回绕、扩缩容、弹出清引用、clear 复用、`undefined` 元素 | RC `vitest-report.json` 显示 7/7 `passed`（0 failed, 0 pending）；`compare` 输出 8 个用例（7 项原测对应 + `test_v03_nonzero_head_growth`）共 **79** 个 `TRACE\|` 步骤，`ts-traces.jsonl` 与 `auto-traces.jsonl` 逐行完全一致（`first_diff: null`） | ✅ |
| **AC-03 / V-03** | 尾插 0…31、弹 23 个达 `count=9, cap=32`；再弹 1 次达 `count=8, cap=16` 留 24…31；追加到 127 弹空；非零 `head` 满容增长；逐步对照槽位、`head` 与容量 | `test_04_wrap_grow_shrink_boundary` step 5 实测 `popFront@23 -> size=9, head=23, cap=32`；step 6 实测 `popFront@24 -> size=8, head=0, cap=16, order=[24..31]`；step 9–13 扩至 `cap=128` 后排空至 `size=0, head=0, cap=16`；`test_v03_nonzero_head_growth` 实测 `head=6, size=16` 满容回绕后 `pushBack(22)` 线性重排为 `head=0, cap=32` | ✅ |
| **AC-03 / V-04** | 不同但内容相等对象身份分离、弹首清槽、留存第二个；`clear` 前后存储身份检查；`int`/`dynamic`/`?int` 三种泛型实例；故意保留引用与 `<` 阈值变体触发失败 | `t02_equal_content_trace` 与 `test_05_release_removed_ref` 使用 `{ "tag": 1 }` 的不同 `dynamic` 实例（`Rc::ptr_eq`），实测首弹返回 `obj#1` 并清旧槽、次弹返回 `obj#0`；`test_06_clear_and_reuse` 验证 `grown_buf.same_ref(d.buffer) == false` 与 `cap == 16`；`test_07_explicit_undefined` 验证 `Deque<?int>` 对 `Some(None)` 与空 `None` 的区分；`unittest` 两项负控 `test_v04_negative_retained_reference_variant_fails` 与 `test_v04_negative_strict_lt_compact_variant_fails` 均按预期失败 | ✅ |
| **AC-04** | 独立复审核实源码、映射、原测归属和负控，确认无未解释简化或手写 Rust/线性表替代 | 见第 4 节源码与生成 Rust 审计；14 个符号、11 条分支、7 项原测与 10 个消费方全部入 `index.toml`；4 条语言表达差异均有可验证理由且 `open_gaps = []` | ✅ |

---

## 4. Auto 源码与生成 Rust 代码审计

### 4.1 `packages/util/deque/src/index.at` 环形存储实现审计

- **数据布局**：`pub const MIN_CAPACITY int = 16`；`pub type Deque<T>` 持有 `buffer List<?T>`、`head int`、`count int`，初始分配 16 个 `None` 槽位。
- **O(1) 环形索引**：
  - `push_back`：先 `self.ensure_capacity()`，计算 `tail = .head + .count`（`if tail >= len { tail = tail - len }`），`buffer.set(tail, Some(value))`，`.count = .count + 1`。
  - `push_front`：先 `self.ensure_capacity()`，`if .head == 0 { .head = len - 1 } else { .head = .head - 1 }`，`buffer.set(.head, Some(value))`，`.count = .count + 1`。
  - `pop_front`：`.count == 0` 直接返回 `None`（不改 `.head`、不调 `compact`）；非空时先 `.buffer.get(idx).clone()`，再 `.buffer.set(idx, None)` 立即清槽，`.head` 单步前移并在等于 `.buffer.len()` 时回绕归 0，`.count = .count - 1`，最后调用 `self.compact()`。**无任何整表前移**。
- **扩缩容与清零策略**：
  - `ensure_capacity`：仅当 `.count == .buffer.len()` 时按 `2x` 扩容。
  - `compact`：`.count == 0` 时仅将 `.head = 0`；否则在 `cap > MIN_CAPACITY && .count <= cap / 4` 时按 `max(MIN_CAPACITY, cap / 2)` 缩容（精确命中 32→16 的 9→8 边界）。
  - `resize`：分配 `capacity` 个 `None` 槽位的新 `List<?T>`，按逻辑顺序 `[0..count)` 从 `.head` 回绕复制到连续下标，重设 `.buffer = next`、`.head = 0`。
  - `clear`：分配全新 16 槽（`MIN_CAPACITY`）`List<?T>` 并全部填 `None`，替换 `.buffer` 且重设 `.head = 0, .count = 0`，释放旧容量存储并保持可复用与新旧缓冲区身份可分。

### 4.2 `packages/util/deque/tests/deque.spec.at` 审计

- 文件首两行直接 `use deque.Deque` 与 `use deque.MIN_CAPACITY`，测试代码未包含任何重复的队列实现逻辑。
- 三种泛型单态化实例均有覆盖：`Deque<int>`（用例 1–4 及 V-03）、`Deque<dynamic>`（T-02、用例 5–6）、`Deque<?int>`（用例 7）。

### 4.3 生成 Rust 代码（`generated.rs` 与 `a2x_runtime.rs`）审计

直接检查 `--keep-rc` 保留的临时构建目录中的 `rust/src/generated.rs`（2533 行）与 `rust/src/a2x_runtime.rs`（3403 行）：
- **零 `VecDeque` 与零手写 FFI**：全文件未出现 `VecDeque` 或任何自定义 Rust 队列替换；三个泛型实例经 A2R 单态化为 `RecT3_appm5_deque_Deque_int`、`RecT3_appm5_deque_Deque_dynamic`、`RecT3_appm5_deque_Deque_opt_int`，底层均使用 `A2xList<A2xvOption*>`。
- **操作映射真实等价**：`push_back` / `push_front` / `pop_front` / `clear` / `ensure_capacity` / `compact` / `resize` 均直接翻译为 `a2x_coll_list_borrow_elem`、`a2x_coll_list_set` 与标量索引算术，无 `insert(0, ...)` / `remove(0)` 等线性移动。
- **对象与缓冲区身份机制**：
  - `dynamic == dynamic` 在 `a2x_runtime.rs:841-842` 编译为 `std::rc::Rc::ptr_eq(x, y)`，保证不同但内容相等的对象在 `Deque<dynamic>` 中保持引用身份区分。
  - `grown_buf.same_ref(d.buffer)` 在 `generated.rs:1622` 编译为 `a2x_coll_list_same_ref(&l7_grown_buf, &(l1_d.f_buffer))`（`a2x_runtime.rs:556` 验证指针非空且相等），真实观测 `clear()` 前后底层存储身份切换；`A2xList` 的 `Drop` 实现（`a2x_runtime.rs:410`）通过原子引用计数正确回收被替换的旧缓冲区。

---

## 5. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 文档前置引用 | `docs/designs/014-native-harness.md:36` 已包含链接 `[交付报告](../reports/001-dsh-deque.md)`，该报告文件按计划在 T-06 创建，当前工作树中尚未生成 | T-06 合入阶段务必按该路径生成 `docs/reports/001-dsh-deque.md`，并同步更新 `docs/roadmaps/native-harness.md` 的状态列 |
| F-2 | S4（非阻塞） | 语义/可见性说明 | `Deque` 的 `buffer`、`head`、`count` 因 Auto 暂缺 record 字段级 `private` 关键字而在类型上可读（`index.toml` 已如实登记约束）；另外 `clear()` 依据上游实现将新容量重设为 `MIN_CAPACITY=16` 而非保留扩容后的旧容量（如 64→16） | 保持现状即可；后续若 Auto 支持字段私有性可再收窄并在映射中同步记录 |

---

## 6. 交接建议

PLAN-001 在 `bd2547dcf7d836e8e8a1d029827022219d41dc37` 上通过全部 T-05 独立复审项，**`outcome: pass`**。建议调度进入 **T-06（合入阶段）**：核实 `wt-guard.ps1`、rebase 到最新 `main`、快进合回、在主检出落地复验、生成 `docs/reports/001-dsh-deque.md`、更新计划与路线状态并归档至 `docs/plans/archived/001-dsh-deque.md` 后清理 worktree。
