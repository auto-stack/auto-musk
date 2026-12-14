---
plan: PLAN-016
plan_id: PLAN-016
plan_revision: 2
stage: review
task_id: T-06
commit: a8bee9855d9a6f61a1457a626b0ffd921ecf7b92
reviewed_commit: a8bee9855d9a6f61a1457a626b0ffd921ecf7b92
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-016 独立复审报告 · clone 身份缓存、访问器与 URL 比较

> **复审结论**：**`outcome: pass`**（`commit: a8bee9855d9a6f61a1457a626b0ffd921ecf7b92`，`plan_revision: 2`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[016-dsh-graph-fidelity.md](../plans/016-dsh-graph-fidelity.md)（`plan_id: PLAN-016`，`plan_revision: 2`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05、可执行 getter/setter 真实副作用与 `this` 绑定、同内容异身份二元环/自环/共享 DAG 及 RFC 5952 IPv6 + RFC 3492 IDNA URL 规范化独立核查）
- **Worktree**：`D:/autostack/.wt/musk-016/auto-musk`（分支 `plan-016-dev`）
- **提交范围**：`a8bee9855d9a6f61a1457a626b0ffd921ecf7b92`（`feat(dsh-016): upgrade clone/deepEqual hash caches, executable accessors, and URL canonicalization`，12 files changed, +1552/-66）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/cosmokit/src/types.ts` blob `0aab4420c16776750ae4c5891ec3d6c3a1a8231b`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、计划或设计文件；所有命令均针对 `D:/autostack/.wt/musk-016/auto-musk` 与 `--repo D:/github/deepseek-harness` 并使用 `python -B` 执行；`$env:TEMP` 独立双端对照在临时目录编译运行并在完成后清理；唯一写入文件为本复审报告 `docs/reviews/016-dsh-graph-fidelity.md`。

---

## 1. 提交卫生与范围核查

1. **`git -C D:/autostack/.wt/musk-016/auto-musk show --stat a8bee9855d9a6f61a1457a626b0ffd921ecf7b92`**（退出码 0）：
   - 改动限于 12 个目标文件：`docs/designs/014-native-harness.md`、`docs/plans/016-dsh-graph-fidelity.md`、`tests/test_dsh_009_cosmokit_clone_equality.py`、`tests/test_dsh_011_verify_contract.py`、`tests/test_dsh_016_graph_fidelity.py`、`tools/dsh/probes/cosmokit-clone-equality.ts`、`tools/dsh/verify.py`、`upstream/maps/vendor/cosmokit/src/misc.toml`、`upstream/maps/vendor/cosmokit/src/types.toml`、`vendor/cosmokit/src/misc.at`、`vendor/cosmokit/src/types.at`、`vendor/cosmokit/tests/clone-equality.spec.at`。
   - `git -C D:/autostack/.wt/musk-016/auto-musk status --short` 复审前输出为空（工作树干净），`HEAD` 确认为 `a8bee9855d9a6f61a1457a626b0ffd921ecf7b92`。
2. **禁止项与隔离边界扫描**：
   - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-016\auto-musk 下无任何 reparse point`。
   - `use.rs`：`git ls-files "*use.rs*"` 与全树递归查找均返回零匹配。
   - `extern "C"`：`git grep -n 'extern "C"' -- vendor/ tools/ tests/` 返回零匹配（纯 Auto 实现，零 FFI）。
   - `find_int_idx`：`git grep -n 'find_int_idx' -- vendor/cosmokit/src/types.at` 返回零匹配（线性查找已完全移除）。
   - `tests/test_dsh_011_verify_contract.py`：反例 `#6`（`url_ipv6_eq`：`deepEqual(new URL('https://[0:0:0:0:0:0:0:1]/'), new URL('https://[::1]/'), true)` -> `True`）已从 `expected_diffs` 移入 `resolved_cases`，全部 7/7 审计反例（`#1`～`#7`）已完全闭合。

---

## 2. 独立验证命令与原样结果

