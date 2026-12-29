# PLAN-205 独立复审报告 · `@deepseek-ai/dsh-api-remote-access`（**整包闭合 7/7**）

- **最终裁决**：`VERDICT: PASS`（Round 2）
- **阻塞项**：`0`
- **非阻塞项**：`4`（Round 1 为 `5`，其中第 1 项已在 `40a532e` 修复）
- **复审对象**：
  - Round 1（`VERDICT: FAIL`，`1` 阻塞 / `5` 非阻塞）：`plan-205-dev @ ff4fcb0`
  - Round 2（`VERDICT: PASS`，`0` 阻塞 / `4` 非阻塞）：`plan-205-dev @ 40a532e`（`ff4fcb0..40a532e`）
- **复审代理**：`598c0a2b-049a-4dfd-a55a-5b29414e0877`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## Round 1 → 修复 → Round 2 核验结论

- **阻塞项 #1 已解决**：`packages/api/remote-access/src/client/mount.at:147` 将 `mt_gp(st, "remote.remoteAccess")` 修正为 `mt_gp(st, "remoteAccess")`，对齐上游 `packages/api/remote-access/src/client/mount.ts:154` 的 `rctx.remote.remoteAccess.follow(...)`（`"remote.remoteAccess"` 是 Cordis 服务名而非 `rctx.remote` 上的属性名）。
- **非阻塞项 #1 已解决**：`packages/api/remote-access/src/client/state.at:34` 将 `GLOBAL_KEY` 从 `"__dsh_global__"` 修正为 `"\u0000global"`，对齐上游 `packages/api/remote-access/src/client/state.ts:27`。
- **探针与 Auto 规范加固**：`tools/dsh/probes/dsh-api-remote-access.ts:269-326` 与 `packages/api/remote-access/tests/dsh_api_remote_access.spec.at:299-318,690-698,755-757` 的 fake `$stream` 已实际调用 `opts.open(ac.signal)` 与 `opts.ended(true/false)`，并统计 `remote.remoteAccess.follow` 调用次数（`followCalls`）；`auto-traces.jsonl` 与 `ts-traces.jsonl` 在 `case_4_when_allowed_and_mount` 第 2 步逐字节一致：
  - `followCalls: 1`
  - `endedTrueMsg: "Remote access stream ended without a terminal result"`
  - `endedFalseMsg: "Remote access stream ended before its opening snapshot"`
- **变异防线加固**：`tests/test_dsh_205_api_remote_access.py:126-131` 新增第 6 项唯一锚点变异 `wrong_remote_access_prop_key`，回退 `mt_gp(st, "remoteAccess")` → `mt_gp(st, "remote.remoteAccess")`，已被 `"TS vs Auto divergence"` 击杀。
- **范围与纯净度**：`git diff --stat 3cb3815..40a532e` 共 22 个文件（`+3927 -0`），`tools/dsh/verify.py` `+52 -0`、`upstream/dsh.lock` `+68 -0`，零改动其他计划；`packages/api/remote-access/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
- **验证回执**：
  - `check-source 205`：`PASS plan=205 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=25`
  - `compare 205`：`PASS plan=205 vitest=40/40 auto_cases=4 traces=8 bin_sha256=cdccc616d7401450`
  - `tests.test_dsh_205_api_remote_access`：`Ran 4 tests in 1220.582s — OK`（6/6 变异全部被 `"TS vs Auto divergence"` 击杀）

## 残留非阻塞发现（4）

1. `packages/api/remote-access/src/client/when_allowed.at:62-74`：`wa_to_error` 对非 Error 且非 string/int/bool 的值回退为 `"error"`，而非 JS `String(error)`。
2. 探针/Auto 规范除 `opts.open`/`opts.ended` 外的覆盖缺口：`whenAllowed` 晚到 `INACTIVE_EFFECT` 抑制、可迭代逆序释放、非 Error 微任务重抛；`RemoteAccessService` `explain()` 抛错与 `webserver/index-inject` 钩子。
3. 多处对调用方传入或内部已类型化字段使用未守卫 `.as_str()`（`client/mount.at:122,130-132`、`client/state.at:352,355`、`index.at:891` 及 Round 1 记录的内部字段）。
4. `packages/api/remote-access/src/index.at:280-294`：`ra_same_resource` 对非整数数值 ID 回退到 `same_ref`。
