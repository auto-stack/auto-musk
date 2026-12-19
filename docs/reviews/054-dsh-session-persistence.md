# PLAN-054 独立复审报告 · `@deepseek-ai/dsh-session-persistence` 持久会话存储抽象、错误契约与存储校验

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`5`
- **被审提交**：`3a258f59b66f9365e285964bc2d51b5fd10b0795`（分支 `plan-054-dev`，worktree `D:/autostack/.wt/musk-054/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-054 Independent Reviewer`（`4ff69924-2e35-4fdd-82f1-9efc79fc8f14`，只读）

## 已核验通过项

- **逐行语义审计（5/5 源文件 vs 固定 RC5）**：
  - `revision.at` vs `revision.ts`（`cb037ffafcd8affe250c7f8fb3792237ab0f804b`）：`SessionPersistenceRevision` 与恒等包装保留运行时值不变。
  - `errors.at` vs `errors.ts`（`cf4acd60ccd43612c18d825cb77b9116777c9f48`）：8 项错误类精确对齐 `.name`、`.message`、`.sessionId`、`.cause`、`.location`；`new_error_with_stack(message, "")` 参数顺序与 `vendor/cordis/src/utils.at:92` 一致；`session_format_version_refusal` 文案（含破折号 `—`）与方向一致。
  - `handle.at` vs `handle.ts`（`b6a194c87d14b787df55452e50f0008b3f56337a`）：6 项类型标记齐全。
  - `storage_contract.at` vs `storage-contract.ts`（`172a59a25829235d117ef767296a8e244f721ce3`）：`assert_stored_id`、`assert_version`、`validate_stored_events`（原地 `adopt_session_event` 并返回同数组、未知非 `ignorable` 拒绝、`ignorable: true` 保留、已废弃 `request/header` `"fallback"` 拒绝、`SessionFormatUnsupportedError` 直通、其余错误包装 `SessionPersistenceCorruptionError` + `cause`）、`materialize_create_header`、`materialize_append_batch` 与 `assert_contiguous` 均精确对齐。
  - `index.at` vs `index.ts`（`951c60b31f2254d7950a3c3a450e4c0ffbc5efcc`）：完整桶再导出、7 项类型标记、`SessionPersistence.create(ctx)` 服务注册与 `identity` 唯一 Symbol。
- **`TAG_*` 常量核验**：全部模块严格对齐 `vendor/cosmokit/src/misc.at:5-19`（`TAG_FLOAT=13`、`TAG_POS_INF=14`、`TAG_NEG_INF=15`）。
- **纯净度与仓库卫生**：`packages/session/session-persistence/` 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `TODO`/`FIXME`/`HACK`/`XXX`；`src/*.at` 与 `tests/*.at` 全部跨包 `use` 仅经 `.index.*`；`NoopFn` 仅 1 字段；11 项受检文件 LF-only（`0` CRLF、`0` CR）；`wt-guard: clean`；`git status` 干净。
- **锁文件、映射、探针与测试**：`upstream/dsh.lock` `[leaves."054"]` `scc_deferred_sources == []`，7 项 blob 哈希与 `git ls-tree` 精确一致；全部 5 份 `.toml` 映射完整（无遗漏、无多余）；4 条 `[[tests]]` 标题均存在于 `storage-contract.spec.ts`；`PLAN_SPECS["054"]`（`18/18`）一致。
- **复审独立运行命令结果**：
  - `check-source 054`：`check-source PASS plan=054 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=32 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-054-3prvjdin`（exit 0）
  - `compare 054`：`compare PASS plan=054 vitest=18/18 auto_cases=4 traces=8 bin_sha256=340435b306f5780f out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-054-i5j5cdfp`（exit 0）

## 非阻塞观察（`non_blocking_findings: 5`）

1. `packages/session/session-persistence/src/storage_contract.at:45-57`：`sc_num_to_f64` 对 `TAG_NAN`/`TAG_POS_INF`/`TAG_NEG_INF` 返回 `0.0d`，拒绝行为仍正确，但错误文本会显示 `v0`（`+Infinity` 走较旧分支）。
2. `packages/session/session-persistence/src/errors.at:110`：使用字面量 `4`（`name_v.tag() == 4`）而非具名 `const TAG_STR int = 4`。
3. `packages/session/session-persistence/src/storage_contract.at:77-96`：`sc_error_to_string` 对 `name == ""` 且 `message != ""` 返回 `": " + msg_s` 而非 `msg_s`。
4. `packages/session/session-persistence/src/storage_contract.at:190`：检查 `data.tag() == TAG_OBJECT`，上游 `typeof data === 'object' && data !== null` 亦匹配数组。
5. 双端探针未单独输出 `adopt_session_event` 侧抛出 `SessionFormatUnsupportedError` 的直通轨迹（上游 Vitest 已覆盖，Auto 实现已逐行对齐）。