| 检查项 | 命令 | 退出码 | 实测输出摘要 |
|---|---|---|---|
| `check-source 003` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py check-source 003 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `check-source PASS plan=003 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-003-hu4fc9_9` |
| `compare 003` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `compare PASS plan=003 vitest=skip(probe) auto_cases=5 traces=25 bin_sha256=9157faafbab60b54 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-003-lsj32ay3`；`exits.compare=0`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 004` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py check-source 004 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `check-source PASS plan=004 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-004-4qmh4ndj` |
| `compare 004` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py compare 004 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `compare PASS plan=004 vitest=1/1 auto_cases=5 traces=8 bin_sha256=33461484807a808f out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-004-dwue7zy9`；`vitest_pending_count:16`，`vitest_total_count:17`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 008` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py check-source 008 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `check-source PASS plan=008 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-008-j2m4ykp6` |
| `compare 008` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py compare 008 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `compare PASS plan=008 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=566f1d8a194eec7c out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-008-mrgjla48`；`exits.compare=0`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 009` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py check-source 009 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-009-fldiv3gx` |
| `compare 009` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py compare 009 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=6 bin_sha256=1badefded5ab8a1b out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-009-5li452wg`；`vitest_cases` 2 passed（`vitest_pending_count:15`，`vitest_total_count:17`），`exits={pnpm_install:0, vitest:0, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 010` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-6iwhdljx` |
| `compare 010` | `python -B D:/autostack/.wt/musk-016/auto-musk/tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-016/auto-musk` | 0 | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=77dc2aa99ec675d3 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-9um8jj77`；`exits.compare=0`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `016`+`011`+`009` 单测 | `Push-Location D:/autostack/.wt/musk-016/auto-musk; python -B -m unittest -v tests/test_dsh_016_graph_fidelity.py tests/test_dsh_011_verify_contract.py tests/test_dsh_009_cosmokit_clone_equality.py; Pop-Location` | 0 | `Ran 14 tests in 684.393s` — `OK`（`test_dsh_016_graph_fidelity.py` 4/4、`test_dsh_011_verify_contract.py` 4/4、`test_dsh_009_cosmokit_clone_equality.py` 6/6 全通） |

---

## 3. 逐项验收复核（AC-01～AC-04 与 V-01～V-05）

### AC-01 / V-01：O(1) 哈希引用缓存与祖先集、图结构保持

- **`vendor/cosmokit/src/types.at`**：
  - `find_int_idx` 已彻底删除。`clone_with_refs` 通过 `ref_map_get_idx` / `ref_map_insert` 操作调用方持有的 `List` 缓冲区（`ref_buckets`、`ref_ids`、`ref_vals`、`ref_nexts`），在负载因子达到 `>= 75%`（`(sz + 1) * 4 >= n_buckets * 3`）时通过 `id_table_rehash_in_place` 倍增桶数组并原位重链。
  - `compare_vals` 通过 `anc_contains` / `anc_add` / `anc_remove_last` 维护 LIFO 祖先栈式分离链接哈希集：先于 `compare_objects` 入栈 `cid`，退出时从对应桶头摘除 `top_idx` 并弹栈，确保有向无环图共享子对象（如 `dag1`/`dag2`）可被重复访问而真环（如 `a1 <-> a2` 与 `b1 <-> b2`）立即终止并返回 `false`。
  - 特殊对象（`Date`、`RegExp`、`ArrayBuffer`/`SharedArrayBuffer`/`ArrayBufferView`）在 `clone_with_refs` 缓存查询前直接返回新实例，保留“同一 `Date` 在共享对象中被克隆为两个独立 `Date` 实例”的上游语义。
  - `test_dsh_016_graph_fidelity.py::test_v01` 实测 `wide`（256..2048）与 `chain`（64..128）均满足平均候选比较 `< 2.5`、8 倍规模线性缩放 `< 12x`，且 `_clone_cache_hash_mask=0` 与源码退化突变两组负控均触发 `avg > 50.0` 失败检出。

### AC-02 / V-02：真实可执行访问器描述符与调用观察

- **`vendor/cosmokit/src/misc.at`**：
  - 新增 `_js_accessors` 注册表与 `register_getter_backing`、`register_setter_backing`、`register_getter_throw`、`register_getter_const`，记录 `calls` 与 `last_this_cid`。
  - `JsVal.get_prop_with_receiver(key, receiver)` 与 `set_prop_desc(...)` 在命中本对象或原型链上的访问器描述符时调用 `invoke_accessor_getter` / `invoke_accessor_setter`，并始终把原始 `receiver` 传入 `this`（含原型链查找到的访问器与只读 getter-only 写入抛出 `"TypeError: Cannot set property which has only a getter"`）。
  - `clone_with_refs` 复制访问器描述符时直接读取 `prop_getter_id` / `prop_setter_id` 调用 `define_accessor`，完全不求值；克隆后读取/写入副本时将 `receiver` 绑定为副本，修改副本底层 backing 属性不影响原件。
  - `test_dsh_016_graph_fidelity.py::test_v02` 验证 `register_getter_throw` 在 `clone` 后调用次数仍为 0、读取副本时抛出 `trap:LangError`；getter-only 访问器在副本写入时抛出 `trap:LangError`；禁用 `get_prop_with_receiver` 中的访问器分发后 `compare 009` 立即失败。

### AC-02 / V-03：URL 规范化与严格比较

- **`vendor/cosmokit/src/misc.at`**：
  - `normalize_url_href` 对特殊协议（`http`/`https`/`ws`/`wss`/`ftp`/`file`）解析认证信息、端口（`parse_valid_port` 校验 `0..65535` 并剥离默认端口 `80`/`443`/`21`）、主机与路径。
  - `normalize_ipv6_host` 实现 RFC 5952 IPv6 压缩（小写十六进制、前导零剥离、仅压缩最长连续全零段且长度 `< 2` 的单零不压缩，如 `2001:db8:0:1:1:1:1:1`）及 IPv4 嵌入段（`::ffff:192.0.2.128` -> `[::ffff:c000:280]`）。
  - `normalize_domain_host` 实现 ASCII + Latin-1 大小写折叠与 RFC 3492 Punycode（`xn--...`）编码（`bücher.example` / `BÜCHER.example` -> `xn--bcher-kva.example`、`测试.example` -> `xn--0zwm56d.example`）。
  - `normalize_path_segments` 规范 `.` / `..` 并保留连续空段 `//` 与末尾 `/`。
  - `test_dsh_016_graph_fidelity.py::test_v03` 对 19 条代表性 URL 的 `normalize_url_href` 输出与 `node` `new URL(u).href` 逐行全同，且绕过 IPv6/IDNA 规范化负控导致 `compare 009` 报 `divergence` 失败。

### AC-03 / V-04 & V-05 & SD-01：原测重放、全批回归与规范增量

- `compare 009` 重放 `scripts/volatile-config.spec.ts` 第 99 行与第 133 行（`vitest=2/2`，`vitest_pending_count=15`，`vitest_total_count=17`），加上 `cosmokit-clone-equality.ts` 全部 4 组 6 步轨迹，两端零差异。
- `003`、`004`、`008`、`009`、`010` 全部 `check-source` 与 `compare` 退出码 0，`proof.engine == "a2r"`、`a2r_dispatches == 1`、`legacy_dispatches == 0`、`first_diff == null`。
- `docs/designs/014-native-harness.md` §2.1 第 45 行已按 SD-01 更新，登记 `PLAN-016` 交付范围并标明全部 7/7 审计反例已闭合。

---

## 4. `$env:TEMP` 独立双端对照实测

在 `$env:TEMP` 新建独立 Auto 包（`AUTO_ACE_RUST=ace` 编译并由 `rustc --edition 2021` 链接；A2R proof：`{"schema": "auto.plan982.rust.proof/1", "engine": "a2r", "a2r_dispatches": 1, "legacy_dispatches": 0}`）并与冻结 RC TS（Node `--experimental-transform-types`）执行同输入对照，结果 `ADHOC_MATCH=True`（实验后临时目录已清理，`TEMP_CLEANED=True`）：

- **（a）真实 getter/setter 副作用与 `this === clone`**：
  - `clone` 后 `afterCloneCalls: [0, 0]`（未触发任何调用）；
  - 首读副本 `cl.val == 15`、`g1ThisIsClone == true`、`g1Calls == 1`；
  - 读取原件 `src.val == 15`、`g2ThisIsSrc == true`、`g2Calls == 2`；
  - 写入副本 `cl.val = 42` 后 `s1ThisIsClone == true`、`s1Calls == 1`，`afterWrite: [47, 15]`（原件与副本状态完全隔离）。
- **（b）图同构/身份与环对比**：
  - `graphRes: [true, false, false, true, true, true]`：同引用 2 节点环 `deepEqual(a1, a1, true) == true`、同内容异身份 2 节点环 `deepEqual(a1, b1, true) == false`、2 节点环 vs 1 节点自环 `deepEqual(a1, c1, true) == false`、共享菱形 DAG vs 独立叶子树 `deepEqual(dag1, dag2, true) == true`；`clone(dag1)` 内部共享（`cl_dag.l === cl_dag.r`）且与原叶子隔离；`clone(a1)` 保持 2 节点环闭合并与原节点隔离。
- **（c）URL 规范化对照**：
  - 11 组 IPv6（`[::1]`、`[2001:db8:0:1::1]`、单零不压缩 `[2001:db8:0:1:1:1:1:1]`、IPv4 嵌入 `[::ffff:c000:280]`）、IDNA/大小写折叠（`https://bücher.example/a/../b`、`https://BÜCHER.EXAMPLE:443/a/./b/../c//d/`）与默认/非默认端口（`http:80` vs `:81`、`ws:80`、`wss:443`、`ftp:21`）的 `urlEq` 与 `urlHrefs` 两端完全一致（`urlEq: [true, true, true, true, true, true, true, false, true, true, true]`）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **祖先栈清理与 `fail(...)` 控制流**：[types.at](../../vendor/cosmokit/src/types.at#L879-L882) 在 `compare_objects` 返回后调用 `anc_remove_last`；因 Auto 当前无局部 `try/finally` 异常捕获，若被比较对象的 getter 抛出错误会直接终止程序执行（不会出现栈状态泄漏供后续调用观测），与当前运行时模型一致。
2. **URL 解析边界声明**：[misc.at](../../vendor/cosmokit/src/misc.at#L985-L1102) 的 `normalize_url_href` 按 `PLAN-016` §9 与 `misc.toml` 登记的范围覆盖特殊协议的 RFC 5952 IPv6、RFC 3492 Punycode（ASCII + Latin-1 折叠）、默认端口及路径段规范化，暂不含完整 UTS#46 Bidi/ContextJ 字符表与非 ASCII 查询/路径百分号转义（非目标项已显式记录）。
