# PLAN-068 独立复审报告 · `@deepseek-ai/dsh-storage`

- **复审结论**：`PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）
- **复审基线**：分支 `plan-068-dev` @ `f60a04b4a3b1e6783ec6007ef7b4cd7cc3ee19e8`（对比 `main` @ `73a85f0`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/storage/storage/pac.at`、`src/{backend,error,registry,index}.at`（4/4 源文件）、`tests/storage.spec.at`、`upstream/dsh.lock`、4 份 `upstream/maps/packages/storage/storage/src/*.toml`、`tools/dsh/probes/storage{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["068"]`）、`tests/test_dsh_068_storage.py`、`docs/plans/068-dsh-storage.md`
- **独立复审会话**：`fb5e5299-55a4-423e-8363-06906898608c`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价（4/4 源文件 vs `9c2670d3`）**：
   - `backend.at`：`UNIT_NAME_RE_SOURCE`（`^[a-z][a-z0-9_]*$`）、`is_valid_unit_name`、`unit_name_re` 与 4 个结构载体类型。
   - `error.at`：8 个 `StorageErrorCode`（顺序一致）、`StorageError`（`name='StorageError'`、可枚举 `code`、`cause` 链保留）、`is_storage_error`。
   - `registry.at`：`BackendRegistry`（`register`/`get`/`names`、精确 `duplicate-backend`/`backend-not-found` 消息含 `registered: none` / `", "` 拼接、`same_ref` 旧释放器守卫）。
   - `index.at`：`storage_backend_service_key`（`storage.backend.<name>`）、`Storage` Cordis `Service('storage')`、`mount`/`form`/`domain` 动态 getter（经 `StorageProxy` 委派并保留 `Service.has_instance` 链）、精确 `duplicate-mount`/`form-not-mounted` 消息及 `same_ref` 旧释放器守卫。
2. **纯净度与验证证据**：
   - 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `fiber.root_id`、零 CRLF、`wt-guard.ps1` `clean`、全部跨包 `use` 仅经 `<pkg>.index.*`、全部 `JsCallable <= 2` 字段、`TAG_*`/`FN_CLASS`/`PROMISE_REJECTED` 对齐源码。
   - 独立复跑 `check-source 068`：`PASS`（`manifests=397`, `vendor=9`, `symbols=5`, `scc_deferred_sources=[]`, `target_sha256=68f165a8...`, `target_test_sha256=414663dc...`）。
   - `p068_cmp/compare-receipt.json`：全部 `exits` `0`；`vitest=5/5`（`pending=0`）、`type_probe=0`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`ts_resolved_imports` 覆盖全部 4 份源文件。
   - `tests/test_dsh_068_storage.py`：`3/3 OK`（590.968s）；`tests/test_dsh_011_verify_contract.py`：`4/4 OK`（179.738s）；回归 `067`/`066`/`027` 全部 `PASS`。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（3 项）

- **[N1]** `packages/storage/storage/src/error.at:74`：`options.has_own(JsKey.str("cause"))` 仅检查自有属性（与 `packages/llm/llm/src/error.at` / `packages/fs/fs/src/types.at` 约定一致）。
- **[N2]** `packages/storage/storage/src/backend.at:67`：`unit_re_test_dispatch` 对非字符串输入直接返回 `false`，未执行 JS `ToString` 强制转换。
- **[N3]** `scratch/p068_src/source-check.json` 为修正 `storage.spec.at` 的 `Service.has_instance` 之前生成的旧快照；`p068_cmp/compare-receipt.json` 与独立复跑 `check-source 068` 均匹配基线 `f60a04b4`（`target_test_sha256=414663dc...`）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 3
```
