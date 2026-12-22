# PLAN-081: `@deepseek-ai/dsh-skill`（分层技能注册表、排名合并与渲染）

- 状态：已完成
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`1/1`（`packages/skill/skill/src/index.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-043`, `PLAN-048`

## 范围

1. `packages/skill/skill/pac.at`：声明纯 Auto 包 `dsh_skill`，运行时依赖 `cosmokit`、`schemastery`、`cordis`、`util_values`、`dsh_timeout`、`dsh_scope`（6 项运行时依赖；`dsh_llm` 仅用于上游类型模块扩展，不在 `pac.at` 引入无运行时符号的依赖；零 `.rs`、零 `extern "C"`）。
2. `packages/skill/skill/src/index.at`：镜像 `packages/skill/skill/src/index.ts`（blob `9c6bbf0ccfc87dfce966de1c9e83cb66275066af`）：
   - `BUNDLED_SKILL_RANK = 600`、`is_skill_name`、`is_model_invocable`、`is_user_invocable`、`escape_text`、`render_skill_content`（`directory` / `url` / `opaque` / provider 回退、`assert_never`）
   - `SkillRegistry` Cordis 服务（`skills`）与 static `Config`（`collectCacheMaxEntries` 默认 `128`，正整数校验）
   - `registerProvider`（保留名 `runtime` 拒绝、按层唯一性、精确注册身份 `control.invalidate()`、销毁 abort `control.signal`）
   - `register`（运行时技能默认 `invocation`/`provider`、同层首次生效与告警返回空 disposer）
   - `list` / `snapshot` / `get`（运行时技能 `rank=250`、同层 `rank -> providerOrder -> localOrder`、跨层最近层优先遮蔽、按码点排序、插入顺序 LRU 缓存、未完成/异常提供方不缓存、并发修订重试上限 `2`、`waitWithAbort` 取消竞争、加载后身份不匹配触发失效、`'skills/change'` 同步/异步异常隔离）
3. `packages/skill/skill/tests/skill.spec.at`、`tools/dsh/probes/skill{,-types}.ts`、`upstream/maps/packages/skill/skill/src/index.toml`、`tests/test_dsh_081_skill.py`（2 项负例 + 5 项语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `081`。

## 验收标准

- `check-source 081` PASS（`scc_deferred_sources = []`，纯 Auto、仅经 barrel 导入）
- `compare 081` PASS（上游 Vitest 全绿、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`）
- `tests/test_dsh_081_skill.py` `3/3 OK`（5/5 语义变异均被击杀）
- `tests/test_dsh_011_verify_contract.py` `4/4 OK` 及交叉回归通过
- 独立只读 `self` 复审 `VERDICT: PASS`（`blocking_findings: 0`）
