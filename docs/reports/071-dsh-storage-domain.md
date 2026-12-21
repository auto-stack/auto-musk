# PLAN-071 交付报告 · `@deepseek-ai/dsh-storage-domain`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-storage-domain`（整包闭合 `5/5`；`scc_deferred_sources = []`；解锁 170 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/071-dsh-storage-domain.md) · [复审](../reviews/071-dsh-storage-domain.md) · [index](../../upstream/maps/packages/storage/storage-domain/src/index.toml) / [domain](../../upstream/maps/packages/storage/storage-domain/src/domain.toml) / [spec](../../upstream/maps/packages/storage/storage-domain/src/spec.toml) / [error](../../upstream/maps/packages/storage/storage-domain/src/error.toml) / [events](../../upstream/maps/packages/storage/storage-domain/src/events.toml)

## 交付内容

- `packages/storage/storage-domain/pac.at`：纯 Auto 包定义，仅依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_storage`。
- `packages/storage/storage-domain/src/error.at`：`DomainError` 五错误码、原型继承、`cause`/`detail` 描述符及 `is_domain_error`。
- `packages/storage/storage-domain/src/events.at`：`DomainChangedBase` / `DomainChangedPut` / `DomainChangedDeleted` / `DomainChanged` 事件载体。
- `packages/storage/storage-domain/src/domain_spec.at`：`domain_table`、`define_domain`、`descriptor_of`（避开 Auto 保留字 `spec`）。
- `packages/storage/storage-domain/src/domain.at`：`DomainImpl` / `KvTableImpl`（写入链串行、`unknown-state` 隔离、`close()` 排空、`deleteMany` 去重、代理守卫、`domain/changed` 异常隔离）。
- `packages/storage/storage-domain/src/index.at`：`PLUGIN_NAME`、`inject`、Schemastery `Config`、`DomainFacility`（路由、校验、`backup-and-skip`、预留清理、`closeAll()` 快照）、`storage_domain_plugin`。
- `packages/storage/storage-domain/tests/storage_domain.spec.at`、`tools/dsh/probes/storage-domain{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."071"]` + 4 `scc_peer_sources`）、5 份映射 TOML（`index.toml` 含 `[package_imports]`）、`tools/dsh/verify.py`（`PLAN_SPECS["071"]`）、`tests/test_dsh_071_storage_domain.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 071` | PASS（`manifests=397`, `vendor=9`, `symbols=7`, `scc_deferred_sources=[]`） |
| `verify.py compare 071`（基线 `bd3738a`） | PASS（`vitest=32/32`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=be350ab9a5f19cdb`） |
| `tests/test_dsh_071_storage_domain.py` | `3/3 OK`（`825.011s`；含 2 负控 + 4 语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`235.751s`） |
| 跨计划回归（`070`/`069`/`068`/`027`） | 全部 PASS（`12/12`, `26/26`, `5/5`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 6`） |

## 排障记录

1. `spec`、`routes` 为 Auto 保留字：将 `src/spec.at` 重命名为 `src/domain_spec.at`（同步更新 `index.at`、`spec.toml`、`dsh.lock`、`test_dsh_071_storage_domain.py` 与计划文档），将局部变量重命名为 `dom_spec`/`route_map`/`slot_desc`/`layout_s`/`msg_v`/`msg_s`。
2. 合并 `index.at` 与 `domain_spec.at` 中跨行前导 `+` 字符串拼接（避免触发 CST 解析级联报错）。
3. `js_number_to_string` 改由 `cosmokit.index` 导入；`domain_spec.at` 中 `.to_f64()` 改经 `JsVal.as_f64()`。
4. `storage_domain.spec.at` 使用 `ctx.reflect().provide(...)` 与 `ctx.events().on(...)`。
5. 防御性补强：`open_after_unit` 对 `unit.loadAll()` 同步抛错也执行 `unit.close()`；`fac_close_all` 先快照再逐一关闭。

## 后续遗留（非阻塞）

见[复审报告](../reviews/071-dsh-storage-domain.md) `[N1]`–`[N6]`。
