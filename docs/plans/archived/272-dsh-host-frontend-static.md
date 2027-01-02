# PLAN-272：`@deepseek-ai/dsh-host-frontend-static`（整包闭合 1/1）

- **状态**: 已完成（归档）
- **上游包**: `@deepseek-ai/dsh-host-frontend-static`（`packages/host/frontend-static`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置依赖**: `010`（`cosmokit`）、`022`（`schemastery`）、`027`（`cordis`）

## 交付清单
- `packages/host/frontend-static/pac.at`
- `packages/host/frontend-static/src/index.at`
- `packages/host/frontend-static/tests/dsh_host_frontend_static.spec.at`
- `tools/dsh/probes/dsh-host-frontend-static.ts`
- `tools/dsh/probes/dsh-host-frontend-static-types.ts`
- `upstream/maps/packages/host/frontend-static/src/index.toml`
- `tests/test_dsh_272_host_frontend_static.py`

## 验收结果
- `check-source 272`: PASS（`manifests=397 vendor=9 symbols=4`）
- `compare 272`: PASS（`vitest=3/3 auto_cases=3 traces=3 bin_sha256=30c984a264d4e225`）
- `unittest tests.test_dsh_272_host_frontend_static`: **`Ran 4 tests in 985.689s — OK`**（5/5 变异严格击杀）
- 独立复审: 首轮 `VERDICT: PASS`（0 阻塞项）
