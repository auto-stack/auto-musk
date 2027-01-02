# PLAN-275：`@deepseek-ai/dsh-host-directory-picker-auto`（整包闭合 3/3）

- **状态**: 已完成（归档）
- **上游包**: `@deepseek-ai/dsh-host-directory-picker-auto`（`packages/host/directory-picker-auto`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置依赖**: `010`（`cosmokit`）、`027`（`cordis`）、`034`（`launch_environment`/`brand`）、`122`（`dsh_host_webserver`）

## 交付清单
- `packages/host/directory-picker-auto/pac.at`
- `packages/host/directory-picker-auto/src/{probe,resolve,index}.at`
- `packages/host/directory-picker-auto/tests/dsh_host_directory_picker_auto.spec.at`
- `tools/dsh/probes/dsh-host-directory-picker-auto.ts`
- `tools/dsh/probes/dsh-host-directory-picker-auto-types.ts`
- `upstream/maps/packages/host/directory-picker-auto/src/{probe,resolve,index}.toml`
- `tests/test_dsh_275_host_directory_picker_auto.py`

## 验收结果
- `check-source 275`: PASS（`manifests=397 vendor=9 symbols=7`）
- `compare 275`: PASS（`vitest=19/19 auto_cases=3 traces=3 bin_sha256=dc701271452a1d94`）
- `unittest tests.test_dsh_275_host_directory_picker_auto`: **`Ran 4 tests in 987.596s — OK`**（5/5 变异严格击杀）
- 独立复审: 首轮 `VERDICT: PASS`（0 阻塞项）
