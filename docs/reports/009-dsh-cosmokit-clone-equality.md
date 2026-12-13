# PLAN-009 交付报告 · CosmoKit `types.ts` 的 `clone`、`deepEqual` 与 Volatile 联验

> 2026-12-14。[归档 Plan](../plans/archived/009-dsh-cosmokit-clone-equality.md) · [独立复审](../reviews/009-dsh-cosmokit-clone-equality.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/types.toml)

## 交付范围

- **纯 Auto 原生全文件补全（`vendor/cosmokit/src/types.ts` 全文件完成）**：[`vendor/cosmokit/src/types.at`](../../vendor/cosmokit/src/types.at) 与 [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)，全程 **零手写 Rust/FFI 代码**（无 `use.rs` / `extern "C"`）且 **未改动 `auto-lang`**：
  - `misc.at` 扩展：纯 Auto WHATWG `normalize_url_href`（scheme/ASCII host 小写、默认端口剔除、`./..` 路径归约、`?` / `#` 保留）、规范 `canonical_regexp_flags`（`dgimsuvy`）、`date_is_nan` / `of_invalid_date`、`has_null_proto` / `get_proto` / `container_id`、全量自身键顺序 `own_keys`（数组索引升序 + 字符串键 + Symbol 键），以及数据/访问器描述符元数据（`define_data_descriptor` / `define_accessor` / `prop_is_accessor`）使 `clone` 拷贝 getter/setter 时 **零求值**；
  - `clone`（含 `clone_with_refs`）：按 `types.ts` 精确次序先拷贝特殊值（`Date`、`RegExp`、`ArrayBuffer`/`SharedArrayBuffer`、`ArrayBufferView` 切片为独立缓冲；同一 `Date` 实例多次出现仍各自复制），再通过 `ref_ids` / `ref_vals` 缓存保留循环自引/互引与共享子图别名关系；数组复现 `forEach` 稀疏空槽行为（跳过空洞并截去尾部未定义空槽，例如 `[, 1, , ]` 长度 3 克隆为长度 2）；普通对象保留原型与不可枚举/Symbol/访问器描述符；
  - `deep_equal`（与 `deep_equal_loose`）：按 `js_strict_equal`（含同引/同环自比与 `-0 === 0`、`NaN !== NaN`）、两侧 `is_volatile` 等价、`!strict && is_nullable`、`ancestors` 递归栈循环守卫（按 `remove(len - 1)` 精确模拟 `try ... finally { ancestors.delete(a) }` 以区别同构分离环 `false` 与无环共享 DAG `true`）、对称 `Array`/`Date`（`NaN !== NaN`）/`URL`（规范化 `href`）/`RegExp`/`ArrayBufferLike` 与枚举属性比较（`strict=true` 强制 `Object.prototype` 或 `null` 原型）。
