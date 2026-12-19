# PLAN-048 独立复审报告 · `@deepseek-ai/dsh-llm` 服务注册、拓扑路由与入口桶（第 3/3 片）

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`6`
- **被审提交**：`dfecef7`（分支 `plan-048-dev`，worktree `D:/autostack/.wt/musk-048/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-048 Independent Reviewer`（`4a361352-e01a-4957-a5a3-478f00451ea1`，只读）

## 已核验通过项

- **桶重导出与符号等价**：`packages/llm/llm/src/index.at:38-206` 与冻结上游 `index.ts:45-56` 在全部 11 个子模块上 100% 一致（`attribution`: 6、`brand`: 5、`error`: 22、`api_key`: 3、`types`: 43、`content`: 15、`assistant_stream`: 19、`message`: 26、`retry_policy`: 10、`assembler`: 2、`call_config`: 7）；`adapter_failure.normalize_llm_failure` 保持私有导入。
- **`LlmError` / `assertUsableApiKey` / `LlmAdapter`**：原型继承链（`HarnessError`）、构造校验顺序与错误文案、冻结 `failure`、`fromFailure` 合并语义、`assert_usable_api_key` 不泄露密钥、`LlmAdapter` 全部默认方法（含 `imageRequestTarget` `{ width, height, maxBytes }`）均与固定 RC5 对齐。
- **`LlmRuntime` 与 `@Remote` 元数据**：继承 `TypertRemoteService`（`"llm"`），`mark_remote_method` 描述符格式与 `packages/typert/protocol/src/index.at:421-487` 一致；`emitAdaptersUpdated`、`registerAdapter`/`replace`/释放、`registerConfigurableProviders`/`detachDirectoryEntry`、`registerModelDiscovery`/`discoverModels`/`remoteDiscoverModels`、`providerRetryPolicy`、`imageRequestPricing`、`imageRequestTarget`、`fileRequestText`、`listModels`、`resolveModelInfo`/`normalizeModelInfo`、`resolveCallConfig`、`prepareCall`（3 处 `throwIfAborted()` 检查点与一代锁定）、`forAdapter`、`apply_projections`、`events_waterfall`、Phase 1/2 错误归一化与缺失 `iterator.return()` 容忍均通过核查。
- **纯净度与契约**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零越权导入；`LlmCallable` 仅 2 字段（`op`、`state`）；零 `proxy_set(..., JsVal.of_undefined())`；零 `List.get` 借用逃逸；`tools/dsh/verify.py`、`index.at`、`llm_index.spec.at`、`test_dsh_048_llm_index.py`、`index.toml` 与两份探针均为 LF（0 CRLF）。
- **锁文件、映射与测试**：`upstream/dsh.lock` `[leaves."048"]` blobs/imports 与 `scc_deferred_sources = []` 精确匹配；`index.toml` 含 `[package_imports]`、16 项 `[[symbols]]`、4 项 `[[tests]]` 与 9 项 `auto_only_helpers`；探针均通过 `@deepseek-ai/*` 或 `./rc/...` 引用；`verify.py` `PLAN_SPECS["046".."048"].auto_pac_deps` 一致且注释了 `ts_typeprobe_exact_optional=False` 原因；`tests/test_dsh_048_llm_index.py` 含 2 项真实源锁/桶越权负控与 4 项真实语义变异。

## 非阻塞观察（`non_blocking_findings: 6`）

1. `packages/llm/llm/src/index.at:560`：`fromFailure` 同时挂在 `LlmError.prototype` 与构造器上（上游 `index.ts:142` 仅为 `static`）。
2. `packages/llm/llm/src/index.at:356-365`：`error_message_of` 读取任意对象/函数的 `.message` 属性，而非限定 `instanceof Error`（上游 `index.ts:668`）。
3. `packages/llm/llm/src/index.at:2254`：`as_return` 直接返回 `as_promise(call_fn_0(close_fn, iter))`，未将同步抛错包裹为 rejected promise 或将返回值归一化为 `{ done: true, value: undefined }`（上游 `index.ts:1166-1171`）。
4. `packages/llm/llm/src/index.at:629-630`：`llm_error_create` 使用 `options.has_own(k_cause)` 而非继承属性检测（普通 options 对象无影响）。
5. `packages/llm/llm/src/index.at:1208`：`normalize_model_info` 将 `context: null` 判为 `INVALID_MODEL_CONTEXT` 而非 JS `TypeError`（上游 `index.ts:814`）。
6. `docs/plans/048-dsh-llm-index.md:9`：原记载 `1175 行`；固定 commit `9c2670d3bce5275e0d1610272958121af87787bb:packages/llm/llm/src/index.ts` 实际为 `1237 行`（归档版与交付报告已同步修正）。

## 环境备注

- 上游工作树 `D:/github/deepseek-harness` 当前检出在较新的 `d87fa15ef2c744cab21b4684eb7bd3d882c36a39`（post-RC5）；本计划 `verify.py` 与独立复审均严格通过 `git show 9c2670d3bce5275e0d1610272958121af87787bb:<path>` 读取固定基线。
