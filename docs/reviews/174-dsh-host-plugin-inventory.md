# PLAN-174 独立复审报告：`@deepseek-ai/dsh-host-plugin-inventory`

- **Reviewed Commits**: `2fa65a5`（首轮 `BLOCK`：1 阻塞）→ `c30cee7`（次轮 **`PASS`**，0 阻塞）
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`b4447a98-8a54-47a3-8021-0a363ddbb1c3`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 首轮阻塞问题与修复（`c30cee7`）
- **原阻塞项**：`packages/host/plugin-inventory/src/index.at` 的 `read_plugin_inventory` 在 `try/catch` 之外调用 `pi_loop_entries(st)`，导致 `pi_build_entry` / `pi_finish_presets` 等同步抛错直接逸出而非返回 rejected Promise。
- **修复**：将 `st` 构造与 `result_p = pi_loop_entries(st)` 移入 `try/catch`，所有入口路径同步抛错均收敛为 `promise_reject(err_v)`。次轮复审确认完全关闭且 5/5 变异锚点未变。

## 检查项与结论
1. **上游锚点与 Blob 一致性**：`package.json` (`1fe2160f2aabe0430ffbc441eff915accaa3e8e7`)、`src/types.ts` (`c79de21ec1be4699e00b4647819e9f4686d94012`)、`src/index.ts` (`a47c673ba9e4ab15039c67fabf2cfe5dd9a09ea7`)、`tests/inventory.spec.ts` (`6e022ea92281a4d7fae6c971bc8412ca95c3a245`) 全部与 lock/map 一致。
2. **源码等价性**：7 个类型标记、`plugin_entry_id`、`pi_fiber_phase`（`0`～`5` 映射）、`read_plugin_inventory`（`group` 过滤、数组/迭代器收集、`pluginPackages.metaOf`、失败 fiber `await` + `Error.message`/自定义 `toString`、`managementAvailable`、`agentPresets.compositionInventory` 剥离 `fiberState`）、`PluginInventoryGateway`（`inject=['loader']`、`'pluginInventory'`、`REMOTE_METHOD_DESCRIPTOR`）全部对齐。
3. **纯净度、并发隔离与验证证据**：
   - 0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token、跨包导入均走 `*.index.*` barrel。
   - `[leaves."174"]`（`scc_deferred_sources = []`）与 `PLAN_SPECS["174"]` 严格位于 `"173"` 与 `"201"` 之间。
   - `check-source 174`: `PASS`（`manifests=397 vendor=9 symbols=10`）；修复前 `tests.test_dsh_174_host_plugin_inventory` `4/4 OK`（`1016.428s`，5/5 变异击杀）；修复后 `compare 174`: `PASS`（`vitest=9/9`, `auto_cases=3`, `traces=6`, `bin_sha256=0e9f21c2bf9025d9`）。

## 非阻塞备注（6 项）
1. `index.at:105-133`：`pi_err_diagnostic` 对 `null`/`undefined`/`bool`/`float` 返回 `""` 且按 `name`+`message` 识别 `Error`。
2. `index.at:194-197, 221-224`：`entry.options.group` 与 `entry.disabled` 采用严格布尔检查。
3. `index.at:140-166`：`pi_collect_entries` 支持数组与 `.next()` 迭代器（未检查自定义 `Symbol.iterator`）。
4. `index.at:437-478`：`PluginInventoryGateway` 原型链与现有 `settings-controller` 惯例一致。
5. `pac.at` 含镜像上游 `peerDependencies` 的 `dsh_brand` 声明。
6. 归档计划已更新为最终实测状态。
