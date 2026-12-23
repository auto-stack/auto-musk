# PLAN-094: `@deepseek-ai/dsh-util-code-language`

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-util-code-language` (`packages/util/code-language`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts` (1/1)
- 测试文件: `tests/code-language.spec.ts`
- 目标包: `packages/util/code-language` (`dsh_util_code_language`)
- 运行时依赖: `cosmokit`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 目标与验收

1. 逐字镜像 `CODE_HIGHLIGHT_EXTENSIONS`（61 种语言、115 个唯一小写扩展名）、`languageForPath`（含 Windows/POSIX 分隔符、ASCII 小写折叠、前导点 `.env` / 未登记点文件 `.gitignore`、无 `Object.prototype` 键泄漏）及 `readLangHintForPath`（5 项后缀覆写 `tsx`/`jsx`/`tf`/`tfvars`/`gradle` + 61 项短名）。
2. `check-source 094` 通过，无 `scc_deferred_sources`。
3. `compare 094` 通过：Vitest `73/73`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_094_util_code_language.py` `3/3 OK`（2 个负例 + 5/5 非等价语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
