# PLAN-129 · `@deepseek-ai/dsh-web` Web 访问能力接缝与提供方注册表（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`111c1f7`（`main`）
- **实施提交**：`b6a10b2`、`01c1ab2`（`plan-129-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `034`, `044`, `048`

## 目标

移植 `@deepseek-ai/dsh-web` 全部 2 个源码文件（`src/types.ts`、`src/index.ts`），闭合 `ctx.web` 搜索/抓取提供方注册表、与注册顺序无关的选择语义、`maxResults` 截断、`WebError` 错误分类与 `web/providers-changed` 事件隔离。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/web/web/pac.at`
   - `packages/web/web/src/{types,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/web/web/src/{types,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."129"]` + `[[leaves."129".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["129"]`（`expected_vitest_count=45`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-web{,-types}.ts`
   - `packages/web/web/tests/dsh_web.spec.at`
   - `tests/test_dsh_129_web.py`（含 5 项语义变异）

## 验收结果

- `check-source 129`（`01c1ab2`）：PASS（`manifests=397 vendor=9 symbols=3`）
- `compare 129`（`01c1ab2`）：PASS（`vitest=45/45 auto_cases=4 traces=8 bin_sha256=ae7a1a04f278bbd8`）
- `tests.test_dsh_129_web`（`b6a10b2`）：`Ran 4 tests in 1435.194s OK`（`test_01` / `test_02` / `test_03` 5/5 变异击杀 / `test_04` 全绿；`01c1ab2` 仅补齐 `self_obj.typertRemote` 赋值，未触及任何变异锚点）
- 独立复审 R2（`01c1ab2`）：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
