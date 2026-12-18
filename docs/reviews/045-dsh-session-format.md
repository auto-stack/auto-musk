---
plan: PLAN-045
plan_id: PLAN-045
plan_revision: 1
stage: review
task_id: T-06
commit: 632ff5e27d2d9ac44fc155c5c29b6694832d7f07
reviewed_commit: 632ff5e27d2d9ac44fc155c5c29b6694832d7f07
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 3
reviewer: Independent Reviewer (a529964b-2019-4399-8fa2-8041d5e85bd1)
reviewed_at: 2026-12-18
---

# PLAN-045 独立复审报告 · Session Format 格式基础包（`@deepseek-ai/dsh-session-format`）

> **复审结论**：**`outcome: pass`**（首轮独立只读复审于提交 `632ff5e27d2d9ac44fc155c5c29b6694832d7f07` 一次通过：**`blocking_findings: 0`**，**`non_blocking_findings: 3`**）。

- **Plan**：[045-dsh-session-format.md](../plans/archived/045-dsh-session-format.md)
- **Worktree**：`D:/autostack/.wt/musk-045/auto-musk`（分支 `plan-045-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-session-format` 全部 8 份源文件（`src/{catalog,chain,context,error,filename,index,json,types}.ts`，`scc_deferred_sources = []`），对应 4 份 Vitest spec（`catalog.spec.ts` 11、`chain.spec.ts` 8、`filename.spec.ts` 2、`json.spec.ts` 10）实测 **`31/31`** 通过、`0` 跳过。

---

## 1. 复审核查要点

1. **Git 基线与工作树洁净**：
   - 复审基线 `632ff5e27d2d9ac44fc155c5c29b6694832d7f07`（25 files changed, 4423 insertions, 2 deletions），复审前后 `git status --short` 均为空；`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-045/auto-musk` 输出 `clean`。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock) `[leaves."045"]`（主入口 `packages/session/session-format/src/index.ts`、`7` 条 `scc_peer_sources`、`scc_deferred_sources = []`）与 8 份 TOML 映射（共 `37` 符号、`rust_ffi = false`）一致。
2. **源码 1:1 语义核验**：
   - [`error.at`](../../packages/session/session-format/src/error.at)：`get_sf_unsupp_proto()` 继承自 `get_sf_error_proto()`，`is_session_format_error` 对两类异常均返回 `true`，`attach_error_cause` 保留 `{ cause }` 选项。
   - [`json.at`](../../packages/session/session-format/src/json.at)：`is_session_format_json_object`、`session_format_count`、`session_format_safe_integer`、`session_format_version` 严格拒绝 `-0`、`NaN`/`±Infinity` 及超出 `[-9007199254740991.0d, 9007199254740991.0d]` 或含小数部分数值；`snapshot_session_format_json` 经 `util_values.index` 深度快照并冻结（保留 `__proto__` 与 DAG），`snapshot_session_format_header` 校验 `version`/`id`/`createdAt`/`isSeeded`/`delegationDepth`。
   - [`filename.at`](../../packages/session/session-format/src/filename.at)：`session_format_log_filename` 对 `0` 生成 `session.jsonl`，对正安全整数生成 `session.v<N>.jsonl`；`parse_session_format_log_filename` 拒绝 `.v0`、前导零（`.v01`）、压缩后缀及超 `9007199254740991i64` 值。
   - [`context.at`](../../packages/session/session-format/src/context.at)：`SessionFormatEventCollector` 支持 `emitEvent` 与展开数组和 `[Symbol.iterator]` 可迭代对象的 `emitRun`。
   - [`chain.at`](../../packages/session/session-format/src/chain.at)：`define_session_format_migration` 校验非空字符串 `name` 与相邻 `to_i == from_i + 1i64` 并冻结副本；`create_session_format_chain` 检测重复 `fromVersion`、重复 `name`、缺口（`SessionFormatUnsupportedMigrationError`）与多余未来边；`migrateHeader` 与 `createStream` 传递 `"decoded"`/`"transformed"`、`head->tail` 逆序构建下游上下文、校验 `headerInheritedEventCount` 前后一致，并将非不支持迁移异常包装为带 `{ cause }` 的 `SessionFormatUnsupportedMigrationError`（同时原样透传已有不支持错误）。
   - [`catalog.at`](../../packages/session/session-format/src/catalog.at)：`create_session_format_catalog` 验证 `0..currentVersion` 编解码器完整性；`readHeader` 返回全部 4 类冻结状态；`createRestore` 分别处理当前与迁移路径及 `validation: "current"` / `"transformed"`；`finish_decoder` 与 `restore_current_version` 校验 cut 与版本一致；`encodeCurrentHeader` 与绑定 `this_arg` 的 `encodeCurrentEvent` 与上游行为对齐。
3. **纯 Auto 与禁止项扫描**：
   - `packages/session/session-format` 下 0 `.rs`、0 `use.rs`、0 `extern "C"`；跨包 `use` 严格经过 `cosmokit.index.*`、`cordis.index.*`、`util_values.index.*` 桶；全部 `JsCallable` 至多 2 字段（`op Str`, `state JsVal`）并实现 `clone_cb()`；0 处 `!x.method()` 优先级隐患或 `A2X_RT_BUDGET` / `RUST_MIN_STACK` / `/STACK:` 绕过。

---

## 2. 复审实测结果（于提交 `632ff5e27d2d9ac44fc155c5c29b6694832d7f07` 基线）

- `python -B tools/dsh/verify.py check-source 045 --repo D:/github/deepseek-harness`：PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37`）。
- `python -B tools/dsh/verify.py compare 045 --repo D:/github/deepseek-harness`：PASS（`vitest=31/31`, `vitest_pending=0`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=988c6268a11bee0f`）。
- `python -B -m unittest tests/test_dsh_045_session_format.py -v`：`Ran 3 tests in 498.812s — OK`（含 2 项负控与 4 项语义变异）。
- 回归与守卫：`compare 036`（`102/102`）、`compare 044`（`37/37`）、`tests/test_dsh_011_verify_contract.py`（`4/4 OK`）与 `wt-guard.ps1`（`clean`）全部通过。

---

## 3. 非阻塞记录（`non_blocking_findings: 3`）

1. `packages/session/session-format/src/error.at:149-164`（`session_format_error_detail`）：读取任意 `TAG_OBJECT` 的 `.message` 而未严格判 `instanceof Error`，对数字/`null`/`undefined`/无消息对象回退 `"unknown error"`，而上游使用 `error instanceof Error ? error.message : String(error)`；不影响 RC5 用例。
2. `packages/session/session-format/src/chain.at:57-84`（`json_quote_str`）：转义 `"`/`\`/`\b`/`\f`/`\n`/`\r`/`\t`，未按 `\u00xx` 转义其余 `< 0x20` ASCII 控制字符。
3. `packages/session/session-format/src/chain.at:282` 与 `catalog.at:255`（`restore_current_version`）：调用 `validated_num_to_i64(ver_v)` 对非数字返回 `0i64`，仅当 `currentVersion == 0` 且自定义 restorer 返回非数字版本时存在差异。
