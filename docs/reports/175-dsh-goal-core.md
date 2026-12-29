# PLAN-175 交付报告：`@deepseek-ai/dsh-goal` 核心层（第 1/2 片）

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-goal` (`packages/goal/goal`, **第 1/2 片，5/6 文件**，654L；余下 `index.ts` 交接 `PLAN-176`)
- **Review Verdict**: `PASS`（首轮 `10cf07e`，0 阻塞问题，见 [175-dsh-goal-core.md](../reviews/175-dsh-goal-core.md)）

## 交付内容
- `packages/goal/goal/src/{types,domain,client,runtime,fold}.at`（镜像 `types.ts`, `domain.ts`, `client.ts`, `runtime.ts`, `fold.ts`）
- `packages/goal/goal/pac.at`、`packages/goal/goal/tests/dsh_goal_core.spec.at`
- `upstream/maps/packages/goal/goal/src/{types,domain,client,runtime,fold}.toml`
- `tools/dsh/probes/dsh-goal-core{,-types}.ts`
- `tests/test_dsh_175_goal_core.py`（5 个变异击杀锚点：`wrong_goal_error_name`, `skip_kebab_case_check`, `skip_updated_at_precedes_check`, `skip_round_sequence_check`, `skip_seen_goal_id_reuse_guard`）
- `upstream/dsh.lock`（`[leaves."175"]`, `scc_deferred_sources = ["packages/goal/goal/src/index.ts"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["175"]`）

## 关键修复
1. `upstream/maps/packages/goal/goal/src/client.toml`：移除纯 `export type * from './types.ts'` 模块上多余的 `[[symbols]]` 声明（对齐 `permission-presets/src/client.toml`）。
2. `packages/goal/goal/src/runtime.at`：为 `GoalErrorCtorCb` 补齐 `pub tag int` 字段，避免 Auto 空结构体字面量语法报错。
3. `tests/test_dsh_175_goal_core.py`：将两个会引发未捕获异常中止的变异锚点替换为 `wrong_goal_error_name` 与 `skip_round_sequence_check`，全部 5/5 变异均以 `"TS vs Auto divergence"` 击杀。

## 验证结果
- `check-source 175`: `PASS`（`manifests=397 vendor=9 symbols=21`）
- `compare 175`: `PASS`（`vitest=8/8`, `auto_cases=3`, `traces=6`, `bin_sha256=bbdba4395a57e404`）
- `tests.test_dsh_175_goal_core`: `test_02` OK、`test_04` OK、`test_01`+`test_03` `2/2 OK`（`825.048s`，5/5 变异击杀）
- 代码纯净度：0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token
