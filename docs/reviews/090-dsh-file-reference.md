# PLAN-090 独立复审报告 — `@deepseek-ai/dsh-file-reference`

- 复审结论: `VERDICT: PASS`
- `blocking_findings: 0`
- `non_blocking_findings: 3`
- 分支/提交: `plan-090-dev` @ `4279dc10f35de6d9b4e6ae9098170c3413690e1d` (base `main` @ `851cab1`)
- 固定上游: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- Worktree 卫生: `wt-guard: clean`、`CRLF=0`、零 `__pycache__`、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`

## 校验摘要

1. 语义一致: `FILE_REFERENCE_PROMPT` (407 字节逐字一致)、`active_at_token`（含 25 个 ECMAScript `/\s/u` 空白符、负/越界 `cursorCol`、引用模式优先与 `@@foo` 上游一致行为、局部 `utf16_to_str` 代理对处理）、`format_file_mention`（目录追加 `/` 并保持开引号、文件闭引号、拒绝控制字符与双引号）、`FileReferenceService` (`Service('fileReferences')`、`Service.define_subclass` 原型链保留、无 `_root_id`、`_this` 透传) 均与固定上游一致。
2. 验证收据: `check-source 090` PASS；`compare-receipt.json` 显示 `vitest=1/1`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=e5fc3818141c4d80944611b06a2f55ffaf5f2df5dff26508464751cae9dcece6`；`test_dsh_090_file_reference.py`（2 负例 + 5/5 语义变异被杀）与 `test_dsh_011_verify_contract.py` `4/4 OK`。
3. 非阻塞项（3）:
   - 评审清单措辞提及拒绝 `@@`，但上游 `/(?:^|\s)(@([^\s]*))$/u.exec("@@foo")` 实际匹配 `["@@foo", "@foo"]`，Auto 移植与上游完全一致。
   - `tests/file_reference.spec.at:64` 中测试桩 `FrStubCb.invoke` 未加 `args.len() > 0` 防护（`src/index.at` 已加）。
   - `docs/plans/090-dsh-file-reference.md:3` 归档前状态为进行中，随收尾更新为已完成。
