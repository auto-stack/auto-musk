# PLAN-119 · `@deepseek-ai/dsh-llm-deepseek`（第 5/5 片：adapter / host / index，闭合 29/29）

- **状态**：已完成并归档（2026-12-25）
- **基线提交**：`24789b5`（`main`）
- **实施提交**：`d1fb40775aa9847331abcbd183d08fc425e11458`（`plan-119-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `030`, `034`, `035`, `036`, `042`, `043`, `048`, `066`, `073`, `105`, `115`, `116`, `117`, `118`

## 目标

完成 `@deepseek-ai/dsh-llm-deepseek` 最后 3 个源文件（`adapter.ts`、`host.ts`、`index.ts`），将 `upstream/dsh.lock` 的 `scc_deferred_sources` 置空（`[]`），正式闭合 `llm-deepseek` 29/29 源码移植。

## 交付清单

1. **依赖与辅助类型**：
   - `packages/llm/llm-deepseek/pac.at`：新增 `dsh_anonymous_user_id`（`../../identity/anonymous-user-id`）；同步更新 `tools/dsh/verify.py` 中 `PLAN_SPECS["115".."119"].auto_pac_deps`。
   - `packages/llm/llm-deepseek/src/listing_cache.at`：新增 `new_model_listing_cache` 别名避免与 `host.create_model_listing_cache` 冲突。
   - `packages/llm/llm-deepseek/src/types.at`：新增 `RequestDefaults` 结构载体。
   - `packages/llm/llm-deepseek/src/config.at`：新增 `Options`、`ResolvedDeepSeekOptions` 结构载体。
2. **核心实现（纯 Auto，零 `.rs`，零原生绑定）**：
   - `packages/llm/llm-deepseek/src/adapter.at`（镜像 `adapter.ts` blob `a6129f26fd39efc9188f41c4b547326618b94802`）
   - `packages/llm/llm-deepseek/src/host.at`（镜像 `host.ts` blob `c9e89cad8e31303901ed945c4a92c1666d29d847`）
   - `packages/llm/llm-deepseek/src/index.at`（镜像 `index.ts` blob `c3ca109a93b94dd323cce33530c278e211ea6aa7`）
3. **来源映射与锁文件**：
   - `upstream/maps/packages/llm/llm-deepseek/src/{adapter,host,index}.toml`
   - `upstream/dsh.lock`：`[leaves."119"]`，`scc_deferred_sources = []`
4. **验证与变异套件**：
   - `tools/dsh/probes/llm-deepseek-adapter{,-types}.ts`
   - `packages/llm/llm-deepseek/tests/llm_deepseek_adapter.spec.at`
   - `tests/test_dsh_119_llm_deepseek_adapter.py`（含 5 项语义变异）

## 验收结果

- `check-source 119`：PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 119`：PASS（`vitest=6/6 auto_cases=4 traces=8 bin_sha256=c21133b18a1616a2`）
- 零回归：`compare 118`（`vitest=135/135`）与 `compare 115`（`vitest=54/54`）PASS
- `tests.test_dsh_119_llm_deepseek_adapter`：`test_01` / `test_02` / `test_03`（5/5 变异击杀）/ `test_04` 全绿
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 7`
