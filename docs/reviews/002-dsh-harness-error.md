---
plan_id: PLAN-002
plan_revision: 1
stage: review
task_id: T-05
reviewed_commit: 18543972ae0067c3562610f88f4ed2958dbb7620
reviewed_sha: 18543972ae0067c3562610f88f4ed2958dbb7620
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
---

# PLAN-002 独立复审报告 · HarnessError 错误基类、派生身份与因果链

> **复审结论**：**`outcome: pass`**（`reviewed_commit: 18543972ae0067c3562610f88f4ed2958dbb7620`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 2 项 S4 非阻塞提示）。

- **Plan**：[002-dsh-harness-error.md](../plans/002-dsh-harness-error.md)（`plan_id: PLAN-002`，`plan_revision: 1`，`status: in-progress`，`current_step: 4 / 6`）
- **复审任务**：T-05（`owner_stage: review`，AC-01～04）
- **Worktree**：`D:/autostack/.wt/musk-002/auto-musk`（分支 `plan-002-dev`）
- **reviewed_commit / reviewed_sha**：`18543972ae0067c3562610f88f4ed2958dbb7620`（`feat(error): implement pure Auto HarnessError and differential verification (PLAN-002)`，9 files changed, +1328/-18）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审约束遵守**：全部源码、测试、`upstream/dsh.lock`、`upstream/maps/**`、`tools/dsh/verify.py`、`docs/designs/**` 与 `docs/plans/002-dsh-harness-error.md` 严格只读；全程使用 `python -B`（工作树内无 `__pycache__`）；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；唯一仓内写入为本复审报告 `docs/reviews/002-dsh-harness-error.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在 `D:/autostack/.wt/musk-002/auto-musk` 上于本复审会话独立重放，未修改任何源码或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git -C D:/autostack/.wt/musk-002/auto-musk rev-parse HEAD` & `git show --stat 18543972ae0067c3562610f88f4ed2958dbb7620` | 0 | — | `HEAD` 确为 `18543972ae0067c3562610f88f4ed2958dbb7620`；仅含 9 个对应文件（+1328/-18） |
| `python -B tools/dsh/verify.py check-source 002 --repo D:/github/deepseek-harness` | 0 | — | `check-source PASS plan=002 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9` |
| `python -B tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness --keep-rc` | 0 | ~55 s（含 guard + check-source） | `compare PASS plan=002 vitest=2/2 auto_cases=5 traces=16 bin_sha256=371c00d74395d5e8`；`first_diff: null` |
| `python -B -m unittest -v tests/test_dsh_002_error.py` | 0 | 245.306 s | `Ran 9 tests in 245.306s — OK`（全部 9 项通过，含只读合法/非法探针与 6 项负控） |
| `python -B -m unittest -v tests/test_dsh_001_deque.py` | 0 | 127.706 s | `Ran 8 tests in 127.706s — OK`（PLAN-001 回归全过） |
| 独立第 3 派生错误类型探针（OS 临时目录 `dsh002-3rd-probe-*`，`RateLimitError as HarnessErrorLike`） | 0 | — | `PROBE_OK\|route:rate_limit\|true:true:RateLimitError:too many requests\|route:quota\|true:true:RateLimitError:quota soft cap\|RateLimitError:RATE_LIMIT`（`value:0`，A2R + `rustc` 编译运行全过，临时目录已清理） |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-002/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-002\auto-musk 下无任何 reparse point` |

### 工具链与产物哈希记录（来自本次 `source-check.json` / `compare-receipt.json`）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **A2R 代码生成证明（`a2r-proof.json`）**：`schema = auto.plan982.rust.proof/1`，`engine = a2r`，`a2r_dispatches = 1`，`legacy_dispatches = 0`。
- **关键文件 SHA-256**：
  - `packages/util/error/src/index.at`：`d431dcfb2e375b307d9826ffabbd960a41c4d0a0dcb2e0cf87906ff6786df8ed`
  - `packages/util/error/tests/error.spec.at`：`2901a7b81c0fcac048d4c69ea9c38a40f9ca13dafb27445c7488cd03f2c37393`
  - 编译产出原生可执行文件 `error-verify.exe`：`371c00d74395d5e87798bd9cf21f89e93ab24aa3542fce24c3841f2c3e2e09b8`

---

## 2. 上游来源与清单真实性核验（DSH RC `9c2670d3`）

直接对照 `D:/github/deepseek-harness` 冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`：

