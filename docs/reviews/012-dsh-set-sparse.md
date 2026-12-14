---
plan_id: PLAN-012
plan_revision: 1
stage: review
task_id: T-06
reviewed_commit: "458663f7b0a28d3a47ec73fac10b1fedfb7ad808"
reviewed_sha: "458663f7b0a28d3a47ec73fac10b1fedfb7ad808"
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: "9c2670d3bce5275e0d1610272958121af87787bb"
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-012 独立复审报告 · 集合复杂度与稀疏快照

> **复审结论**：**`outcome: pass`**（`reviewed_commit: 458663f7b0a28d3a47ec73fac10b1fedfb7ad808`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 1 项 S4 非阻塞提示）。

- **Plan**：[012-dsh-set-sparse.md](../plans/012-dsh-set-sparse.md)（`plan_id: PLAN-012`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05）
- **Worktree**：`D:/autostack/.wt/musk-012/auto-musk`（分支 `plan-012-dev`）
- **reviewed_commit / reviewed_sha**：`458663f7b0a28d3a47ec73fac10b1fedfb7ad808`（`feat(dsh-012): replace set linear scan with SvzSet and preserve sparse array snapshots`，13 files changed, +908/-26）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（`rev-parse dsh-v0.2.2-rc.5^{commit}` = `9c2670d3bce5275e0d1610272958121af87787bb`；本地 `HEAD` 为 `da0d9842537f4ce472691d53ad467eaa5a0b0a8` / `dsh-v0.2.3-alpha.4`，工作树零未提交改动，`verify.py` 按固定 commit 对象读取）
- **复审约束遵守**：全部源码、锁文件、`upstream/maps/**`、`tools/dsh/**`、`docs/designs/**`、`docs/plans/012-dsh-set-sparse.md` 与 `tests/**` 严格只读；全程使用 `python -B`；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；全部独立临时验证目录已在检查后清理；唯一仓内写入为本复审报告 `docs/reviews/012-dsh-set-sparse.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在本复审会话于 `D:/autostack/.wt/musk-012/auto-musk`（及工作树外独立 OS 临时目录）独立执行：

| 命令 / 检查 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git -C D:/autostack/.wt/musk-012/auto-musk status -s` & `rev-parse HEAD` & `show --stat 458663f` | 0 | — | 工作树干净（零未提交/未跟踪改动）；`HEAD` = `458663f7b0a28d3a47ec73fac10b1fedfb7ad808`（13 files changed, +908/-26） |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-012/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-012\auto-musk 下无任何 reparse point` |
| `rg -n 'use\.rs\|extern\s+"C"' vendor/cosmokit/` | — | <1 s | `NO_FFI_FOUND`（纯 Auto 纪律成立，零 `use.rs` / `extern "C"`） |
| `python -B -m unittest -v tests/test_dsh_012_set_sparse.py tests/test_dsh_011_verify_contract.py` | 0 | 4m47s（286.874 s） | `Ran 8 tests in 286.874s — OK`（`test_dsh_012_set_sparse` 4/4 含 3 项负控 + `test_dsh_011_verify_contract` 4/4；第 7 项审计反例 `volatile_sparse_hole` 双端均为 `False`，`first_trace_diff` 返回 `None`） |
| `python -B tools/dsh/verify.py check-source 004` & `compare 004` | 0 | — | `check-source PASS plan=004 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9`；`compare PASS plan=004 vitest=1/1 auto_cases=5 traces=8 bin_sha256=d594ab5c0bef3f05`；`exits={"pnpm_install":0,"vitest":0,"type_probe":0,"ts_driver":0,"auto_codegen":0,"rustc":0,"auto_run":0,"compare":0}`、`first_diff=null`、`engine=a2r`（`a2r=1, legacy=0`） |
| `python -B tools/dsh/verify.py check-source 005` & `compare 005` | 0 | — | `check-source PASS plan=005 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=7`；`compare PASS plan=005 vitest=skip(probe) auto_cases=4 traces=6 bin_sha256=41a62e6480cf73c8`；`exits={"pnpm_install":0,"vitest":null,"type_probe":0,"ts_driver":0,"auto_codegen":0,"rustc":0,"auto_run":0,"compare":0}`、`first_diff=null`、`engine=a2r`（`a2r=1, legacy=0`） |
| `python -B tools/dsh/verify.py check-source 009` & `compare 009` | 0 | — | `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2`；`compare PASS plan=009 vitest=2/2 auto_cases=4 traces=4 bin_sha256=90dc2e145f4da11c`；`exits={"pnpm_install":0,"vitest":0,"type_probe":0,"ts_driver":0,"auto_codegen":0,"rustc":0,"auto_run":0,"compare":0}`、`first_diff=null`、`engine=a2r`（`a2r=1, legacy=0`） |
| `python -B tools/dsh/verify.py check-source 010` & `compare 010` | 0 | — | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41`；`compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=3f99c6073cfaf2ba`；`exits={"pnpm_install":0,"vitest":null,"type_probe":0,"ts_driver":0,"auto_codegen":0,"rustc":0,"auto_run":0,"compare":0}`、`first_diff=null`、`engine=a2r`（`a2r=1, legacy=0`） |
| 独立扩展探针（OS 临时目录隔离编译运行 Node TS vs Auto A2R）：V-01 256..2048 与极值 int32、V-02 跨实例全局/唯一 Symbol 与强碰撞/逆序、V-03 连续空洞/全空洞/冻结全操作/`volatileEntries` 跳洞 | 0 | — | V-01 全异 `(lookups, comparisons)` = `(256, 61)` / `(512, 164)` / `(1024, 369)` / `(2048, 526)`、`int32` 极值去重 `5 -> 3`（`cmps=2` 无溢出）；V-02/V-03 双端 `first_diff=None`、`svz_set_set_hash_mask(0)` 强碰撞 `COLLISION_CMPS=155` 且 `normal == collided`、`engine="a2r"`（`a2r_dispatches>=1, legacy_dispatches=0`） |

