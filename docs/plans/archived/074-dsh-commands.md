# PLAN-074 · `@deepseek-ai/dsh-commands` 命令注册表、内置别名与生命周期（整包闭合 4/4）

- **状态**：已完成（`VERDICT: PASS`, `blocking_findings: 0`；[报告](../reports/074-dsh-commands.md) · [复审](../reviews/074-dsh-commands.md)）
- **包名**：`@deepseek-ai/dsh-commands`（闭合 `4/4` 源文件；`scc_deferred_sources = []`；解锁 64 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-043`, `PLAN-044`, `PLAN-048`, `PLAN-052`, `PLAN-056`, `PLAN-073`
- **worktree / 分支**：`D:/autostack/.wt/musk-074/auto-musk` / `plan-074-dev`

## 目标源文件

1. `packages/interaction/commands/src/brand.ts`（blob `a841ce250296bbdae0a030cf5b3a141fc18b83ed`）→ `packages/interaction/commands/src/brand.at`
2. `packages/interaction/commands/src/builtin.ts`（blob `a7fabebe1f0bc68aaa1f1bc57bdb3e1abf6701fc`）→ `packages/interaction/commands/src/builtin.at`
3. `packages/interaction/commands/src/types.ts`（blob `c1ee991f816c9c5af7eddec035b3272eb011fa64`）→ `packages/interaction/commands/src/types.at`
4. `packages/interaction/commands/src/index.ts`（blob `5464704516df8d228541aea331ce08bb8b0001cd`）→ `packages/interaction/commands/src/index.at`

上游包清单：`packages/interaction/commands/package.json`（blob `90874fe4168785cad21207307c5bc107df1e26fb`）。

## 冻结上游规格（Vitest，2 份 `.spec.ts`）

- `packages/interaction/commands/tests/builtin.spec.ts`（blob `440f6f0facd687c87e157e6c70f0e1acf4184fad`）
- `packages/interaction/commands/tests/commands.spec.ts`（blob `9b1b516d3b922c0b68393d640f64ecc9c12226d6`）
- 精确预期用例数：`62` 项（含 `it.each` 展开，`pending=0`）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 074 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 074 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 3 份运行时 `.ts`）。
3. `python -B -m unittest tests/test_dsh_074_commands.py -v` 全绿（含 2 负控 + 4 语义变异）。
4. 跨期回归（`073`, `072`, `071`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"` / 零 `prop_own_value`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `CommandRuntime` 继承 `dsh_typert_protocol.index.typert_remote_service_ctor()`，以 `REMOTE_METHOD_DESCRIPTOR` 标记 `list` 与 `execute` 为 `@Remote`，内部通过 `dsh_scope.index.create_scoped_layers` + `create_named_entries` 实现全局与代理作用域覆盖层及事务回滚。
- 附件准入复用 `dsh_attachment.index.admit_encoded_images`、`attachment_error_create` 与 `is_attachment_error`，保持提交顺序并按上游契约收敛 `AttachmentError`、保留非 `AttachmentError` 与取消拒绝。

## 验收与复审结果（`abbbffc`）

- `verify.py check-source 074`：PASS（`manifests=397`, `vendor=9`, `symbols=8`, `scc_deferred_sources=[]`）。
- `verify.py compare 074`：PASS（`vitest=62/62`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=612b4bafdb42becf`；`ts-resolved-imports.json` 覆盖 `index.ts`, `brand.ts`, `builtin.ts`）。
- `tests/test_dsh_074_commands.py`：`3/3 OK`（`1594.231s`）；`tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`238.121s`）。
- 跨期回归：`073` (`31/31`)、`072` (`41/41`)、`071` (`32/32`)、`027` (`skip(probe)`) 全部 PASS。
- 独立复审：`8ad81a0f-d615-4bc4-a78d-fe3b1c794ac5`（`VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5`）。
