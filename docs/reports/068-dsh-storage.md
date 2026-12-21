# PLAN-068 交付报告 · `@deepseek-ai/dsh-storage`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-storage`（整包闭合 `4/4`；`scc_deferred_sources = []`；解锁 166 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/068-dsh-storage.md) · [复审](../reviews/068-dsh-storage.md) · [index 映射](../../upstream/maps/packages/storage/storage/src/index.toml) · [registry 映射](../../upstream/maps/packages/storage/storage/src/registry.toml) · [error 映射](../../upstream/maps/packages/storage/storage/src/error.toml) · [backend 映射](../../upstream/maps/packages/storage/storage/src/backend.toml)

## 交付内容

- `packages/storage/storage/pac.at`：纯 Auto 包定义，仅依赖 `cosmokit`、`schemastery`、`cordis`。
- `packages/storage/storage/src/backend.at`：`UNIT_NAME_RE_SOURCE`、`is_valid_unit_name`、`unit_name_re` 与 `StorageBackend`/`KvFacet`/`KvUnitDescriptor`/`KvUnit` 载体类型。
- `packages/storage/storage/src/error.at`：8 个 `StorageErrorCode`、`StorageError`（继承 `Error`、保留 `cause`）与 `is_storage_error`。
- `packages/storage/storage/src/registry.at`：`BackendRegistry`（有序注册表、诊断消息与 `same_ref` 旧释放器守卫）。
- `packages/storage/storage/src/index.at`：`storage_backend_service_key` 与 `Storage` Cordis `Service('storage')`（`mount`/`form`/`domain` 动态 getter 经 `StorageProxy` 委派、`same_ref` 旧释放器守卫）。
- `packages/storage/storage/tests/storage.spec.at`、`tools/dsh/probes/storage{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."068"]` + 3 peers）、4 份 `.toml` 映射、`tools/dsh/verify.py`（`PLAN_SPECS["068"]`）、`tests/test_dsh_068_storage.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 068` | PASS（`manifests=397`, `vendor=9`, `symbols=5`, `scc_deferred_sources=[]`） |
| `verify.py compare 068`（基线 `f60a04b`） | PASS（`vitest=5/5`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=ad4266505d7cacf8`） |
| `tests/test_dsh_068_storage.py` | `3/3 OK`（590.968s；含 2 项负控 + 4 项语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（179.738s） |
| 跨计划回归（`067`/`066`/`027`） | 全部 PASS（`29/29`, `24/24`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 3`） |

## 排障记录

1. `storage.spec.at` 初版以 `js_instanceof(st, Storage.ctor())` 校验代理壳，改用 Cordis 官方 `[Symbol.hasInstance]` 实现 `Service.has_instance(Storage.ctor(), st.share())` 后双端 8 条 trace 全匹配。

## 后续遗留（非阻塞）

见[复审报告](../reviews/068-dsh-storage.md) `[N1]`–`[N3]`。