### 工具链与关键文件 SHA-256（实测 `Get-FileHash`）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **关键文件 SHA-256 与行数**：
  - `vendor/cosmokit/src/array.at`：`0888DAFEF7CE4F04F6B35D6D7AAC0AB675A9710C4178BE3737A7EAE2E5F9BB06`（328 行）
  - `vendor/cosmokit/src/misc.at`：`3BD8603981BA013C1D14CA815D9CE92973FF82DE40DFD584B2D645427574E24B`（2414 行）
  - `vendor/cosmokit/src/volatile.at`：`253CF12072B7C1F67B23072419DC6E107D96F8C2B15F52948F5110F1AB8474DE`（281 行）
  - `vendor/cosmokit/tests/array.spec.at`：`237463EE2ED3D83670AFBE7A278F961A9BE1E996396BEDF1489DB59A6FC6EB24`（355 行）
  - `vendor/cosmokit/tests/volatile.spec.at`：`893C42FEC83366AA92C2FA7B3E276AD555761DD5544E03A2B0C89DC8205611AE`（430 行）
  - `tools/dsh/probes/cosmokit-array.ts`：`459222E8F48D7538E1958D2D461FA8936842DE1C01AC0DFEBC16DBD6F0999C9A`（275 行）
  - `tools/dsh/probes/cosmokit-volatile.ts`：`9D894439EE45F79BAED508C5994FA64C38055C5342BD34DCFA7D7355B9193123`（370 行）
  - `upstream/maps/vendor/cosmokit/src/array.toml`：`1FB8F553CA5D02F25746378BE20FE4FDDE701C34537DAB7E31B03BA9AD2D6D60`（108 行）
  - `upstream/maps/vendor/cosmokit/src/volatile.toml`：`E7071274A5A2BDCCE44A7A4368CBD0C107555C9BD3103A85835B1157D6CB7C8B`（246 行）
  - `tests/test_dsh_012_set_sparse.py`：`8091EAA3D14E60EFD3E088CC81DF6E414B05CC444EFC8EE36234B6374FE00E09`（592 行）
  - `tests/test_dsh_011_verify_contract.py`：`D0944EEFD9B5878FC95E88B5645159EC5421420423F99DDA0F23A5F5FD931CA3`（466 行）
  - `docs/plans/012-dsh-set-sparse.md`：`26B6A30831411C7C7D6EED930D343FEEA025BF8B9CDA340A024AA7EEDEF45784`（107 行）
  - `docs/designs/014-native-harness.md`：`09D0C5D8B4453D5F98EE1EEC4B687B4D768FA33B0406CB0AAA439A77ABF41806`（97 行）