- **消费者联验、原测接回与验证基建**：
  - [`vendor/cosmokit/tests/clone_equality_consumer.at`](../../vendor/cosmokit/tests/clone_equality_consumer.at)：镜像 [`vendor/loader/src/config/entry.ts:180,186`](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/loader/src/config/entry.ts#L180-L186) 两层严格比较（普通字段变化触发 `full-reload`，仅 Volatile 快照变化时经 `update_volatile` 原地更新并返回路径）与 [`vendor/schemastery/src/index.ts:542`](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/schemastery/src/index.ts#L542) `clone(fallback)` 隔离；
  - [`vendor/cosmokit/tests/clone-equality.spec.at`](../../vendor/cosmokit/tests/clone-equality.spec.at)、[`tools/dsh/probes/cosmokit-clone-equality.ts`](../../tools/dsh/probes/cosmokit-clone-equality.ts) 与 [`tools/dsh/probes/cosmokit-clone-equality-types.ts`](../../tools/dsh/probes/cosmokit-clone-equality-types.ts)：4 组 `TRACE|` 对照轨迹与 `tsc --noEmit --strict` 正反类型探针；
  - [`tools/dsh/verify.py`](../../tools/dsh/verify.py)：新增 `vitest_name_patterns`（分项独立运行 `-t`）与 `expected_vitest_total_count=17` 校验，注册 `PLAN_SPECS["009"]`，并同步为 `PLAN_SPECS["008"].extra_auto_modules` 补充 `volatile.at`（因 `types.at` 现完整导入 `volatile.is_volatile`）；
  - [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."009"]`，含 `scripts/volatile-config.spec.ts` blob `75d2a5f1f60df22d26f7b74b82c318be31cdb170`）、[`upstream/maps/vendor/cosmokit/src/types.toml`](../../upstream/maps/vendor/cosmokit/src/types.toml)（升级为全文件 `status = "ported"` 并登记 `scripts/volatile-config.spec.ts` 全部 17 项归属：`004` 第 121 行 + `009` 第 99/133 行 + 其余 14 项归属 R2-B Schemastery/Cordis）与 [`tests/test_dsh_009_cosmokit_clone_equality.py`](../../tests/test_dsh_009_cosmokit_clone_equality.py)（6 项测试，含去缓存、全局 visited、严格空值混淆 3 项 `V-04` 必测变体）。

## 语言边界与独立复审注记

- **无 `auto-lang` 阻塞**：`clone` / `deep_equal` 全部基于已有 `A2xList`、`A2xDyn`、`JsVal` 与 `volatile.at` 构建完成（`remove(len - 1)` 代替 `List.pop()` 规避非 `main` 模块的 HOF 名称识别；`!expr.method()` 括号显式限定）。
- **独立复审非阻塞注记（S4）**：
  - F-1：`normalize_url_href` 为纯 Auto ASCII 特殊协议/默认端口/`./..` 路径规范化实现，未实现完整 IDNA/Punycode 与 IPv6 压缩（R2-B 涉非 ASCII 域名时再按需扩展）；
  - F-2：`misc.at` `own_keys` 与 `own_enumerable_keys` 存在小段键序逻辑邻近；
  - F-3：`014-native-harness.md` 报告前向链接与路线回标于 T-06 本提交完成。

## 提交记录（`plan-009-dev`）

| 提交 | 内容 |
|---|---|
| `d77669a` | `feat(dsh-009)`: `types.at`（`clone`/`deep_equal`）、`misc.at` URL/描述符/键序扩展、`clone_equality_consumer.at`、`clone-equality.spec.at`、TS 运行与类型探针、`dsh.lock` / 全量 `types.toml`、`verify.py`、`test_dsh_009_cosmokit_clone_equality.py`、`SD-01` 与 Plan 状态（12 files, +1855/-57） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/009-dsh-cosmokit-clone-equality.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/009-dsh-cosmokit-clone-equality.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 对象图复制与特殊值处理 | 达成 | 自环/互环新根独立、共享子图别名保留、原件突变隔离、`getter_calls == 0`、不可枚举/Symbol/自定义原型、同 `Date` 不共享克隆与 `[,1,,]` 稀疏数组长 2 首槽为空全对齐 |
| AC-02 严格/宽松比较、Volatile 与稀疏槽 | 达成 | `Array(1)` vs `[undefined]`/`[null]`/`['new']`/`[]`、`{}` vs `{a:undefined}`、`NaN`/`-0`、两份不同快照 Volatile、`URL` 规范化、RegExp flags、同构分离环 `false`、无环共享 DAG `true` 与严格自定义原型拒绝全对齐 |
| AC-03 原测按名核对与历史可复验 | 达成 | `scripts/volatile-config.spec.ts` 第 99 与 133 行均以 `-t` 独立运行通过（`vitest_total_count = 17`），第 121 行 `compare 004` 与 `compare 008` 独立保持通过；3 项 `V-04` 必测变体全被拦截 |
| AC-04 回归、SD-01 与独立复审 | 达成 | `003`/`004`/`005`/`007`/`008` `check-source` & `compare` 与 `test_dsh_001`+`test_dsh_008` 15/15 全通过；T-05 独立复审（`reviewed_commit: d77669a14b310a732523396125ba4e5a83268492`）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 009 --repo D:/github/deepseek-harness` -> `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2`
2. `python -B tools/dsh/verify.py compare 009 --repo D:/github/deepseek-harness` -> `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=4`（`vitest_total_count=17`、`exits.type_probe=0`、`exits.ts_driver=0`、`a2r_dispatches=1`、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_009_cosmokit_clone_equality.py` -> `Ran 6 tests ... OK`
4. `python -B tools/dsh/verify.py compare 003` / `004`（`vitest=1/1`） / `005` / `007` / `008` + `python -B -m unittest -v tests/test_dsh_001_deque.py tests/test_dsh_008_cosmokit_binary.py` -> 全部 PASS（15/15 OK）
5. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-009/auto-musk` -> `wt-guard: clean`
