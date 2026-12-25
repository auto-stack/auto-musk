# PLAN-121 独立复审记录

- **复审对象**：`plan-121-dev` @ `68c8000ac4c60aa790ce9b8146f962c2cefddebd`（基线 `54e9b16`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **复审代理**：独立只读 `self` 子代理（`84fe9d2d-ba27-429e-8174-9bb23c317749`）
- **结论**：**`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 分项结论

1. **Git 卫生与纯度 — PASS**：11 个变更文件、零 `.rs`、零 `.pyc`、零 CRLF、零禁用 token，跨包导入全部走 `.index.*` barrel。
2. **上游一致性 — PASS**：`types.at` 全部 8 个 wire-safe 类型完整对齐并重导出；`index.at` 完整对齐 `AuthorizationError`/`AuthorizationDeclinedError`、`AuthorizationService`（`registerFlow`/`list`/`describe`/`cancel`/`begin`、防重复/防并发、预取消跳过、`committing` 保护、拒绝错误穿透重包装、`Promise.race` 孤儿吞错、`NOT_COMMITTED` 双重守卫、`authorization/settled` 同步/异步异常隔离）。
3. **来源映射与锁文件 — PASS**：全部 4 个上游 blob 哈希精确匹配，`scc_deferred_sources = []`，`depends_on = ["010", "027", "048", "080"]`。
4. **双端探针与变异测试 — PASS**：TS 探针使用原生 Cordis `Context`；`case_2` `NoCommit` 预置陈旧记录真实击杀 `auth_committed_guard_skipped`；5/5 语义变异全击杀。
5. **`verify.py` 改动范围 — PASS**：严格限定 `+54` 行仅新增 `PLAN_SPECS["121"]`。

## 非阻塞发现（6 项，留作后续优化）

1. `src/index.at:412-416` — `svc_ctor` 构造 `Context` 时未校验 `_root_id` 标签且仅传入 `ctx.js_val`。
2. `src/index.at:648, 736` — `session_commit` / `race_ok` 未将 `modifyRecord` / `describeRecord` 的同步抛错转为 rejected Promise。
3. `src/index.at:354-361` — `au_settle` 中读取 `returned.then` 位于 `try/catch` 之外。
4. `src/index.at:659` — `session_notify` 中读取 `interaction.notify` 位于 `try/catch` 之外。
5. `tools/dsh/probes/dsh-authorization.ts:17-18` — 残留未使用变量 `listeners` / `effectCleanups`。
6. `upstream/maps/packages/credentials/authorization/src/types.toml:15-25` — `[[symbols]]` 仅列 2/8 导出类型（其余 6 个均已导出）。
