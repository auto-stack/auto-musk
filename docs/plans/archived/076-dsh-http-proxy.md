# PLAN-076 · `@deepseek-ai/dsh-http-proxy` 出站 HTTP 代理策略与安装接缝（整包闭合 3/3）

- **状态**：已完成
- **包名**：`@deepseek-ai/dsh-http-proxy`（闭合 `3/3` 源文件；`scc_deferred_sources = []`；解锁 95 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`
- **交付与复审**：[交付报告](../../reports/076-dsh-http-proxy.md) · [独立复审](../../reviews/076-dsh-http-proxy.md)（R1 `FAIL` → `2d09a36` → R2 `VERDICT: PASS`, `blocking_findings: 0`）
- **worktree / 分支**：`D:/autostack/.wt/musk-076/auto-musk` / `plan-076-dev`

## 目标源文件

1. `packages/util/http-proxy/src/policy.ts`（blob `cf89f0970957f4cebd2411559dc0df41b12c75df`）→ `packages/util/http-proxy/src/policy.at`
2. `packages/util/http-proxy/src/install.ts`（blob `c8cafd4ac2a812e10ec7b7e28ee6e87fd0b9441f`）→ `packages/util/http-proxy/src/install.at`
3. `packages/util/http-proxy/src/index.ts`（blob `0e85b19a0596349df1e7dfcc40856806de127de8`）→ `packages/util/http-proxy/src/index.at`

上游包清单：`packages/util/http-proxy/package.json`（blob `14eedaf41f6b0504779e92f07d350a1b7bf7e6e9`）。

## 冻结上游规格（Vitest）

- `packages/util/http-proxy/tests/policy.spec.ts`（blob `daed8e5790867bd2762af476c81e36373f61208c`）
- `packages/util/http-proxy/tests/install.spec.ts`（blob `a717bec5993d972a57ce072a3559b9d29c8f2cbb`）
- `packages/util/http-proxy/tests/install-http1.spec.ts`（blob `6dde430ef0b9ab5b2ee63bc4779afeed31808010`）
- `packages/util/http-proxy/tests/matcher-parity.spec.ts`（blob `3493eb54b64a973420f659a0d4e4a135cdee00da`）
- 精确预期用例数：`96/96` 通过（`0` pending，Win32 全绿）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 076 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 076 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 3 份运行时 `.ts`）。
3. `python -B -m unittest tests/test_dsh_076_http_proxy.py -v` 全绿（含 2 负控 + 5 语义变异）。
4. 跨期回归（`075`, `074`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"` / 零 `prop_own_value`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable`/`JsProxyHandler <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `policy.at` 实现完整零外部依赖的 URL 解析与校验（`hp_parse_url`）、回环识别（`127.0.0.0/8`、`localhost`/`*.localhost`、`::1`、`::`、`0.0.0.0`、IPv4 映射点分与十六进制双拼写）、绕过匹配（`bypasses_proxy` 与 IPv6 端口切分）与环境变量优先级/拒收不回退策略（`resolve_proxy_policy`）。
- `install.at` 对 `process.env` 与 `undici` 全局/按请求 dispatcher 采用纯 Auto 可注入宿主环境变量与传输接缝抽象（无原生绑定），并在 `upstream/maps/packages/util/http-proxy/src/install.toml` 的 `[gaps]` 中显式记录。