| 对象 | `upstream/dsh.lock` / `index.toml` 声明 | `git -C D:/github/deepseek-harness rev-parse/show 9c2670d3:...` 实测 | 结论 |
|---|---|---|---|
| `LICENSE` | `c1f7a78e89e4e4dc7b86664c3b3c76eb5eee1785` | `c1f7a78e89e4e4dc7b86664c3b3c76eb5eee1785`；本地 `upstream/licenses/dsh-LICENSE` 1065 字节与上游一致（`exact_match=True`） | ✅ |
| `pnpm-workspace.yaml` | `02bb4f0fb5a0eefc776c69ef0133e99af8799640` | `02bb4f0fb5a0eefc776c69ef0133e99af8799640` | ✅ |
| `pnpm-lock.yaml` | `9a84d64b213cb37f074294d8f62c69eb789a8c9a` | `9a84d64b213cb37f074294d8f62c69eb789a8c9a` | ✅ |
| `packages/util/error/package.json` | `03487c35ca7ea8820a143708ef9b8c2bc15c5ef4` | `03487c35ca7ea8820a143708ef9b8c2bc15c5ef4` | ✅ |
| `packages/util/error/src/index.ts` | `dac2a1b412ef58c201fe107b6a08514f53be4ac7` | `dac2a1b412ef58c201fe107b6a08514f53be4ac7` | ✅ |
| `packages/util/error/tests/error.spec.ts` | `2012fbc596622d6f48856327603f086c51ab1e9c` | `2012fbc596622d6f48856327603f086c51ab1e9c` | ✅ |

- **工作区清单枚举**：`workspace-graph.json` 统计为 **397** 份清单（`packages: 374`、`vendor: 9`、`native: 6`、`apps: 5`、`benchmarks: 1`、`python: 1`、`website: 1`），正确排除根 `package.json` 与 17 份嵌套模板/夹具/快照清单。
- **依赖边核验**：叶 `002`（`packages/util/error/src/index.ts`）`static_imports: []`，`manifest_edges.runtime: []`，`@deepseek-ai/cordis` 仅存于 `peerDependencies` 与 `devDependencies`。
- **上游消费方核验**：`git -C D:/github/deepseek-harness grep -l "@deepseek-ai/dsh-error" 9c2670d3... -- "packages/**/src/*.ts"` 命中 12 个真实消费源码文件（另有 `packages/util/error/src/index.ts` 自身 `@module` 注释及 `packages/workflow/workflow-ptc/src/guest-source.ts` 打包字符串），与 `upstream/maps/packages/util/error/src/index.toml` 的 `[consumers].upstream_files` 12 项完全一致。
- **RC 隔离与解析核验**：`verify.py compare` 使用 `git archive` 导出 `9c2670d3` 到工作树外临时目录，断言 `tsconfig.base.json` 的 `paths["@deepseek-ai/dsh-error"] == ["./packages/util/error/src"]`，在冻结 RC 副本中执行 `pnpm install --frozen-lockfile --ignore-scripts --filter @deepseek-ai/dsh-error...` 并通过 `vitest` 运行原测 2/2 `passed`。

---

## 3. AC-01～04 与 V-01～04 逐项核验表

