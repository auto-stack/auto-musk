# PLAN-077 独立复审报告 · `@deepseek-ai/dsh-session-title`

- **最终复审结论**：`PASS`（R1 首审 `VERDICT: PASS`，`blocking_findings: 0`, `non_blocking_findings: 5`）
- **复审基线**：分支 `plan-077-dev` @ `fc9a1722d84be436c9c4a8aa2f72844091aee1c6`（base `main` @ `7be19a9`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/session/session-title/pac.at`、`src/{types,normalize,client,index}.at`（4/4 源文件）、`tests/session_title.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/session/session-title/src/{types,normalize,client,index}.toml`、`tools/dsh/probes/session-title{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["077"]`）、`tests/test_dsh_077_session_title.py`、`docs/plans/077-dsh-session-title.md`
- **独立复审会话**：`ae2877fe-fe9b-48ec-99a6-ae8755cb7b87`（只读 `self` subagent）

## R1 复审（基线 `fc9a172`）

- **判定**：`VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 5`）
- **核验要点**：
  1. **上游 blob 与契约一致**：4 份源文件与 `package.json` blob 完全匹配冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`（注：本地上游检出 HEAD 含后续 `titleSnapshot` 第三投影，严格未混入）；`upstream/dsh.lock` 与 4 份 TOML 映射 `rust_ffi = false`、`status = "ported"`、零 `[gaps]`、`scc_deferred_sources = []`。
  2. **语义逐行对齐**：
     - `normalize.at`：6 阶段清洗顺序（OSC → CSI → 2 字节 ESC → C0/C1 控制字符 → 方向控制字符 → ES 空白归并/修剪），严格按 `maxWords` 先于 `maxBytes` 校验正整数，按 Unicode 标量 UTF-8 字节预算截断并 `trimEnd`。
     - `index.at`：`title`（`stateVersion: 1`）与 `titleInput`（`stateVersion: 3`、空/非空配对不变式）、`fold_session_title` 逆序最后赢家深冻结、`rename`（`SessionTitleInvalidError` + 覆盖取消 + `source.kind = "user"`）、`refresh`（无提供方/关闭/`lastSeq === null` 同步解钉或去重回退 + 中止检查；有提供方融合 `AbortSignal`）、`on_session_event`（`FiberState.LOADING()` 回退、`user` 固定守卫、`all-prompts` vs `first-prompt` 排除 `isSeeded`/`subagent`、`request/header` 严格 `event.seq > pending.throughSeq`）、`on_llm_stream`、`st_validate_result`（严格递增且来自请求消息集）、`register` / `reg_dispose` / `svc_dispose`（`same_ref` 守卫与排空）、`Config` Schema 与 `fallbackMaxBytes <= maxTitleBytes` 校验。
  3. **纯净度与仓规**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、全部跨包依赖仅经 `<pkg>.index.*` 桶入口、`JsCallable`（`StCb`, `SpCb`）严格 `<= 2` 字段、全部 `TAG_*` 常量精确匹配 `vendor/cosmokit/src/misc.at:5-20`、16 份变动文件全 LF-only。
  4. **探针与变异质量**：`session-title.ts` 与 `session_title.spec.at` 4 用例 × 2 步 = 8 条 trace 完全对齐（含 `case_3` 下 `rename` 固定抵抗 `all-prompts` 提供方）；2 负控与 5 语义变异（`skip-utf8-byte-cap`、`allow-pin-override-on-user-msg`、`skip-refresh-unpin`、`accept-out-of-order-seqs`、`allow-duplicate-provider`）全部精准击杀。
  5. **收据核对**：基于 `fc9a172` 已刷新 `scratch/p077_src/source-check.json`（`manifests=397, vendor=9, symbols=8, probe_sha256=6ad9b480..., target_test_sha256=0304c1b4..., normalize.at=a5aedfce...`），与 `compare-receipt.json`（`vitest=57/57, pending=0, type_probe=0, traces=8, first_diff=null, engine=a2r, legacy_dispatches=0, bin_sha256=267d8bdd13f69974`）完全一致。
  6. **跨期回归**：`task-28088` / `task-28089`（`076` `96/96`, `075` `81/81`, `056` `28/28`, `027` `skip(probe)`）及 `test_dsh_011_verify_contract.py`（`4/4 OK`）在 `index.at`/`normalize.at`/`verify.py` 未再改动的前提下无需重跑。

## Non-Blocking Notes（5 项）

1. **[N1]** 收据已按复审要求针对 `fc9a172` 重新刷新 `scratch/p077_src/source-check.json`（已闭环）。
2. **[N2]** `packages/session/session-title/src/index.at:1098` `on_llm_stream` 建议后续补强 `lsb.tag() == TAG_OBJECT && rcfg.tag() == TAG_OBJECT && opt_p.tag() == TAG_STR && opt_m.tag() == TAG_STR` 标签守卫，避免 `undefined` 与 `""` 在极端分支误判相等。
3. **[N3]** `packages/session/session-title/src/index.at:290-295,306` `st_promise_all_settled` 存在早期并行草稿遗留的未使用局部变量（`st`, `out`, `resolve_fn_box`, `inner`, `_unused`, `_r`），不影响下方串行等待行为。
4. **[N4]** `packages/session/session-title/src/index.at:424-448` `st_parse_title_input_state` 未像上游 Zod `.strict()` 那样拒绝未知多余键。
5. **[N5]** `docs/plans/077-dsh-session-title.md:6` 前置列表漏写 `PLAN-034`（已于收尾提交补齐）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 5
```
