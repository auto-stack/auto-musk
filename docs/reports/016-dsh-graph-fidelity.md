# PLAN-016 交付报告 · clone 身份缓存、访问器与 URL 比较

> 2026-12-14。[归档 Plan](../plans/archived/016-dsh-graph-fidelity.md) · [独立复审](../reviews/016-dsh-graph-fidelity.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-next) · [types 映射](../../upstream/maps/vendor/cosmokit/src/types.toml) · [misc 映射](../../upstream/maps/vendor/cosmokit/src/misc.toml)

## 交付范围

- **O(1) 哈希引用缓存与祖先栈（[`vendor/cosmokit/src/types.at`](../../vendor/cosmokit/src/types.at)）**：
  - 彻底移除 `find_int_idx` 线性扫描，以纯 Auto 分离链接哈希表直接操作调用方持有的 `List` 缓冲区（`ref_map_get_idx` / `ref_map_insert` 用于 `clone_with_refs`；`anc_contains` / `anc_add` / `anc_remove_last` 用于 `compare_vals` / `deep_equal`，共用 `id_table_rehash_in_place` 在 75% 负载率倍增重链与溢出安全 `hash_container_id`）。
  - 特殊对象（`Date`、`RegExp`、`ArrayBuffer` / `SharedArrayBuffer` / `ArrayBufferView`）保持在 `refs` 缓存查询之前处理；普通对象保留原型、全部自有无序键值/描述符；`ancestors` 于子树比较结束时按 LIFO 栈精确移除，保证共享菱形 DAG 可重访而真环（含二元互指环）立即判 `false`。
  - 实测 `256`/`512`/`1024`/`2048` 宽图及 `64`/`128` 深度链平均候选比较次数 `< 2.5`（8 倍规模增长 `< 12x`），`_clone_cache_hash_mask=0` 与恢复桶 0 线性退化突变两组负控均稳定跌破 `avg > 50.0` 被拦截。
- **真实可执行访问器描述符（[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)）**：
  - 新增 `_js_accessors` 模块级可执行描述符注册表（`register_getter_backing`、`register_setter_backing`、`register_getter_throw`、`register_getter_const`、`accessor_call_count`、`accessor_last_this_cid`、`accessor_reset_stats`），替换 `clone-equality.spec.at` 第 81/136 行原有静态计数占位。
  - `JsVal.get_prop_with_receiver` 与 `set_prop_desc` 在命中本对象或原型链访问器时实时分发并绑定 `this = receiver`：验证 `clone` 复制访问器描述符期间调用次数为 `0`，首次正常读取副本触发调用次数增至 `1` 且 `this === clone`，写入副本 `setter` 独立更新副本底层属性而不污染原件，保留共享 `getter`/`setter` 身份，并覆盖非枚举 `Symbol` 访问器、getter-only 写入 `TypeError` 与 getter 抛错（`trap:LangError`）。
