# PLAN-077 交付报告 · `@deepseek-ai/dsh-session-title`

- **状态**：已完成并经独立复审一次通过（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5`）
- **包名**：`@deepseek-ai/dsh-session-title`（整包闭合 `4/4`；`scc_deferred_sources = []`；解锁 47 个下游包；零 `node:*` 导入）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/077-dsh-session-title.md) · [复审](../reviews/077-dsh-session-title.md) · [index](../../upstream/maps/packages/session/session-title/src/index.toml) / [normalize](../../upstream/maps/packages/session/session-title/src/normalize.toml) / [types](../../upstream/maps/packages/session/session-title/src/types.toml) / [client](../../upstream/maps/packages/session/session-title/src/client.toml)

## 交付内容

- `packages/session/session-title/pac.at`：纯 Auto 包定义（`cosmokit`, `schemastery`, `cordis`, `util_values`, `dsh_timeout`, `dsh_brand`, `dsh_llm`, `dsh_session`, `dsh_session_projection`, `dsh_agent`）。
- `packages/session/session-title/src/types.at` & `src/client.at`：8 项领域类型导出与纯类型桶重导出。
- `packages/session/session-title/src/normalize.at`：`truncate_title_utf8`、`normalize_session_title`、`fallback_session_title`（6 阶段控制序列/空白清洗 + `i64` 安全正整数校验 + Unicode 标量 UTF-8 字节预算截断）。
- `packages/session/session-title/src/index.at`：`session_title_provider_id`、`session_title_invalid_error` / `is_session_title_invalid_error`、`title_projection_definition`、`fold_session_title`、`SessionTitleService`（`title` v1 + `titleInput` v3 投影注册、回退去重、重命名固定抗 `all-prompts`、显式刷新解钉、提供方唯一注册与严格序列校验、取消信号融合与销毁排空）。
- `packages/session/session-title/tests/session_title.spec.at`、`tools/dsh/probes/session-title{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace（含 `case_3` 下 `rename` 固定抵抗 `all-prompts` 提供方校验）。
- `upstream/dsh.lock`（`[leaves."077"]` + 3 `scc_peer_sources`）、4 份映射 TOML（`index.toml` 强制 `dsh_session.index`）、`tools/dsh/verify.py`（`PLAN_SPECS["077"]`, 7 份上游规格 `57/57` 全绿）、`tests/test_dsh_077_session_title.py`（2 负控 + 5 语义变异）。

## 验证结果（基线 `fc9a172`）

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 077` | PASS（`manifests=397`, `vendor=9`, `symbols=8`, `scc_deferred_sources=[]`, `probe_sha256=6ad9b480...`, `target_test_sha256=0304c1b4...`） |
| `verify.py compare 077` | PASS（`vitest=57/57`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=267d8bdd13f69974`） |
| `ts-resolved-imports.json` | 覆盖全部 2 份运行时 `.ts`（`packages/session/session-title/src/index.ts`, `packages/session/session-title/src/normalize.ts`） |
| `tests/test_dsh_077_session_title.py` | `3/3 OK`（`1580.734s`；2 负控 + 5 语义变异全击杀） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`277.297s`） |
| 跨计划回归（`076`/`075`/`056`/`027`） | 全部 PASS（`96/96`, `81/81`, `28/28`, `skip(probe)`；均 `traces=8`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` `prop_own_value`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking: 0`, `non_blocking: 5`） |

## 排障记录

1. `task` 为 Auto 保留字，改名为 `task_fn`；`JsVal.of_f64` 改为 `JsVal.of_float`；`Schema.number/object` 改为 `schema_number/schema_object`。
2. `nm_to_pos_int` 改用 `i64` 避免 `MAX_SAFE_INT_F64`（`9007199254740991.0d`）在 32 位 `.to(int)` 下触发 `trap:InvalidScalar`。
3. `request/header` 测试事件结构对齐上游 `{ header: { config: { provider, model } }, reason }`；`client.toml` 为纯类型重导出不含 `[[symbols]]`；`dsh.lock` 补齐 `PLAN-034` 依赖。
4. 首轮 `test_dsh_077_session_title.py` 中 `allow-pin-override-on-user-msg` 变异未被 `case_2` 击杀（无注册提供方时 `ensureFallback` 已短路）；在 `case_3`（存在 `all-prompts` 提供方 `prov-a`）补齐 `rename` + `user/message` + `request/header` 抵抗断言后，双端 `compare 077` 与全部 5 项变异 `3/3 OK` 通过。

## 后续遗留（非阻塞）

见[复审报告](../reviews/077-dsh-session-title.md) `[N2]`–`[N4]`（`[N1]` 收据已刷新，`[N5]` 文档前置依赖已补齐）。