| 判据 | 要求摘要 | 实测证据 | 结论 |
|---|---|---|---|
| **AC-01 / V-01** | 2 项上游原测逐项通过且来源固定；`SampleError('operation failed', 'SAMPLE_FAILED', { cause })` 验证两种基类判断、`name`、`code`、`message` 与 `cause` 引用身份；错 commit、篡改 blob、删符号均拒绝 | `check-source` 通过（397 清单、vendor 9、9 符号）；RC `vitest-report.json` 显示 2/2 `passed`；`run_case_1` 与 `TS_ERROR_DRIVER` Case 1 对齐 `is_error=true`、`is_harness=true`、`name="SampleError"`、`code="SAMPLE_FAILED"`、`message="operation failed"`、`cause="obj#0"`；`unittest` 中 `test_v01_negative_wrong_commit_alpha_rejected`、`test_v01_negative_tampered_blob_rejected`、`test_v01_negative_deleted_symbol_rejected` 全过 | ✅ |
| **AC-02 / V-02** | 直接构造 `HarnessError('failed', 'FAILED')` 对照 `name`；引入未硬编码第 2 种派生类型 `QuotaError`；保留空串与大小写；消费者仅按 `code` 分派，不解析 `message`、不硬编码派生类名 | `run_case_2` 实测 `HarnessError('failed','FAILED')` 产生 `name="HarnessError"`，且 `HarnessError('','')` 与 `HarnessError('Failed','rate_limit')` 保留空串与大小写；`run_case_3` 中 `QuotaError` 与 `SampleError` 在相同消息不同 `code`、不同消息相同 `code` 下由 `reexport_consumer.route_by_code` 严格按 `code` 分派；`compare` 5 用例 **16** 步轨迹逐行一致（`first_diff: null`） | ✅ |
| **AC-02 / V-03** | 依次验证未提供 `options`、空 `options`、显式 `undefined`、`null`、`0`、共享对象及两级错误链；比较存在位、值与引用标签；重读与重导出后仍指向同一对象 | `run_case_4` 7 步实测对齐 TS：`omitted_options` 与 `empty_options`（`has_cause=false, cause="absent"`）、`cause_undefined`（`has_cause=true, cause="undefined"`）、`cause_null`（`has_cause=true, cause="null"`）、`cause_zero`（`has_cause=true, cause="int:0"`）、`cause_shared_object`（`reread=obj#14, reexp=obj#14, other=obj#15`）、`chain_outer_to_inner_to_root`（`outer=obj#19 -> inner=obj#18 -> root=obj#17`，`inner_code=INNER_ERR`, `root_msg=root failure`）；`run_case_5` 验证重导出路径 `ReHarnessError` 与 `direct` 句柄/cause 身份一致 | ✅ |
| **AC-03 / V-04** | 跨模块重导出与 `readonly code` 合法读取 + 编译期写入拒绝；将派生名硬编码为基类名、cause 字符串化、交换构造参数等变体均被对照捕获 | `test_v04_readonly_code_legal_read_and_compile_time_write_rejection` 验证跨模块与重导出合法读取编译退出码 0，赋值 `e.code = "MUTATED"` 编译失败并精确报 `source.immutable-field`；3 项负控 `test_v04_negative_derived_name_hardcoded_fails`、`test_v04_negative_cause_stringified_fails`、`test_v04_negative_swapped_constructor_params_fails` 均按预期被对照捕获失败 | ✅ |
| **AC-04 + T-05** | 独立复审核实源码、映射、原测归属和负控，确认无未解释简化或手写 Rust 替代；**独立增添第 3 种派生类型经共享接口读取并验证** | 见第 4、5 节；`packages/util/error/src/index.at` 为 100% 纯 Auto，零 `use.rs` / `extern "C"`；独立临时包新增 `RateLimitError as HarnessErrorLike` 经 `route_by_code`、`inspect_as_generic_error` 与 3 级错误链实测通过 | ✅ |

---

## 4. Auto 源码与生成 Rust 代码审计

### 4.1 `packages/util/error/src/index.at` 与 `tests/reexport_consumer.at` 审计

- **规格与只读边界**：
  - `pub spec ErrorLike`（8 个方法：`name`、`message`、`has_cause`、`cause_kind`、`cause`、`is_error`、`is_harness_error`、`as_cause`）与子规格 `pub spec HarnessErrorLike: ErrorLike`（追加 `code`、`as_harness_error`）将通用错误视角与 Harness 错误视角解耦。
  - `pub type HarnessError as HarnessErrorLike` 将 `code` 标注为 `#[readonly] pub code Str`，在保持跨模块/重导出直读的同时由编译器强制禁止构造后写操作。
  - 构造器严格保序：`HarnessError.new(message, code, options)`（与 `new_simple(message, code)`）将 `name` 固定为 `"HarnessError"`；`HarnessError.derived(type_name, message, code, options)` 将 `name` 设为传入的 `type_name`，`index.at` 源码中**未硬编码任何派生子类名称**。