---

## 2. V-01～V-05 逐项独立核验

| 判据 | 要求摘要 | 实测与代码审查证据 | 结论 |
|---|---|---|---|
| **V-01 / AC-01** | `deduplicate` / `array_union` 在 `256/512/1024/2048` 全异序列保持线性扩展（非 `n(n-1)/2`）、无调试字符串对象键、溢出安全混合、不依赖桶序输出 | `vendor/cosmokit/src/array.at:51-223` 实现 `SvzSet`（初始 `cap=16`，`len * 2 >= cap` 时 `rehash()` 翻倍，分离链接 `buckets`/`next_slot`/`entry_hashes`，输出按首次出现追加至 `out`）。`HASH_MOD = 33554393`，`hash_step` 为 `(pos_mod(acc, HASH_MOD) * 31 + pos_mod(v, HASH_MOD)) % HASH_MOD`，最大中间值 `33554392 * 32 = 1,073,740,544 < 2,147,483,647`；对象/数组使用 `v.container_id()`（含 `JS_FROZEN_ARRAY` 经 `tag()` 归并至 `JS_ARRAY`）。`test_dsh_012` 通过；独立 5 类全异序列（含同形对象 `{same:1}`）实测 `(lookups, comparisons)`：`256 -> (256, 61)`、`512 -> (512, 164)`、`1024 -> (1024, 369)`、`2048 -> (2048, 526)`（倍增比 `1.43x`，远低于二次 `2,096,128`），极值 `[2147483647, -2147483647, -2147483648, 2147483647, -2147483648]` 去重得 `3` 项（`lookups=5, comparisons=2`） | ✅ |
| **V-02 / AC-02** | 跨实例/全局与唯一 `Symbol`、`NaN`/`-0 -> +0`/bool/int/str/对象与数组身份、强制碰撞（`svz_set_set_hash_mask(0)`）与不同输入顺序等价；`contain`/`intersection`/`difference` 保留 `every`/`filter`/`includes` 语义 | `svz_hash`（`array.at:87-140`）按 `JS_SYMBOL.is_global` 区分 `global_key`（基数 `20481`）与 `sym.id`（基数 `24577`），`SvzSet.add` 先将 `JS_NEG_ZERO` 规范化为 `JsVal.of_int(0)` 再查表；`contain`/`intersection`/`difference`（`array.at:227-275`）保持 `arr_has_slot` 跳过左/右源空洞且 `arr_includes_svz` 按 `SameValueZero` 读取空洞为 `undefined`。独立 TS vs Auto 探针验证 `[su1, sg1, sg2, sgB, su2, NaN, NaN, -0, 0, false, true, 1, "1", "NaN", o1, o1, o2, arrA, arrB, undefined, null]` 与逆序 `union` 及稀疏 `contain`/`intersection`/`difference`，`svz_set_set_hash_mask(0)` 下触发 `COLLISION_CMPS=155` 且 `normal == collided`，双端 `first_trace_diff` 为 `None` | ✅ |
| **V-03 / AC-02/03** | 稀疏快照保留空洞与长度、区分 `[undefined, 1]`、连续空洞/全空洞、冻结拒写、嵌套对象快照与原件可改、`volatileEntries` 跳过空洞 | `volatile.at:150-161` 预分配 `JsVal.of_sparse_array(n)` 仅在 `value.arr_has_slot(i)` 时递归 `arr_set` 并 `freeze()`；`misc.at:1713-1723` `own_enumerable_string_keys()` 对 `JS_ARRAY`/`JS_FROZEN_ARRAY` 仅收集 `arr_has_slot(ai)` 索引；`volatile.at:244-255` `volatile_visit` 跳过数组空洞。独立 TS vs Auto 探针实测 `[, , 1, , 2, , ]`（`len=6, has0=false, has2=true, has5=false, keys=["2","4"]`）、`[undefined, 1]`（`len=2, has0=true, keys=["0","1"]`）、`Array(4)`（`len=4, has0=false, keys=[]`）、冻结槽写入/空洞写入/`push`/`delete` 四项全拒写（`true`）、嵌套 `{list:[, , {v:10}], tag:"orig"}` 快照与原件隔离（`snap=10, orig=200`）及 `volatileEntries([, , r1, , r2, , ])` 产出 `[["2"], ["4"]]`，`first_trace_diff` 为 `None` | ✅ |
| **V-04 / AC-03** | `test_dsh_012_set_sparse.py`（4/4 含 3 负控）与 `test_dsh_011_verify_contract.py`（4/4，第 7 项审计反例转相等）全部通过 | `python -B -m unittest -v tests/test_dsh_012_set_sparse.py tests/test_dsh_011_verify_contract.py` 在 `286.874s` 内 `Ran 8 tests — OK`；负控覆盖：(1) 强制桶 `0` 恢复 `256*255/2 = 32640` 次比较；(2) `volatile.at` 恢复 `arr_push` 使 `compare 004` 在 `sparse_has0` 失败；(3) `array.at` 将同形对象判等使 `compare 005` 非零失败；`011` 第 7 项 `volatile_sparse_hole` 双端均为 `False` 且 `first_trace_diff` 为 `None` | ✅ |
| **V-05 / AC-04** | 在工作树根重放 `004`/`005`/`009`/`010` 的 `check-source` 与 `compare`，核对映射、`SD-01` 与源码改动范围 | `004`/`005`/`009`/`010` 四项 `check-source` 与 `compare` 全部退出码 `0`、`first_diff=null`、`engine="a2r"`（`a2r=1, legacy=0`）；`array.toml`、`volatile.toml` 已登记新分支（`plan = "012"`）与测试；`docs/designs/014-native-harness.md:41-42` 已按 `SD-01` 同步实测范围与报告锚点 | ✅ |

---

## 3. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 交付前置链接与计划状态 | `docs/designs/014-native-harness.md:41-42` 已写入 `[012 报告](../reports/012-dsh-set-sparse.md)` 链接；`docs/plans/012-dsh-set-sparse.md:3,9` 仍为 `status: drafting`、`current_step: 0` | T-07 合入阶段生成 `docs/reports/012-dsh-set-sparse.md`，同步回标 `docs/roadmaps/native-harness.md` 与 PLAN-012 状态并归档至 `docs/plans/archived/012-dsh-set-sparse.md` |

---

## 4. 交接建议

PLAN-012 在 committed baseline `458663f7b0a28d3a47ec73fac10b1fedfb7ad808` 上通过全部 T-06 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-07（合入阶段）**：按 `AGENTS.md` 在 worktree 内执行 `wt-guard.ps1`、rebase 到最新 `main` 后再验 `wt-guard.ps1`、快进合回主检出并做落地复验、生成 `docs/reports/012-dsh-set-sparse.md`、回标 `docs/roadmaps/native-harness.md` 与 PLAN-012 状态并归档至 `docs/plans/archived/012-dsh-set-sparse.md`，随后清理 worktree 与分支。
