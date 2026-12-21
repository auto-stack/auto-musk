# PLAN-076 独立复审报告 · `@deepseek-ai/dsh-http-proxy`

- **最终复审结论**：`PASS`（R1 `FAIL` `2` blocking / `3` non-blocking → 修复 `2d09a36` → R2 `PASS` `blocking_findings: 0`, `non_blocking_findings: 1`）
- **复审基线**：分支 `plan-076-dev` @ `8ec1d457a09309df0b6205096cdf5f7d83ba222f`（R1）→ `2d09a36e30343a0da620a79fe68e3a3ba6d43905`（R2，base `main` @ `9c1710d`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/util/http-proxy/pac.at`、`src/{policy,install,index}.at`（3/3 源文件）、`tests/http_proxy.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/util/http-proxy/src/{policy,install,index}.toml`、`tools/dsh/probes/http-proxy{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["076"]`）、`tests/test_dsh_076_http_proxy.py`、`docs/plans/076-dsh-http-proxy.md`
- **独立复审会话**：R1 `834ccee9-1926-4e6d-b2c4-25d2ce1401c3` · R2 `98d32268-462b-4e36-be15-439b9348caf7`（只读 `self` subagent）

## R1 复审（基线 `8ec1d45`）

- **判定**：`VERDICT: FAIL`（`blocking_findings: 2`, `non_blocking_findings: 3`）
- **Blocking**：
  - **[B1]** `install.at` `hi_write_proxy_env` / `hi_clone_env_obj` 遍历全部 8 个 `PROXY_ENV_NAMES`，在安装/覆写/卸载策略时将 `all_proxy`/`ALL_PROXY` 置为 `undefined`（上游 `snapshotProxyEnv` / `writeProxyEnv` 仅操作 `POLICY_ENV_NAMES` 的 6 项）。
  - **[B2]** `install.at:422` `proxy_environment_for_child` 通过 `set_str("NODE_USE_ENV_PROXY", JsVal.of_undefined())` 保留了自有键而非删除它（上游执行 `delete overlay.NODE_USE_ENV_PROXY`）；`http_proxy.spec.at` 仅检查值为 `TAG_UNDEFINED` 而非自有键缺失。
- **Non-Blocking（R1）**：
  - `policy.at` `hp_parse_url` 未剥离端口前导零（如 `:0080`）（已在 `2d09a36` 修复）。
  - `policy.at` `hp_parse_url` / `hp_is_valid_ipv6_inner` 未将点分 IPv4 映射 IPv6 规范化为十六进制（`is_loopback_host` 双拼写均准确）。
  - `policy.at` 未使用常量 `TAG_OBJECT` 与冗余 `hp_trim`（已在 `2d09a36` 清理）。

## R2 复审（基线 `2d09a36`）

- **判定**：`VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 1`）
- **核验要点**：
  1. **`[B1]` 已闭环**：`hi_policy_flat_names()` / `hi_clone_env_names()` / `hi_snapshot_policy_env()` 将 `hi_write_proxy_env()`、`hi_apply_policy_env()`、`direct-over-active` 与 `dispose` 严格限定为 6 个 `POLICY_ENV_NAMES` 键；双端新增 `allProxyUntouched` 断言（均输出 `"http://127.0.0.1:9000"`），`tests/test_dsh_076_http_proxy.py` 新增第 6 项语义变异 `wipe-all-proxy-during-install`。
  2. **`[B2]` 已闭环**：导入 `cosmokit.index.omit` 删除 `"NODE_USE_ENV_PROXY"` 自有键（经核 `vendor/cosmokit/src/misc.at:3617-3630` 标记 `entry.deleted = true`）；`http_proxy.spec.at` 改用 `own_keys()` 校验自有键缺失，与 TS `hasOwnProperty` 等价。
  3. **R1 非阻塞清理已确认**：端口经 `js_number_to_string(pv.to(f64))` 规范化（`:0080` → `""` / `:00443` → `""` / `:00` → `"0"`）；移除未使用 `TAG_OBJECT` 与冗余 `hp_trim`。
  4. **收据与纯净度**：`p076_src_r2/source-check.json`（`manifests=397, vendor=9, symbols=19, scc_deferred_sources=[]`），`p076_cmp_r2/compare-receipt.json`（全部 8 exits 为 `0`, `vitest=96/96`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=685f2100589253d1`），全部 5 份变动文件 live SHA-256 与收据完全一致，`auto-traces.jsonl` == `ts-traces.jsonl`，`0` CRLF、`0` `.rs`、`0` `use.rs`、`0` `extern "C"`、`0` `prop_own_value`、`wt-guard: clean`。

### R2 Non-Blocking（1 项）

- **[N1]** `packages/util/http-proxy/src/install.at:151-154,203-205`：`hp_env_delete` 与 `hi_write_proxy_env` 对未设值赋 `JsVal.of_undefined()` 而非删除自有键（`hp_env_get`/`hi_clone_env_names` 均将 `TAG_UNDEFINED` 视为缺失，行为一致）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 1
```
