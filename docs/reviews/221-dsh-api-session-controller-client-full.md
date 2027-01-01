# PLAN-221 独立复审：`@deepseek-ai/dsh-api-session-controller` Client Manager, Service & Entrypoint

- **复审结论**: `VERDICT: PASS`（`blocking_findings: 0`）
- **复审员**: `PLAN-221 Independent Reviewer`（`31eb14b6-98ad-41dc-a598-826db57f6d26`，只读独立子会话）
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **对应源码**:
  - `packages/api/session-controller/src/client/sessions/manager.ts`（blob `e7450ca9734de87032f3d19f6143b1854421e39a`）→ `manager.at`
  - `packages/api/session-controller/src/client/sessions/service.ts`（blob `86b1ad4757e97ef54f8e5ed1a49d3d6f202cf325`）→ `service.at`
  - `packages/api/session-controller/src/client/index.ts`（blob `b9600f36a66e72efe0ad6ffd9c29d0cf38916a55`）→ `index.at`
- **实现提交**: `f90153b`

## 核验要点

- 上游 blob、3 份 symbol map、`upstream/dsh.lock` `[leaves."221"]`、`tools/dsh/verify.py` `PLAN_SPECS["221"]` 与 `packages/api/session-controller/pac.at`（`dsh_util_workspace_path`）全部一致。
- 逐方法逐分支核验通过：`manager.at`、`service.at`、`client/index.at` 全部分支与冻结上游 `9c2670d3` 对齐。
- 纯 Auto 与 `JsVal` 所有权卫生：零 `.rs`、零 FFI、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 symlink、零未 `.share()` 复用、零 `!fn().method()` 优先级缺陷、零魔法 `1`（统一 `TAG_NULL`），`SessionCreateError`/`SessionForkError` 均使用 `FN_CLASS = 5`。

## 非阻塞备注（4 项）

1. `sv_incremented_title`（`service.at:382–414`）：上游正则无 `/s` 标志，不匹配 `\n`/`\r`/`\u2028`/`\u2029`；当前后缀扫描未过滤行终止符（上游单测无多行标题用例）。
2. `mg_same_opt_val`（`manager.at:164–175`）：`ta != tb` 未跨 `TAG_INT`/`TAG_NEG_ZERO`/`TAG_FLOAT` 归一化（`mg_build_list_snapshot` 已对 `updatedAt` 统一用 `JsVal.of_float`）。
3. `create` 默认参数（`manager.at:1285`、`service.at:1175`）：使用 `is_nullable` 会将显式 `null` 归为 `{}`（严格 JS 默认参数仅替换 `undefined`）。
4. `rp_ok` 不可达分支 `assert_never`（`manager.at:1079`）：传入 `kind_v` 而非 `val`。
