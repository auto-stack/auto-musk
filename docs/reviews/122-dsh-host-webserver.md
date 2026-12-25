# PLAN-122 独立复审记录

- **复审对象**：`plan-122-dev` @ `962b656`（基线 `58dff67`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **复审代理**：独立只读 `self` 子代理（`95139e3b-6a05-4b1d-a251-32b558fc0856`）
- **结论**：**`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 分项结论

1. **Git 卫生与纯度 — PASS**：11 个变更文件（`+2624/-0`）、零 `.rs`、零 `.pyc`、零 CRLF、零禁用 token，跨包导入全部走 `.index.*` barrel，`verify.py` 改动严格限定新增 `PLAN_SPECS["122"]`。
2. **上游一致性 — PASS**：全部 4 个上游 blob 哈希精确匹配。`injections.at` 完整对齐 6 类注入行、`escapeHtmlAttribute`、JSON `<` 转义、大小写不敏感 `<head>`/`<body>` 拼接（排除 `<header>`）、无 head/body 兜底与 `READY_MARKUP`；`index.at` 完整对齐 IPv4/IPv6/mixed-dotted-quad/IPv4-mapped/`%zone` 解析、`withHexTail`、RFC 5952 格式化、`config_schema`/`resolve_config`（含 `tls: null` 透传、通配符/非法地址拒绝）、`WebServer` getter、`getOrigin()` 错误顺序、路由/upgrade/fallback 注册冲突与释放、`readResource`（405 先于匹配、exact→最长 prefix 含 `/` 边界→fallback→404、`HEAD` 取消并剥离 body）及 `tapIndex`/`applyIndexTaps`/`collectIndexInjections`/`renderIndex`；`[gaps]` 诚实记录 Node TCP/TLS/gzip/upgrade 运行时与 `schemastery` transform 回调派发差异。
3. **来源映射与锁文件 — PASS**：`injections.toml`（3 符号）与 `index.toml`（6 符号）字段完整，`upstream/dsh.lock` `[leaves."122"]` 中 `scc_deferred_sources = []`、`depends_on = ["010", "022", "027", "044"]`、导入清单与上游 AST 完全一致。
4. **双端探针、验证与变异测试 — PASS**：复审期间复跑 `check-source 122` PASS（`manifests=397 vendor=9 symbols=9`）与 `compare 122` PASS（`vitest=19/19 auto_cases=4 traces=8 bin_sha256=2246c89e3ca1dd89`）；双端探针 4 用例 / 8 步骤完全对称；5 项语义变异锚点唯一且全击杀。

## 非阻塞发现（4 项，留作后续优化）

1. `packages/host/webserver/src/index.at:859-864`（`dispose_map_entry`）— 使用 `set_str(path, JsVal.of_undefined())` 而非删除属性，高频率不同路径注册/释放会保留键。
2. `packages/host/webserver/src/index.at:879-905`（`read_resource`）— `responder.resource(...)` 同步抛错时未转为 rejected Promise。
3. `packages/host/webserver/src/index.at:647-670`（`ws_extract_pathname`）— 未执行 dot-segment 与百分号归一化（不同于 `new URL(url).pathname`）。
4. `packages/host/webserver/src/injections.at:43-45` 与 `src/index.at:781-785` — `inj_is_ws_cp` 仅覆盖 ASCII 空白，`ws_has_resource_prop` 使用 `has_own("resource")` 而非原型链 `in` 检查。