- **`ErrorOptions` 与 8 种 `CAUSE_*` 状态编码**：
  - 定义 `CAUSE_ABSENT(0)`、`CAUSE_UNDEFINED(1)`、`CAUSE_NULL(2)`、`CAUSE_INT(3)`、`CAUSE_STR(4)`、`CAUSE_BOOL(5)`、`CAUSE_OBJECT(6)`、`CAUSE_ERROR(7)`。
  - `ErrorOptions.none()` 与 `ErrorOptions.empty()` 均设置 `has_cause: false, cause_kind: CAUSE_ABSENT`，精确对应 JS `{}` / 省略参数中 `'cause' in err === false`；`with_undefined()`、`with_null()`、`with_int(v)`、`with_str(v)`、`with_bool(v)`、`with_object(v)`、`with_error(err)` 均设置 `has_cause: true` 并保留原值/引用句柄。
- **跨模块重导出与无消息解析分派**：
  - `packages/util/error/tests/reexport_consumer.at` 通过 `pub use error.*` 重导出全部公开类型、常量、spec 与辅助函数，并提供 `route_by_code(err HarnessErrorLike)`（仅按 `err.code()` 分支，不读 `message`、不枚举派生类型名）、`inspect_as_generic_error(err ErrorLike)`、`read_reexported_code`、`read_reexported_cause`、`read_reexported_handle`。

### 4.2 `packages/util/error/tests/error.spec.at` 审计

- 直接 `use error.*` 与 `use reexport_consumer.*`（含 `ReHarnessError` / `ReHarnessErrorLike` 别名），测试代码中无任何重复的错误基类实现。
- `run_case_1`～`run_case_5` 与 `verify.py` 内置的 `TS_ERROR_DRIVER` 逐用例、逐步骤对齐：
  - `run_case_1`：对应原测 1（`SampleError` + `BaseError` `cause` + 两种基类判断 + `route_by_code` + `inspect_as_generic_error`）。
  - `run_case_2`：对应原测 2（`HarnessError` 直接实例 `name == "HarnessError"` + 空串 `("", "")` + 大小写敏感 `("Failed", "rate_limit")`）。
  - `run_case_3`：第二派生类型 `QuotaError` 与 `SampleError` 交叉测试相同消息不同 `code`、不同消息相同 `code`，验证纯 `code` 分派。
  - `run_case_4`：覆盖 7 步 `cause` 状态矩阵（省略 `options`、空 `options`、`undefined`、`null`、`0`、共享对象 `{ "tag": 1 }` 与内容相同但身份不同的对象、以及 `SampleError -> HarnessError -> BaseError` 两级错误链）。
  - `run_case_5`：跨模块重导出身份一致性与 `#[readonly] code` 合法读取。

### 4.3 生成 Rust 代码（`generated.rs` 与 `a2x_runtime.rs`）审计

直接检查 `--keep-rc` 保留目录 `C:\Users\zhaop\AppData\Local\Temp\dsh-cmp-002-cj5ouq31\auto-pkg\rust\src` 中的 `generated.rs`（2784 行）与 `a2x_runtime.rs`（3403 行）：
- **100% 纯 Auto A2R 产出**：全文件零 `use.rs`、零 `extern "C"`、零手写 Rust/FFI 绕过。
- **Witness 枚举与跨模块 Spec 分派**：
  - `generated.rs:51-56` 生成 `A2xvT3_appm5_error_ErrorLike`（包含 `BaseError`、`HarnessError`、`SampleError`、`QuotaError` 四个变体）；`generated.rs:59-63` 生成 `A2xvT3_appm5_error_HarnessErrorLike`（包含 `HarnessError`、`SampleError`、`QuotaError` 三个变体）。
  - `route_by_code`（`generated.rs:1971-2003`）通过 `fn_t3_appm5_error_HarnessErrorLike_code`（`generated.rs:2428-2459`）对 witness 变体动态分派 `code()` 并仅用 `a2x_str_eq` 比较错误码。
  - `inspect_as_generic_error`（`generated.rs:2017-2032`）经 `ErrorLike` witness 分派读取 `is_error`、`is_harness_error`、`name`、`message`。
