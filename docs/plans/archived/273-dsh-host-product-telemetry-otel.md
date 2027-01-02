# PLAN-273：`@deepseek-ai/dsh-host-product-telemetry-otel`（整包闭合 1/1）

- **状态**: 已完成（归档）
- **上游包**: `@deepseek-ai/dsh-host-product-telemetry-otel`（`packages/host/product-telemetry-otel`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置依赖**: `010`（`cosmokit`）、`022`（`schemastery`）、`027`（`cordis`）

## 交付清单
- `packages/host/product-telemetry-otel/pac.at`
- `packages/host/product-telemetry-otel/src/index.at`
- `packages/host/product-telemetry-otel/tests/dsh_host_product_telemetry_otel.spec.at`
- `tools/dsh/probes/dsh-host-product-telemetry-otel.ts`
- `tools/dsh/probes/dsh-host-product-telemetry-otel-types.ts`
- `upstream/maps/packages/host/product-telemetry-otel/src/index.toml`
- `tests/test_dsh_273_host_product_telemetry_otel.py`

## 验收结果
- `check-source 273`: PASS（`manifests=397 vendor=9 symbols=2`）
- `compare 273`: PASS（`vitest=27/27 auto_cases=3 traces=3 bin_sha256=d369c76404bc915f`）
- `unittest tests.test_dsh_273_host_product_telemetry_otel`: **`Ran 4 tests in 905.200s — OK`**（5/5 变异严格击杀）
- 独立复审: Round-2 `VERDICT: PASS`（0 阻塞项；首轮指出探针 `serviceKey` 硬编码，已在 `02d9cca` 改为从 `ctx.reflect.provide` 实时捕获）
