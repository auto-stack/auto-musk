# PLAN-076 交付报告 · `@deepseek-ai/dsh-http-proxy`

- **状态**：已完成并经独立复审通过（R1 `FAIL` → 修复 `2d09a36` → R2 `VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-http-proxy`（整包闭合 `3/3`；`scc_deferred_sources = []`；解锁 95 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/076-dsh-http-proxy.md) · [复审](../reviews/076-dsh-http-proxy.md) · [index](../../upstream/maps/packages/util/http-proxy/src/index.toml) / [install](../../upstream/maps/packages/util/http-proxy/src/install.toml) / [policy](../../upstream/maps/packages/util/http-proxy/src/policy.toml)

## 交付内容

- `packages/util/http-proxy/pac.at`：纯 Auto 包定义（`cosmokit`, `schemastery`, `cordis`）。
- `packages/util/http-proxy/src/policy.at`：`LOOPBACK_NO_PROXY`、`POLICY_ENV_NAMES`、`PROXY_ENV_NAMES`、`DIRECT_POLICY`、`hp_parse_url`（含默认端口剥离与前导零规范化）、`is_supported_proxy_url`、`is_loopback_host`（严格 `127.0.0.0/8` 八位组、IPv4 映射点分/十六进制双拼写、`localhost`/`*.localhost`/`::1`/`::`/`0.0.0.0`）、`bypasses_proxy`（含裸/方括号 IPv6 端口切分）、`resolve_proxy_policy`（小写优先、空白视未设、拒收不回退、精确诊断文案）、`proxy_for_url`。
- `packages/util/http-proxy/src/install.at`：`proxy_route_for`、`proxy_environment_for_child`（外层拥有 `inheritedProxyEnv`、按 `cosmokit.index.omit` 删除无效代理下的 `NODE_USE_ENV_PROXY` 自有键）、`install_proxy_from_environment`（6 键 `POLICY_ENV_NAMES` 读写不触碰 `all_proxy`/`ALL_PROXY`、分层安装与 `source === 'none'` 覆写还原）、`create_route_dispatcher`（支持 `allowH2`）、`cleared_proxy_env`，以及纯 Auto 可注入宿主环境变量与传输接缝抽象（登记于 `install.toml` `[gaps]`）。
- `packages/util/http-proxy/src/index.at`：重导出全部 5 项公共函数及策略/接缝工具。
- `packages/util/http-proxy/tests/http_proxy.spec.at`、`tools/dsh/probes/http-proxy{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace（含 `nodeFlagWithheld` 自有键校验与 `allProxyUntouched` 校验）。
- `upstream/dsh.lock`（`[leaves."076"]` + 2 `scc_peer_sources`）、3 份映射 TOML（`index.toml` 强制 `cordis.index`）、`tools/dsh/verify.py`（`PLAN_SPECS["076"]`, 全部 4 份上游规格 `96/96` 全绿）、`tests/test_dsh_076_http_proxy.py`（2 负控 + 6 语义变异）。

## 验证结果

| 验证项 | R1 基线（`8ec1d45`） | R2 基线（`2d09a36`） |
|---|---|---|
| `verify.py check-source 076` | PASS（`manifests=397`, `vendor=9`, `symbols=19`） | PASS（`manifests=397`, `vendor=9`, `symbols=19`, `scc_deferred_sources=[]`） |
| `verify.py compare 076` | PASS（`vitest=96/96`, `pending=0`, `traces=8`, `first_diff=null`, `bin_sha256=be15f8793d52ec21`） | PASS（`vitest=96/96`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=685f2100589253d1`） |
| `ts-resolved-imports.json` | 覆盖全部 3 份运行时 `.ts`（`index.ts`, `install.ts`, `policy.ts`） | 同左；双端 trace 字节级一致且含 `"allProxyUntouched":"http://127.0.0.1:9000"` |
| `tests/test_dsh_076_http_proxy.py` | `3/3 OK`（`1333.838s`；5 变异） | `3/3 OK`（`1223.148s`；含第 6 变异 `wipe-all-proxy-during-install`） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`315.646s`） | 未改动 `verify.py`（沿用） |
| 跨计划回归（`075`/`074`/`027`） | 全部 PASS（`81/81`, `62/62`, `skip(probe)`；均 `traces=8`） | — |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` `prop_own_value`, `0` CRLF, `wt-guard: clean` | 同左 |
| 独立复审 | `FAIL`（`blocking: 2`, `non_blocking: 3`） | `VERDICT: PASS`（`blocking: 0`, `non_blocking: 1`） |

## 排障记录

1. `pac.at` 格式由 `deps: { ... }` 改为仓内标准 `dep "..." { path: "..." }`。
2. 修正 `policy.at` `char.from_codepoint(cp ± 32).to(Str)`、`entries.push(le.move)` 以及 `install.at` `var url = url_arg.share()`。
3. 上游 4 份 Vitest 规格（`policy` 56 + `install` 24 + `install-http1` 7 + `matcher-parity` 9）在 Win32 首跑 `96/96` 全绿（`0` pending），无需平台排除。
4. `test_dsh_076_http_proxy.py` 变异 #5（`skip-direct-override-displacement`）初期仅移除 `installed` 清理，因 `active` 仍为 `direct` 策略而未触发失败；改为同时跳过 `active` 与 `installed` 覆盖后精准击杀。
5. 依 R1 独立复审收窄环境读写至 6 键 `POLICY_ENV_NAMES`、改用 `cosmokit.index.omit` 删除 `NODE_USE_ENV_PROXY` 自有键并补 `own_keys()` / `allProxyUntouched` 双端校验与第 6 项语义变异，以及规范化端口前导零。

## 后续遗留（非阻塞）

见[复审报告](../reviews/076-dsh-http-proxy.md) R2 `[N1]`。
