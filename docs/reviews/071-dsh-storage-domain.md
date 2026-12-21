# PLAN-071 独立复审报告 · `@deepseek-ai/dsh-storage-domain`

- **复审结论**：`PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）
- **复审基线**：分支 `plan-071-dev` @ `bd3738a390c00dd7d0de614e0284a38e43cb7ce8`（对比 `main` @ `c18d81b`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/storage/storage-domain/pac.at`、`src/{error,events,domain_spec,domain,index}.at`（5/5 源文件）、`tests/storage_domain.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/storage/storage-domain/src/{error,events,spec,domain,index}.toml`、`tools/dsh/probes/storage-domain{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["071"]`）、`tests/test_dsh_071_storage_domain.py`、`docs/plans/071-dsh-storage-domain.md`
- **独立复审会话**：`c00f8e55-dad4-4ad6-a879-05c28d738a30`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价（5/5 源文件 vs `9c2670d3`）**：
   - `error.at` ↔ `error.ts`：`DomainError` 五错误码（`already-open`, `facet-unsupported`, `invalid-record`, `missing-key`, `closed`）、`Error.prototype` 继承、`name`/`message`/`code`/`cause`/`detail` 描述符及 `is_domain_error`。
   - `events.at` ↔ `events.ts`：`DomainChangedBase`、`DomainChangedPut`、`DomainChangedDeleted`、`DomainChanged` 事件载体类型。
   - `domain_spec.at` ↔ `spec.ts`：`domain_table`、`define_domain`（名称正则、非负整数版本、`compatibleVersions < version`、`layout`、`invalidRecords`、表名、`global` 拒绝 `null` 哨兵）、`descriptor_of`；文件名避开 Auto 保留关键字 `spec`。
   - `domain.at` ↔ `domain.ts`：单链串行写入、先落盘后改内存再发射事件、`unknown-state` 隔离（同步抛与异步拒绝均触发，读操作上 `closed` 优先）、`close()` 排空在途写入后再关闭单元并回调 `onClosed()`、`deleteMany` 去重与全量提交后再发射事件、`update` 队列槽位缺失键报错、`global` `null` 哨兵与惰性初始值、`TableProxy.size` / `DomainProxy.global` 守卫、`domain/changed` 同步监听器异常隔离并 `logger.warn`。
   - `index.at` ↔ `index.ts`：`PLUGIN_NAME`、`inject`、Schemastery `Config`（含 `~standard.validate`）、`DomainFacility` 预留与各类异常/加载失败清理、`backup-and-skip` 备份跳过与无 `backupRecord` 回退、`closeAll()` 快照、`plugin_apply` 去重 `ctx.inject` 与 `effect` 卸载顺序（先 `closeAll()` 后 `unmount()`）。
2. **纯净度与验证证据**：
   - 18 文件、`+3356 / -0`；零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 CRLF、`wt-guard.ps1` `clean`、全部跨包 `use` 仅经 `<pkg>.index.*`、全部 `JsCallable` 均 2 字段（`DmCb`, `DeCtorCb`, `SdCb`, `SpCb`）、`TAG_*` 对齐 `vendor/cosmokit/src/misc.at:5-19`。
   - `p071_src/source-check.json`：`manifests=397`, `vendor=9`, `symbols=7`, `scc_shared_targets=[]`, `scc_deferred_sources=[]`。
   - `p071_cmp/compare-receipt.json`：全部 `exits` `0`；`vitest=32/32`（`pending=0`）、`type_probe=0`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`a2r_dispatches=1`、`bin_sha256=be350ab9a5f19cdb`、`ts_resolved_imports` 覆盖全部 4 份运行时 `.ts`（`index.ts`, `domain.ts`, `spec.ts`, `error.ts`）。
   - `tests/test_dsh_071_storage_domain.py`：`3/3 OK`（`825.011s`，含 2 负控 + 4 语义变异）；`tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`235.751s`）；回归 `070` (`12/12`) / `069` (`26/26`) / `068` (`5/5`) / `027` (`probe`) 全部 `PASS`。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（6 项）

- **[N1]** `packages/storage/storage-domain/src/domain.at:342-369`（`tbl_entries` / `tbl_keys`）：返回快照 JS 数组而非 `IterableIterator` 对象（缺少 `.next()`）。
- **[N2]** `packages/storage/storage-domain/src/domain.at:105-128`（`dm_records_find` / `dm_records_set`）：表记录与已打开领域以线性 `{ k, v }` 数组存储（O(n) 查找），功能等价。
- **[N3]** `packages/storage/storage-domain/src/error.at:82-89`（`domain_error_create`）：`options.has_own("cause")` 不继承原型链上的 `cause`，`detail` 判 `!= undefined && != null` 而非完整真值检查。
- **[N4]** `packages/storage/storage-domain/src/domain_spec.at:136-154,174`（`define_domain`）：非字符串 `layout`/`invalidRecords` 在错误消息中格式化为空串，`global === null` 时被跳过而非解引用抛出。
- **[N5]** `packages/storage/storage-domain/src/domain_spec.at:62-76`（`sp_is_nonneg_int`）：以 `as_int()` 往返校验浮点整数，超出 `int` 范围的安全整数会被拒绝。
- **[N6]** `packages/storage/storage-domain/src/index.at:389`（`fac_open`）：路由查找仅判 `TAG_UNDEFINED`（上游 `??` 亦回退 `null`；配置 schema 已约束为字符串）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 6
```
