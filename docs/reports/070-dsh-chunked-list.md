# PLAN-070 交付报告 · `@deepseek-ai/dsh-chunked-list`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-chunked-list`（整包闭合 `1/1`；`scc_deferred_sources = []`；解锁 32 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/070-dsh-chunked-list.md) · [复审](../reviews/070-dsh-chunked-list.md) · [index 映射](../../upstream/maps/packages/util/chunked-list/src/index.toml)

## 交付内容

- `packages/util/chunked-list/pac.at`：纯 Auto 包定义，仅依赖 `cosmokit`、`schemastery`、`cordis`。
- `packages/util/chunked-list/src/index.at`：`CHUNK_CAPACITY = 64`、`ChunkedList`、`append_chunked_list`、`iterate_chunked_list`、`chunked_list_schema`（严格校验与递归 `previous` 验证，`parse` 与 `safeParse`）。
- `packages/util/chunked-list/tests/chunked_list.spec.at`、`tools/dsh/probes/chunked-list{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."070"]`）、`upstream/maps/packages/util/chunked-list/src/index.toml`（含 `[package_imports]`）、`tools/dsh/verify.py`（`PLAN_SPECS["070"]`）、`tests/test_dsh_070_chunked_list.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 070` | PASS（`manifests=397`, `vendor=9`, `symbols=3`, `scc_deferred_sources=[]`） |
| `verify.py compare 070`（基线 `c81e665`） | PASS（`vitest=12/12`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=0e44a93ebb454369`） |
| `tests/test_dsh_070_chunked_list.py` | `3/3 OK`（`test_02`/`test_03` 首轮通过，补齐 `[package_imports]` 后 `test_01` `91.577s` 通过；含 2 项负控 + 4 项语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（206.077s） |
| 跨计划回归（`069`/`068`/`027`） | 全部 PASS（`26/26`, `5/5`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 3`） |

## 排障记录

1. 初选 `dsh-launch-environment` 发现已在 `PLAN-034` 作为 `scc_peer_sources` 移植，立即丢弃未合并的重复分支并改迁真正未移植的 `dsh-chunked-list`。
2. `chunked-list-types.ts` 移除对外部 `zod` 的直接导入；`chunked-list.ts` 改经 `createRequire` 加载 `rc/packages/util/chunked-list` 下的固定 `zod`。
3. `upstream/maps/packages/util/chunked-list/src/index.toml` 补齐 `[package_imports]`（`cordis.index`）后，`neg2` 桶绕过负控准确拦截。

## 后续遗留（非阻塞）

见[复审报告](../reviews/070-dsh-chunked-list.md) `[N1]`–`[N3]`。
