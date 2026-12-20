# PLAN-063 交付报告 · `@deepseek-ai/dsh-agent-default-model` 默认模型选择配置服务（整包闭合 1/1）

- **状态**：已通过独立复审 R2（`VERDICT: PASS`，`blocking_findings: 0`，R1 发现的 1 项阻塞问题已在 `54cd257` 修复）
- **包闭合**：`@deepseek-ai/dsh-agent-default-model` **`1/1`** 源文件闭合（`scc_deferred_sources = []`），上游 Vitest 规格 **`3/3`** 通过（`0` 失败，`0` 跳过）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 提交**：`plan-063-dev`（基线 `3f6c527` + R2 修复 `54cd257`，基于 `main` @ `9845634`）
- **关联文档**：[归档计划](../plans/archived/063-dsh-agent-default-model.md) · [独立复审](../reviews/063-dsh-agent-default-model.md) · [index 映射](../../upstream/maps/packages/core/agent-default-model/src/index.toml)

## 交付清单

- `packages/core/agent-default-model/pac.at`（依赖 `cosmokit`, `schemastery`, `cordis`, `dsh_llm`）。
- `packages/core/agent-default-model/src/index.at`（纯 Auto，0 CRLF，闭合 `1/1` 源文件，`scc_deferred_sources = []`）。
- `packages/core/agent-default-model/tests/agent_default_model.spec.at`、`tools/dsh/probes/agent-default-model{,-types}.ts`、`upstream/dsh.lock` `[leaves."063"]`、`upstream/maps/packages/core/agent-default-model/src/index.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["063"]`，精确固定 `3/0/3`）、`tests/test_dsh_063_agent_default_model.py`。

## 验证结果（worktree `54cd257` / `3f6c527`）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 063`（`54cd257`） | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=2`, `scc_deferred_sources=[]` |
| `compare 063`（r4，`54cd257`） | PASS | `vitest=3/3`（0 pending）, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=68ddf5bb90c45a23`, `ts_resolved_imports`: `packages/core/agent-default-model/src/index.ts` |
| `tests/test_dsh_063_agent_default_model.py`（`54cd257`） | PASS | `Ran 3 tests in 613.724s — OK`（含 2 项负控 + 4 项语义变异全杀） |
| `tests/test_dsh_011_verify_contract.py`（基线 `3f6c527`） | PASS | `Ran 4 tests in 150.665s — OK` |
| `compare 062`（跨期回归，基线 `3f6c527`） | PASS | `vitest=147/147`, `auto_cases=4`, `traces=8`, `bin_sha256=2c5a09aec33928b1` |
| `compare 061`（跨期回归，基线 `3f6c527`） | PASS | `vitest=46/46`, `auto_cases=4`, `traces=8`, `bin_sha256=3a8bb0c2c2b1e3d3` |
| `compare 060`（跨期回归，基线 `3f6c527`） | PASS | `vitest=479/479`, `auto_cases=4`, `traces=8`, `bin_sha256=3e8d4677d64cd806` |
| `compare 056`（跨期回归，基线 `3f6c527`） | PASS | `vitest=28/28`, `auto_cases=4`, `traces=8`, `bin_sha256=f39cfa979132e943` |
| `compare 048`（跨期回归，基线 `3f6c527`） | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=1460fd5d34335fb7` |
| `compare 038`（跨期回归，基线 `3f6c527`） | PASS | `vitest=140/140`, `auto_cases=4`, `traces=8`, `bin_sha256=939fae0dfd82b5d1` |
| `compare 039`（跨期回归，基线 `3f6c527`） | PASS | `vitest=117/117`, `auto_cases=4`, `traces=8`, `bin_sha256=1c55d1530f60fa10` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、全部跨包 `use` 经 `<pkg>.index.*`、2 字段 `JsCallable`、精确 `TAG_*` 常量、0 CRLF、`wt-guard: clean` |

## 关键修复与经验记录

- 测试镜像 `agent_default_model.spec.at` 改用 `JsVal.of_object_with_proto` + `proxy_apply` 构造 `Service` 子类，并用 `is_true` 守卫读取未设置 `required` 的 `meta`。
- R1 复审修复（`54cd257`）：`adm_get_state` 改用 `proxy_get` 穿透 Cordis `PROXY_TRACEABLE`/`PROXY_WITH_PROPS` 双层代理（`[B1]`），`ctor` 改从 `ctx.reflect._root_id` 读取 `root_id`（`[N2]`），命名 `TAG_NULL`（`[N3]`），`adm_save_selection` 入参读取包入 `try/catch`（`[N6]`），并在双端探针 `case_3` 增加经 `ctx.get('agentDefaultModel')` 调用的覆盖。
