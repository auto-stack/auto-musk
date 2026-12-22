# PLAN-078 交付报告 · `@deepseek-ai/dsh-session-projection-cache`

- **状态**：已完成并经独立复审一次通过（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 8`）
- **包名**：`@deepseek-ai/dsh-session-projection-cache`（整包闭合 `2/2`；`scc_deferred_sources = []`；解锁 40 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/078-dsh-session-projection-cache.md) · [复审](../reviews/078-dsh-session-projection-cache.md) · [index](../../upstream/maps/packages/session/session-projection-cache/src/index.toml) / [spec](../../upstream/maps/packages/session/session-projection-cache/src/spec.toml)

## 交付内容

- `packages/session/session-projection-cache/pac.at`：纯 Auto 包定义（`cosmokit`, `schemastery`, `cordis`, `util_values`, `dsh_session`, `dsh_session_projection`, `dsh_storage_domain`）。
- `packages/session/session-projection-cache/src/cache_spec.at`：`checkpoint_row_schema`、`checkpoint_identity_schema`、`checkpoint_record_schema`、`projection_cache_domain_spec`、`CheckpointIdentity`、`CheckpointRecord`（规避 Auto 保留字 `spec`；零克隆保留不透明键 `__proto__`/`constructor`）。
- `packages/session/session-projection-cache/src/index.at`：`SessionProjectionCache` `Service('sessionProjectionCache')`（`Config` Schema、`static inject`、三类必写点 `session/created`/`turn/end`/`session/disposed`、计数/时间阈值节流、`cachedSnapshot`/`cachedPredecessorTitle`、`hydratePrepared` 容错回退、`coldSnapshot` 失败软写回、可注入定时器接缝 `spc_timer_*`）。
- `packages/session/session-projection-cache/tests/session_projection_cache.spec.at`、`tools/dsh/probes/session-projection-cache{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."078"]` + 1 `scc_peer_sources`）、2 份映射 TOML（`index.toml` 强制 `dsh_session_projection.index` 并登记 `[gaps].host_timer_loop`）、`tools/dsh/verify.py`（`PLAN_SPECS["078"]`, 2 份上游规格 `48/48` 全绿）、`tests/test_dsh_078_session_projection_cache.py`（2 负控 + 5 语义变异）。

## 验证结果（基线 `e7a3eed`）

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 078` | PASS（`manifests=397`, `vendor=9`, `symbols=10`, `scc_deferred_sources=[]`） |
| `verify.py compare 078` | PASS（`vitest=48/48`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `binary_sha256=7dd0cc5a586b587b...`） |
| `ts-resolved-imports.json` | 覆盖全部 2 份运行时 `.ts`（`packages/session/session-projection-cache/src/index.ts`, `packages/session/session-projection-cache/src/spec.ts`） |
| `tests/test_dsh_078_session_projection_cache.py` | `3/3 OK`（`1985.654s`；2 负控 + 5 语义变异全击杀） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`628.307s`） |
| 跨计划回归（`077`/`075`/`071`/`053`） | 全部 PASS（`57/57`, `81/81`, `32/32`, `81/81`；均 `traces=8`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` `prop_own_value`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking: 0`, `non_blocking: 8`） |

## 排障记录

1. `index.toml` `[[tests]]` 引用需位于 `test_path`（`cache.spec.ts`），并将 `spec.toml` 补齐 `test_path`/`probe_path`/`type_probe_path`/`target_test_path`。
2. 探针 `tools/dsh/probes/session-projection-cache.ts` 不再引入裸 `zod` 或误用 `schemastery` 的 `z.number()`，改用与 Auto 镜像一致的内联 `.parse()` 校验器；`case_2` 改由子插件 fiber 持有会话并通过 `owner.dispose()` 触发 `session/disposed`。
3. `spec` 为 Auto 保留字，将 `src/spec.at` 重命名为 `src/cache_spec.at` 并将测试局部变量 `spec` 改名为 `dom_spec`。
4. 移除定时器接缝中的 `List.pop()`（触发 `graft missed`），改为单 `JsVal` 对象盒 + `arr_splice_remove_one`。
5. 将测试中的 `0.0d / 0.0d` / `-0.0d` 替换为 `JsVal.of_nan()` / `JsVal.of_neg_zero()` 以规避 `trap:DivByZero`。
6. 修正 `spc_warn` 直接在 `ctx.logger` 对象/可调用对象上调用 `.warn()`，并在 Auto 探针中通过 `ctx.logger_service().exporter(...)` 捕获告警。

## 后续遗留（非阻塞）

见[复审报告](../reviews/078-dsh-session-projection-cache.md) `[N1]`–`[N5]`、`[N7]`–`[N8]`（`[N6]` 计划状态已更新）。
