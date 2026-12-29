# PLAN-208 交付报告 · `@deepseek-ai/dsh-client-store`（**整包闭合 2/2**）

- **状态**：已完成并归档（2026-12-29）
- **实现与修复提交**：`c0587fa`（初始移植，rebase 前 `7052ce7`）+ `9fd5117`（Round 1 复审修复，rebase 前 `fe3239f`；`git range-diff` 逐条等价，`plan-208-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/client/store/src/{contract,index}.at`（`scc_deferred_sources = []`，**整包闭合 `@deepseek-ai/dsh-client-store` 2/2**）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-172~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/client/store/src/contract.at` | `packages/client/store/src/contract.ts` | `bb4136128e712885552e0a62b93391105f4728c6` |
| `packages/client/store/src/index.at` | `packages/client/store/src/index.ts` | `09414e95e68895021df4aded5b3f42ea7f2c9c66` |

- `package.json` blob：`f0bda23d051cdcbe71bd7ff8bb23543a8de3e299`
- `tests/store.client.spec.ts` blob：`7ec53a670d1a99c9b722999a621caaab3a7127b3`

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 208` | `PASS plan=208 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=21` |
| `compare 208` | `PASS plan=208 vitest=20/20 auto_cases=4 traces=8 bin_sha256=78f2ed726c184f13`（严格 TS 类型探针 `ts_typeprobe_relaxed_any=False` PASS） |
| `tests.test_dsh_208_client_store` | 4/4 通过（`test_01`/`test_02`/`test_04` OK；`test_03_mutations_killed` 8/8 变异全部被 `"TS vs Auto divergence"` 击杀，`836.469s`） |
| 差异与纯净度 | 12 个 PLAN-208 改动/新增文件（零改动 `PLAN-163~199`）；`packages/client/store/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` |
| 独立复审 | Round 1 `FAIL`（`7052ce7`，3 阻塞 / 5 非阻塞）→ 修复 `fe3239f` → Round 2 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/208-dsh-client-store.md)） |

## 关键实现与闭环

1. **完整导出与契约（21/21 符号）**：`contract.at` 完整镜像 14 项契约类型；`index.at` 再导出并实现 `SnapshotStore`、`EngineStoreInstance`、`EngineStoreHandle`、`notify_subscribers`、`shallow_equal`、`create_snapshot_store` 与 `define_store`。
2. **`shallow_equal` 与 `notify_subscribers`**：对齐 `zustand/shallow`（`Object.is` 含 `NaN` 与 `+0`/`-0`、`[1]` vs `{ 0: 1 }` 均返回 `true`、冻结数组显式 `cs_own_keys`）；`notify_subscribers` 派发前快照监听器集合、异常隔离不饿死后续监听器。
3. **纯 Auto 写时复制 `cs_produce` 与 `cs_dev_freeze`**：基于 `vendor/cordis` `create_proxy` 惰性浅拷贝并保持未变更分支引用共享；`cs_draft_find_child` 跳过 `-1` 墓碑槽位；`cs_draft_flush_arr_children` 在 `pop`/`shift`/`unshift`/`reverse`/`sort`/`splice` 前刷写活跃子草稿；支持稳定 `sort`（含可选比较器与 `cs_str_cmp` 默认码点序）；`cs_dev_freeze` 仅冻结普通对象/数组（跳过自定义原型不透明句柄及 `NODE_ENV="production"`）。
4. **`create_snapshot_store` 与 `define_store`**：支持 `sync` 与 `raf` 批处理（含微任务回退与 `Set` 去重）、整值 JSON `localStorage` 持久化与异常隔离（保留原始字符串状态）、`defineStore` 独立实例、`scopeKey` 持久化键后缀及非致命 `clearPersisted`。
5. **文档化缺口（`[gaps]`）**：`zustand_and_immer` 与 `browser_globals_localstorage_raf` 均已登记于 `upstream/maps/packages/client/store/src/index.toml`。
6. **解锁后续**：`@deepseek-ai/dsh-client-store`（2/2）闭合后，Desktop 直连关键路径可直接解锁 **`PLAN-209`（`@deepseek-ai/dsh-api-job-controller`）** 及后续 `workspace-controller` / `terminal-controller` / `session-controller`。