- **URL 规范化与 7/7 审计反例彻底闭合（[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at) / [`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py)）**：
  - `normalize_url_href` 新增 RFC 5952 `normalize_ipv6_host`（小写十六进制、前导零剥离、最长零段压缩且单零不压缩、`::ffff:192.0.2.128 -> [::ffff:c000:280]`）、RFC 3492 IDNA Punycode `normalize_domain_host`（ASCII/Latin-1 大小写折叠、`bücher.example` / `BÜCHER.example` -> `xn--bcher-kva.example`、`测试.example` -> `xn--0zwm56d.example`）、`parse_valid_port`（`0..65535` 校验及默认端口 `80`/`443`/`21` 剥离）及 `normalize_path_segments`（规范 `.` / `..` 并保留 `//` 空段与尾斜杠）。明确边界：覆盖上述特殊协议（`http`/`https`/`ws`/`wss`/`ftp`/`file`）URL 子集，不含完整 UTS#46 Bidi/ContextJ 字符表及非 ASCII 查询/路径自动转义。
  - [`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py) 将第 6 项也是最后一项审计反例 `url_ipv6_eq`（`deepEqual(new URL('https://[0:0:0:0:0:0:0:1]/'), new URL('https://[::1]/'), true) -> True`）移入 `resolved_cases`，自此 `r2-a-port-audit.md` 全部 7/7 反例均获冻结 RC vs Auto 零差异闭合。
  - [`tests/test_dsh_016_graph_fidelity.py`](../../tests/test_dsh_016_graph_fidelity.py) 4 项正反测试完整覆盖 `V-01`–`V-04`（含 19 条 URL 逐行对齐 `new URL(u).href`、抛错捕获、及关闭访问器/绕过 IPv6+IDNA/折叠哈希桶 4 类负控）。

## 提交记录（`plan-016-dev`）

| 提交 | 内容 |
|---|---|
| `a8bee98` | `feat(dsh-016): upgrade clone/deepEqual hash caches, executable accessors, and URL canonicalization`（12 files, +1552/-66：`types.at`、`misc.at`、`clone-equality.spec.at`、`cosmokit-clone-equality.ts`、`verify.py`、`types.toml`、`misc.toml`、`test_dsh_009`、`test_dsh_011`、`test_dsh_016`、`014-native-harness.md` SD-01 及 Plan r2） |
| 后续文档提交 | `T-06` 独立复审（`docs/reviews/016-dsh-graph-fidelity.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/016-dsh-graph-fidelity.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 引用缓存保持算法与图形关系 | 达成 | `find_int_idx` 已删净；`wide`（256..2048）与 `chain`（64..128）均 `< 2.5` comparisons/lookup，2048/256 `< 12x`；`compare 009` 克隆环/共享子对象/DAG/二元互指环全同；`_clone_cache_hash_mask=0` 与线性退化突变均失败 |
| AC-02 访问器和 URL 在真实消费者可观察 | 达成 | `compare 009` `case_1` step 2（18 项布尔标志：clone=0、读=1、`this===clone`、独立 setter、共享函数引用、非枚举 Symbol 访问器、抛错保存）与 `case_3` step 2（16 组 IPv6/IDNA/默认端口/空路径/协议对比）全同；19 条 URL 逐条对齐 Node `new URL(u).href`；跳过访问器与绕过 URL 规范化负控均失败 |
| AC-03 历史两条原测及变体重放通过 | 达成 | `compare 009` 重放 `scripts/volatile-config.spec.ts` lines 99 & 133（`vitest=2/2`，总计 17 项），叠加二元互指环、共享无环 DAG 与尾空洞稀疏数组 4 组 6 步零差异；闭合审计第 6 项（全部 7/7 已闭环） |
| AC-04 `V-05` 回归、`SD-01` 与独立复审 | 达成 | `check-source` & `compare` `003`/`004`（`vitest=1/1`）/`008`/`009`（`vitest=2/2`）/`010` 全部 `PASS`；`unittest` `003/004/008/009/010/011/016` `Ran 42 tests in 1833.129s — OK`；`T-06` 独立复审（`a8bee9855d9a6f61a1457a626b0ffd921ecf7b92`，含 `$env:TEMP` getter/环/URL `ADHOC_MATCH=True`）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 003/004/008/009/010 --repo D:/github/deepseek-harness` & `compare 003/004/008/009/010` -> 全 `PASS`（`003`: `traces=25`；`004`: `vitest=1/1, traces=8`；`008`: `traces=4`；`009`: `vitest=2/2, traces=6`；`010`: `traces=4`；`first_diff=null`，均走 `a2r`）
2. `python -B -m unittest -v tests/test_dsh_003_cosmokit_misc.py tests/test_dsh_004_cosmokit_volatile.py tests/test_dsh_008_cosmokit_binary.py tests/test_dsh_009_cosmokit_clone_equality.py tests/test_dsh_010_cosmokit_index.py tests/test_dsh_011_verify_contract.py tests/test_dsh_016_graph_fidelity.py` -> `Ran 42 tests in 1833.129s — OK`
3. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-016/auto-musk` -> `wt-guard: clean`
