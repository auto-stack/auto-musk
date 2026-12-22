# PLAN-081 独立复审报告：`@deepseek-ai/dsh-skill`

- 审查轮次：R1
- 结论：**`VERDICT: PASS`**
- `blocking_findings`: `0`
- `non_blocking_findings`: `7`
- 审查对象：`plan-081-dev` @ `8e20b90e68682b03f1704c567684d1d86fb30647`（基线 `main` @ `e271201`）
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 审查代理：`self`（只读独立审查，会话 `cc7e45eb-821e-4050-a500-c3eb22bb854a`）

## 1. 纯 Auto 与工程卫生（PASS）

- `git diff main...8e20b90 --name-only`：仅改动 10 个 `PLAN-081` 范围文件。
- 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`index.at`（29/29）与 `skill.spec.at`（31/31）全部跨包 `use` 仅经 `<pkg>.index.*` barrel。
- `JsCallable`：`SkCb` 与 `TestCb` 均严格 2 字段（`op` / `state`）。
- `TAG_*` 常量与 `vendor/cosmokit/src/misc.at:5-20` 逐项一致；全部文件 LF-only（`crlf=0`）；无 `__pycache__`；`wt-guard.ps1` 输出 `clean`。
- `@deepseek-ai/dsh-llm` 仅在类型层引用（`import type {}` / `declare module`），不入 `pac.at` 与 `auto_pac_deps` 属正当取舍。
- `index.at` 72 个函数、36 个 `sk_dispatch` op 全部唯一无重复。

## 2. 上游语义对齐（PASS）

逐项核对 `packages/skill/skill/src/index.ts`（blob `9c6bbf0ccfc87dfce966de1c9e83cb66275066af`）：
- `BUNDLED_SKILL_RANK = 600`、`RUNTIME_PROVIDER = "runtime"`、`RUNTIME_RANK = 250`、`DEFAULT_COLLECT_CACHE_ENTRIES = 128`、`MAX_COLLECT_ATTEMPTS = 2`
- `is_skill_name`、`is_model_invocable`、`is_user_invocable`、`escape_text`、`sk_escape_attr`（不转义 `>` / `'`）、`render_skill_content`（`directory` / `url` / `opaque` / provider 回退 + `assert_never` + 正文原样保留）
- `SkillRegistry`（`Service('skills')`、static `Config`、`collectCacheMaxEntries` 正整数校验与 `i32` 上界钳位）
- `registerProvider` / `register` / `list` / `snapshot` / `get` / `collect` / `collectFresh` / `collectLayer` / `listLayerCandidates` / `notifyChange` / `toError` / `errorMessage`

## 3. 非阻塞发现（7 项）

1. `packages/skill/skill/src/index.at:174-190,192-212`：未显式处理 `TAG_NEG_ZERO`（`JS_NEG_ZERO = 11`），`-0` 作为 `rank` 会判为无效、`errorMessage(-0)` 会落入 `"[unrenderable thrown value]"`。
2. `packages/skill/skill/src/index.at:607`：`sk_normalize_provider_observation` 放行了 `TAG_FUNC`，而上游 `typeof output !== 'object'` 会拒绝函数对象。
3. `packages/skill/skill/src/index.at:1340,1346`：`sk_register_impl` 默认值仅判 `TAG_UNDEFINED`（上游 `??` 同时处理 `null`，仅对 `provider: null` 有可见差异）。
4. `packages/skill/skill/src/index.at:321-349`：`sk_json_escape_str` 未将 `0x00..0x1f` 其余控制字符转义为 `\u00xx`。
5. `packages/skill/skill/src/index.at:240-246`：`sk_error_message` 在 `toString()` 返回非字符串时返回 `"[unrenderable thrown value]"` 而非继续 `String()` 强制转换。
6. `packages/skill/skill/src/index.at:275-294`：`sk_to_error` 使用 `name`/`message`/`stack` 字符串鸭子类型（包裹 `try/catch`）而非 `instanceof Error`。
7. `tools/dsh/probes/skill.ts`：双端 4 用例 8 步覆盖主流程，其余细节分支（并发修订重试上限 2、`rank = NaN/Infinity`、同秩 `providerOrder`/`localOrder` 决胜、缓存淘汰、`Proxy` `instanceof` 抛错）由上游 Vitest `37/37` 与源码审查覆盖。

## 4. 独立复验回执

- `check-source 081`：`PASS`（`manifests=397, vendor=9, symbols=7, scc_deferred_sources=[]`）
  - `source_blob`: `9c6bbf0ccfc87dfce966de1c9e83cb66275066af`
  - `test_blob`: `0557c0071d1b906fd5f9cbc42437454c14fe56fa`
  - `probe_sha256`: `5485ebbf608f56083295719c12ffd463ba0e8631f3783502aecd94685f87606a`
  - `target_sha256`: `ee8deb0a7cd15e1910a9049a7f7ec2549e9be5141fcca30d844378246dc7a935`
  - `target_test_sha256`: `e995bd48e2b3748ae981c96c6f908a5aeb8fce66244ac781c64a7425ed6a554d`
- `compare 081`：`PASS`（`vitest=37/37, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0, bin_sha256=847eeca71967fb9e`）
- `ts-resolved-imports.json`：含 `packages/skill/skill/src/index.ts`（共 24 项）
