# PLAN-115 交付报告 · `@deepseek-ai/dsh-llm-deepseek` 核心基础模块（第 1/4 片，9/29）

- **状态**: 已完成并通过独立只读复审（`VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5`）
- **提交**: `5bc1ab8`（功能与验证套件，25 个文件，+3087）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/llm/llm-deepseek/src/{types,wire-types,defaults,models,image-tokens,request-pricing,model-info,credential,config}.ts`（9/29；其余 20 文件推迟至 `PLAN-116`～`118`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；`baseURL` 校验接缝见 `config.toml` `[gaps]`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 115` | `PASS`（`manifests=397`, `vendor=9`, `symbols=43`, `peer_checks=8`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-115-fepzvkk3`） |
| `compare 115` | `PASS`（首轮即过；Vitest `54/54`, `pending=0`, `total=54`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=81c03547717edfe2`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-115-omhh4gzm`） |
| `test_dsh_115_llm_deepseek_core.py` + `011` | `7/7 OK`（`Ran 7 tests in 1321.004s -> OK`，2 负例 + 5/5 非等价唯一锚点变异全杀） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5`（子代理 `70c05747-aeac-4aef-aff7-731f7b8eaa8e`） |

## 关键实现发现

- `image_tokens.at` 用 `f64` 像素乘积与 Newton-Raphson `it_sqrt_f64` 避免 32 位溢出，全部参考值（含 `12x1123 -> 380`、`89x2076 -> 254` 收敛用例及 `1224x1429 -> 1187x1386` 跨格用例）首轮与 Node 逐位一致。
- `upstream/dsh.lock` `depends_on` 精确绑定既有锁叶子 `034`（`launch-environment`）与 `043`（`timeout`）。
