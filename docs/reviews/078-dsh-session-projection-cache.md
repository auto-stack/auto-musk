# PLAN-078 独立复审报告 · `@deepseek-ai/dsh-session-projection-cache`

- **最终复审结论**：`PASS`（R1 首审 `VERDICT: PASS`，`blocking_findings: 0`, `non_blocking_findings: 8`）
- **复审基线**：分支 `plan-078-dev` @ `e7a3eed2a0594780f5b80443bf947a37160aff9c`（base `main` @ `8698695`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/session/session-projection-cache/pac.at`、`src/{cache_spec,index}.at`（2/2 源文件）、`tests/session_projection_cache.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/session/session-projection-cache/src/{spec,index}.toml`、`tools/dsh/probes/session-projection-cache{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["078"]`）、`tests/test_dsh_078_session_projection_cache.py`、`docs/plans/078-dsh-session-projection-cache.md`
- **独立复审会话**：`d03e9574-b0e7-410d-a9ba-e1c17e2d10ee`（只读 `self` subagent）

## R1 复审（基线 `e7a3eed`）

- **判定**：`VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 8`）
- **核验要点**：
  1. **上游 blob 与契约一致**：全部 5 项上游 blob SHA（`package.json`, `src/index.ts`, `src/spec.ts`, `tests/cache.spec.ts`, `tests/fixtures.spec.ts`）精确匹配冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`；`upstream/dsh.lock` 与 2 份 TOML 映射 `rust_ffi = false`、`status = "ported"`、`scc_deferred_sources = []`，宿主定时器接缝登记于 `index.toml` `[gaps].host_timer_loop`。
  2. **语义逐行对齐**：
     - `cache_spec.at`：`checkpointRow`（`ver >= 0`, `seq >= -1` 保留 `-1` 未品牌化并对 `>= 0` 调 `session_seq`，`is_json_value` 零克隆校验）、`checkpointIdentity`（可选 `formatVersion`/`cwd`/`isSeeded`/`inheritedEventCount`、`session_log_offset` 品牌化、必填 `createdAt`）、`checkpointRecord`（`define_data_descriptor` 保留 `__proto__`/`constructor` 不透明键）、`projectionCacheDomainSpec`（`name: "session_projcache"`, `version: 7`, `compatibleVersions: [3,4,5,6]`, `invalidRecords: "backup-and-skip"`, `layout: "per-record"`）。
     - `index.at`：`identityOf` 拒绝未播种非零 `inheritedEventCount`、`lifecycleIdentityMatches`/`currentLifecycleMatches`/`predecessorIdentityMatches`/`identityMatches`、`viewRecord`（自有键过滤 + `has_as_of` 保留 `seq == -1` + 最低水位线）、`cachedSnapshot`/`cachedPredecessorTitle`（仅 `["title"]`）、`hydratePrepared`（异常回退 `{}`）、`write`（同步 `checkpoint` + `markClean` 先于 `await flush`、`snapshot_json_value` 失败以 `TypeError` 拒绝）、`coldSnapshot`（失败软写回日志告警）、`installWritePath`（`turn/end`, `session/created`, `session/disposed`, 计数阈值、定时器接缝、LIFO 销毁顺序先清定时器再关域）、`Config` Schema 与 `static inject`。
  3. **纯净度与仓规**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、全部跨包导入经 `<pkg>.index.*` 桶入口、`JsCallable`（`PcSpecCb`, `SpcCb`, `SpcTCb`）全部严格 `<= 2` 字段、`TAG_*` 常量匹配 `vendor/cosmokit/src/misc.at:5-20`、12 份变动文件全 LF-only、`wt-guard: clean`。
  4. **收据核对**：`p078_src/source-check.json` 与 `p078_cmp/compare-receipt.json` 中 4 份 SHA-256（`index.at` `8bce0b034c0c...`, `cache_spec.at` `82121af95913...`, `session_projection_cache.spec.at` `f2ea3d867e04...`, `session-projection-cache.ts` `b1874e1350c0...`）与提交 `e7a3eed` 完全一致；全部 8 exits 为 `0`，`vitest=48/48`, `pending=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `binary_sha256=7dd0cc5a586b587b...`。
  5. **变异与回归**：`tests/test_dsh_078_session_projection_cache.py` `3/3 OK`（2 负控 + 5 语义变异全击杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`，跨计划回归 `077` (`57/57`)、`075` (`81/81`)、`071` (`32/32`)、`053` (`81/81`) 全绿。

## Non-Blocking Notes（8 项）

1. **[N1]** `cache_spec.at:46` 与 `index.at:66` 使用字面量 `1` 而非具名 `TAG_NULL = 1`（值与 `JS_NULL = 1` 一致）。
2. **[N2]** `spc_make_type_error`（`index.at:442-447`）构造含 `name: "TypeError"`/`message` 的普通对象（`cordis.index` 仅暴露 `Error` 构造），未继承 `TypeError.prototype`。
3. **[N3]** `spc_err_str`（`index.at:138-152`）对非对象非字符串异常回退 `"error"`。
4. **[N4]** `cache_spec.at:177` / `index.at:390` 使用 `own_keys()`（对 JSON 对象与对象字面量等同可枚举键）。
5. **[N5]** 默认定时器接缝 `spc_fire_next_timer()` 按 FIFO 弹队列首项，未按 `delay_ms` 排序。
6. **[N6]** `docs/plans/078-dsh-session-projection-cache.md:3` 复审时仍为 `进行中`（已于收尾提交改为 `已完成`）。
7. **[N7]** `pc_is_safe_int_min` 与 `spc_is_num` 将 `JS_NEG_ZERO` 视为非法数值，对 JSON 检查点更严格安全。
8. **[N8]** 单测/契约/回归结果引用已运行收据，只读复审未重复执行。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 8
```
