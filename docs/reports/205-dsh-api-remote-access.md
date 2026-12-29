# PLAN-205 交付报告 · `@deepseek-ai/dsh-api-remote-access`（**整包闭合 7/7**）

- **状态**：已完成并归档（2026-12-29）
- **实现与修复提交**：`ff4fcb0`（初始移植）+ `40a532e`（复审修复，`plan-205-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/api/remote-access/src/{types,snapshot,index,client/state,client/when_allowed,client/mount,client/index}.at`（`scc_deferred_sources = []`，**整包闭合 `@deepseek-ai/dsh-api-remote-access` 7/7 源文件**）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/remote-access/src/types.at` | `packages/api/remote-access/src/types.ts` | `c598ee60a291643293038fe845f130c6c698c02d` |
| `packages/api/remote-access/src/snapshot.at` | `packages/api/remote-access/src/snapshot.ts` | `ad3a490205a2294afbd0083a76d68b67fcfbc99c` |
| `packages/api/remote-access/src/index.at` | `packages/api/remote-access/src/index.ts` | `98ee668ca4eff322105ec004d48f869dc05c5dc3` |
| `packages/api/remote-access/src/client/state.at` | `packages/api/remote-access/src/client/state.ts` | `b0ee02b40058b9579da0b26d69ea5214be89e09a` |
| `packages/api/remote-access/src/client/when_allowed.at` | `packages/api/remote-access/src/client/when-allowed.ts` | `e1c2ba890ca35c7b8b7363defb53955f3aed1149` |
| `packages/api/remote-access/src/client/mount.at` | `packages/api/remote-access/src/client/mount.ts` | `68b868a8a798a085c513f76889868f9db69255e3` |
| `packages/api/remote-access/src/client/index.at` | `packages/api/remote-access/src/client/index.ts` | `f3e5123b5b7fadb266e8eb5595dd188359c38152` |

- `package.json` blob：`32cf8855d2b0dc9d53e4fb967b800b3f5608f088`
- `remote-access.host.spec.ts` blob：`101991e0c4a268e2c58757a21392dbc021e761ea`
- `client-access.client.spec.ts` blob：`5a70579b01b3b1cdf5c4fc0e813c4670968dc47f`

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 205` | `PASS plan=205 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=25` |
| `compare 205` | `PASS plan=205 vitest=40/40 auto_cases=4 traces=8 bin_sha256=cdccc616d7401450` |
| `tests.test_dsh_205_api_remote_access` | `Ran 4 tests in 1220.582s — OK`（6/6 变异全部被 `"TS vs Auto divergence"` 击杀，含复审补加的 `wrong_remote_access_prop_key`） |
| 差异与纯净度 | `git diff --stat 3cb3815..40a532e`：`22 files changed, 3927 insertions(+)`（`tools/dsh/verify.py` `+52 -0`、`upstream/dsh.lock` `+68 -0`）；`packages/api/remote-access/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` |
| 独立复审 | Round 1 `FAIL`（`ff4fcb0`，1 阻塞 / 5 非阻塞）→ 修复 `40a532e` → Round 2 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 4`，见[复审](../reviews/205-dsh-api-remote-access.md)） |

## 关键实现与闭环

1. **宿主权限与快照流（`types.at` / `snapshot.at` / `index.at`）**：实现 `RemoteAccessService`、`allows`/`decide`/`explain`（含 `no-allow` / `policy-failed` / `locked` / `no-delete` 分流与重复 principal 拒绝）、`event:` 动作过滤、基线与增量 `baseline`/`upsert`/`remove` 快照流及 pre-abort 拒绝、`__DSH_REMOTE_ACCESS__` 注入键。
2. **客户端状态与挂载（`client/state.at` / `client/when_allowed.at` / `client/mount.at` / `client/index.at`）**：实现 `parseSnapshot` / `replace` / `update` / `unavailable`（`owner` 保留与 `GLOBAL_KEY = "\u0000global"` 哨兵）、`whenAllowed` 守卫（安装/销毁顺序与异常传播）、`mount` 接入 `remote.$mount` 与 `remote.$stream`（修复 Round 1 阻塞项：`rctx.remote.remoteAccess.follow(...)` 属性名由 `"remote.remoteAccess"` 修正为 `"remoteAccess"`，并在 `case_4` 探针中实测 `followCalls: 1` 及 `ended(true/false)` 文案）。
3. **缺口记录**：`upstream/maps/packages/api/remote-access/src/client/index.toml` 的 `[gaps].generated_remote_and_global` 记录 `@deepseek-ai/dsh-api-remote-access/remote` 生成声明与 `webserver/index-inject` 边界。
4. **后续推进**：`@deepseek-ai/dsh-api-gateway`（12/12）与 `@deepseek-ai/dsh-api-remote-access`（7/7）均已整包闭合，可继续推进 Desktop 直连关键路径下一包（如 `@deepseek-ai/dsh-util-time` 或 `packages/api/*-controller`）。
