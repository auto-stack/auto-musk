# PLAN-091 独立复审报告 — `@deepseek-ai/dsh-util-workspace-path`

- 复审结论: `VERDICT: PASS`
- `blocking_findings: 0`
- `non_blocking_findings: 4`
- 分支/提交: `plan-091-dev` @ `7b6d2d2d125677125035c70533fb993aa746d45a` (base `main` @ `81265f4`)
- 固定上游: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- Worktree 卫生: `wt-guard: clean`、`CRLF=0`、零 `__pycache__`、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `<<`/`>>`

## 校验摘要

1. 语义一致: `encode_uri_component_str`（ECMAScript 未保留集 + 代理对 + `keep_colon`）、`decode_uri_component_strict`（严格 UTF-8 校验：拒绝非法/截断 `%`、过长编码、代理项与越界码点）、`session_file_address`/`absolute_file_address`/`parse_file_address`（`?`/`#` 剥离、UNC/盘符/POSIX 分支）、`is_absolute_workspace_path`/`resolve_workspace_path`/`abbreviate_home_path`/`workspace_title_of`/`path_parts_of`/`file_address_for`/`relativize_to_cwd`/`file_media_url` 均与固定提交一致。
2. 验证收据: `check-source 091` PASS；`compare-receipt.json` 显示 `vitest=84/84`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=c0905fe0e5d31f9697f24c3c659da284b001a7b7aed678185000316662daf27a`；`test_dsh_091_util_workspace_path.py` `3/3 OK`（2 负例 + 5/5 变异被杀）；`test_dsh_011_verify_contract.py` `4/4 OK`。
3. 非阻塞项（4）:
   - `src/index.at:356` 存在冗余条件 `&& starts_with_str(authority.clone(), "")`。
   - `file_media_url` 采用简化 URL 解析（标准 `http(s)://...` 与 `dsh-app://app/...` 完全等价，不折叠 base 中的 `.`/`..`）。
   - `encode_uri_component_str` 对孤立代理项按 3 字节编码（合法 UTF-8 `Str` 下不可达）。
   - `file_address.at` 与 `index.at` 存在少量辅助函数重复，`file-address.toml` 的 `test_path` 指向 `index.spec.ts`（`file-address.spec.ts` 已在 `extra_upstream_specs` 中校验）。
