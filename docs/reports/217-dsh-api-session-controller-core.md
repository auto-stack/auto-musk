# PLAN-217 交付报告 · `@deepseek-ai/dsh-api-session-controller` Host 基础与子控制器模块（第 1 批，10/40）

- **状态**: `completed`
- **上游锚点**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **包**: `@deepseek-ai/dsh-api-session-controller`（manifest blob `66a868209fb7e4ea973fc9852d7bfe4df80837c0`）
- **开发分支**: `plan-217-dev`（基于 `68c86a9`）
- **复审结论**: [Round 2 PASS](../reviews/217-dsh-api-session-controller-core.md)（`blocking_findings: 0`, `non_blocking_findings: 7`）

## 交付范围（10/40 源码文件，纯 Auto / 零 `.rs` / 零 FFI）

| 上游文件 | Auto 目标 | 上游 blob |
|:---|:---|:---|
| `types.ts` | `packages/api/session-controller/src/types.at` | `49cd7c0f9d1d36b0d05af5a90dc30fe4cbc34392` |
| `remote-events.ts` | `packages/api/session-controller/src/remote_events.at` | `f9112e9e1fb6d0fd96a315d77285b4bb8ddcfc80` |
| `archived-session-gate.ts` | `packages/api/session-controller/src/archived_session_gate.at` | `b1f556b397b330871b804bb5383f8d0c484601d6` |
| `assistant-stream.ts` | `packages/api/session-controller/src/assistant_stream.at` | `b34ec2ed73afaef69954d7b92e53422ac721b4ba` |
| `catalog.ts` | `packages/api/session-controller/src/catalog.at` | `842f15429f8ed48042bff4724e8f250ea489cdb8` |
| `continuation.ts` | `packages/api/session-controller/src/continuation.at` | `3be2a2be1d05090948912bc44a7b8fcd5a6579d7` |
| `control.ts` | `packages/api/session-controller/src/control.at` | `7a9d04021ef7f561fa44f1aeb7b7cf5bd0b62e2e` |
| `file-references.ts` | `packages/api/session-controller/src/file_references.at` | `44d3417928b033fec8191fa51c1e0bb51f99739a` |
| `media-references.ts` | `packages/api/session-controller/src/media_references.at` | `7effd7a18e81836fdee4780e01c241a557872ac9` |
| `history.ts` | `packages/api/session-controller/src/history.at` | `91cc3508da3890746d6d2b50ab00bf096eb9d542` |

其余 30 个源码文件登记于 `upstream/dsh.lock` `[leaves."217"].scc_deferred_sources`。

## 验证结果

- `check-source 217`: PASS（`manifests=397`, `vendor=9`, `symbols=23`）。
- `compare 217`: PASS（6 份上游 unit host spec：`vitest=64/64`, `pending=2` [Windows symlink 排除 + FIFO `skipIf`], `total=66`；完整 10 模块 TS 类型探针开启 `exactOptionalPropertyTypes: true` 并通过 `ts_typeprobe_dts_refs` 编入 `vendor/{schemastery,loader,include}` `.d.ts`；4 用例 / 8 轨迹双端逐字节一致）。
- `python -B -m unittest tests.test_dsh_217_api_session_controller_core -v`: `Ran 4 tests in 2454.632s — OK`（8/8 变异均因 `TS vs Auto divergence` 被击杀；首轮 `history_skip_source_group_start` 存活后已在双端 probe 补入 `pgSrc = paginate(evs, 3, 1, 5)` 覆盖 `sourceEventSeqs` 分组回退）。
- 纯度核验：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接。

## Rebase 提交映射（rebase 至 `main @ d4b5744`）

`git range-diff 68c86a9..e11151d main..plan-217-dev` 全部 3 条提交均为 `=`（补丁逐条等价）：

| 旧提交（基线 `68c86a9`） | 新提交（基线 `d4b5744`） | 说明 |
|:---|:---|:---|
| `cb172e1` | `7ef3b70` | `feat(dsh): port @deepseek-ai/dsh-api-session-controller host base (PLAN-217)` |
| `43b8f16` | `520ad11` | `fix(dsh): resolve PLAN-217 review findings (async/UTF-8 parity)` |
| `e11151d` | `34d7cba` | `docs(plan-217): archive review, report, and roadmap`（随后 `--amend` 补录本表） |
