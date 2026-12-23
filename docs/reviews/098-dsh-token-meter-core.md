# PLAN-098 独立复审 · `@deepseek-ai/dsh-token-meter` 核心计算（第 1/2 片）

- **复审轮次**: R1（只读）
- **被审提交**: `a5f7b13280221d7c9245773595e0d732a72d848c` (`a5f7b13`)
- **分支 / 工作树**: `plan-098-dev` / `D:/autostack/.wt/musk-098/auto-musk`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`
- **非阻塞问题**: `non_blocking_findings: 6`

## 核查要点

1. **纯 Auto 与卫生**：21 个变更文件零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 barrel 绕过，全部 LF-only。
2. **锁与映射完整性**：`upstream/dsh.lock` `[leaves."098"]` 全部 blob SHAs（manifest `d6b5c74b`、`turn-usage.ts` `56c1adc5`、test `ad3b648d` 及 6 项 `scc_peer_sources`）均与 `9c2670d3` 匹配；`1 + 6 + 5 = 12` 精确划分 `packages/llm/token-meter/src/`；7 份 TOML 与测试标题逐一对齐。
3. **语义对齐**：`estimate.at`（UTF-16 长度、`ROLE_OVERHEAD = 4`、图片剥离 `offloaded`、系统消息与工具表）、`surface_fold.at`（只读 `plan` + 原地 `commit` + 精确范围报错）、`route_pricing.at`（快路径、`priceImages` 失配报错、文件与图片结构重定价）、`turn_usage.at`（`i64` 安全整数溢出失败关闭、尝试状态机与路由去重）、`client.at`/`types.at`/`projection.at` 全部核验一致。
4. **验证与测试质量**：`token-meter-core-types.ts` 含 3 项 `@ts-expect-error`；双端探针均使用真实 `AssistantStream` 封装且 4 用例 8 轨迹全同；`PLAN_SPECS["098"]` 精确核验 `47/47`；`test_dsh_098_token_meter_core.py` 含 2 负例与 5 项非等价变异（全部锚点唯一且被探针覆盖）。
5. **债务扫描**：零 `TODO`/`FIXME`/`HACK`/`XXX`；零未使用私有函数。

## 非阻塞备注

1. `token_meter_core.spec.at:7` 有未使用的 `use cordis.index.proxy_apply`。
2. `turn_usage.at:344-347` 对非字符串 `type` 事件直接 `continue`（未置 `invalid = true`）；缺失 `turn`/`step` 经 `.as_int()` 静默转 `0`。
3. `estimate.at:45-49` 的 `estimate_structural_block` 用 `get_str` 复制图片块属性（纯对象与 `JSON.stringify` 一致，`Proxy` 会绕过 get-trap）。
4. `types.at` 未重导出 `projection.*`（仍从 `projection.at` 与 `client.at` 导出）；`types.toml`/`client.toml` 仅列本文件新声明/值符号。
5. `projection.at:5-25` 数值字段为 32 位 `int`（第 2 片实际累积投影应使用 `i64`/`JsVal`）。
6. `pac.at` 预声明了第 2 片使用的 `util_values` 与 `dsh_session_projection`（与上游 `package.json` 一致）。