- **真实对象引用身份（`Rc::ptr_eq`）**：
  - `HarnessError.new`（`generated.rs:488-515`）与 `HarnessError.derived`（`generated.rs:526-554`）均构造 `A2xObject` 共享句柄 `f_handle`，通过 `a2x_dyn_share` 共享底层 `Rc`。
  - `a2x_runtime.rs:841-842` 中 `(A2xDyn::Object(x), A2xDyn::Object(y))` 与 `(A2xDyn::List(x), A2xDyn::List(y))` 直接采用 `std::rc::Rc::ptr_eq(x, y)` 比较引用身份，保障同构不同对象分离、跨模块重导出句柄相等以及多级错误链共享对象一致。
- **`#[readonly]` 编译期约束**：`HarnessError.code` 生成结构体字段 `pub f_code: A2xStr`（`generated.rs:33`），读取路径 `read_reexported_code`（`generated.rs:2035-2040`）直接克隆读取；写路径在 Auto 前端语义检查阶段即以 `source.immutable-field` 拒绝，不会绕过进入 Rust 代码生成。

---

## 5. 独立第 3 派生错误类型探针（T-05 必验）

在工作树外隔离 OS 临时目录（`dsh002-3rd-probe-*`，`TemporaryDirectory` 退出即清理）构造独立 Auto 包，**未改动仓内 `packages/util/error/src/index.at` 与 `reexport_consumer.at` 一字**：
- 在 `main.at` 中新定义第 3 个派生类型 `type RateLimitError as HarnessErrorLike`，经 `HarnessError.derived("RateLimitError", message, code, options)` 构造。
- 构造 3 级因果链：`HarnessError("request failed", "UPSTREAM_FAIL")` → `RateLimitError("too many requests", "RATE_LIMIT")` → `BaseError("socket timeout", { retry_after_ms: 500 })`，以及无 cause 的 `RateLimitError("quota soft cap", "QUOTA_EXCEEDED", ErrorOptions.none())`。
- 经共享接口 `check_shared(e HarnessErrorLike, g ErrorLike)` 同时调用 `reexport_consumer.route_by_code` 与 `reexport_consumer.inspect_as_generic_error`：
  - `auto.exe rust src/main.at`（`AUTO_ACE_RUST=ace`）退出码 0，`proof.engine = "a2r"`，`legacy_dispatches = 0`；
  - `rustc --edition 2021 -A warnings rust/src/main.rs -o probe.exe` 退出码 0；
  - 运行 `probe.exe` 退出码 0（`value:0`），输出 `PROBE_OK|route:rate_limit|true:true:RateLimitError:too many requests|route:quota|true:true:RateLimitError:quota soft cap|RateLimitError:RATE_LIMIT`，验证新派生类型无需修改基类包即可正确传递类型名、错误码路由、`is_error`/`is_harness_error`、可选 `has_cause` 与多级引用身份链。

---

## 6. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 文档前置引用 | `docs/designs/014-native-harness.md:37` 已包含链接 `[交付报告](../reports/002-dsh-harness-error.md)`，该报告文件按流程在 T-06 创建，当前工作树中尚未生成 | T-06 合入阶段务必按该路径生成 `docs/reports/002-dsh-harness-error.md`，并同步更新 `docs/roadmaps/native-harness.md` 的 PLAN-002 状态列 |
| F-2 | S4（非阻塞） | 映射测试清单粒度 | `upstream/maps/packages/util/error/src/index.toml` 的 `[[tests]]` 登记了上游 2 项原测（`run_case_1`、`run_case_2`），`error.spec.at` 另外包含扩展验证用例 `run_case_3`～`run_case_5`（已在 PLAN-002 V-02/V-03/V-04 与 `compare-receipt.json` 中完整覆盖） | 保持现状即可；后续若统一映射 schema，可选择增补 `extra_tests` 字段标注扩展用例 |

---

## 7. 交接建议

PLAN-002 在 `18543972ae0067c3562610f88f4ed2958dbb7620` 上通过全部 T-05 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-06（合入阶段）**：核实 `wt-guard.ps1`、rebase 到最新 `main`、快进合回、在主检出落地复验、生成 `docs/reports/002-dsh-harness-error.md`、更新计划与路线状态并归档至 `docs/plans/archived/002-dsh-harness-error.md` 后清理 worktree。
