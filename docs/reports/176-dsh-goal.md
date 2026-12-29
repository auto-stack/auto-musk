# PLAN-176 交付报告：`@deepseek-ai/dsh-goal` 服务与投影入口（第 2/2 片，6/6 完整包闭合）

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-goal` (`packages/goal/goal`, **第 2/2 片，6/6 完整包闭合**；与 `PLAN-175` 合计 6/6)
- **Review Verdict**: `PASS`（次轮 `b9a4b30`，0 阻塞问题，见 [176-dsh-goal.md](../reviews/176-dsh-goal.md)）

## 交付内容
- `packages/goal/goal/src/index.at`（镜像 `index.ts`，652L）
- `packages/goal/goal/tests/dsh_goal.spec.at`（3 用例 × 2 步 = 6 轨迹，含 `inheritsRemoteService` 双端校验）
- `upstream/maps/packages/goal/goal/src/index.toml`（11 符号，`rust_ffi = false`）
- `tools/dsh/probes/dsh-goal{,-types}.ts`
- `tests/test_dsh_176_goal.py`（5 个状态安全变异锚点：`wrong_projection_state_version`, `wrong_default_max_goal_rounds`, `wrong_empty_edit_code`, `wrong_resume_active_armed_code`, `wrong_remote_export_name`）
- `upstream/dsh.lock`（`[leaves."176"]`, `scc_deferred_sources = []`）、`tools/dsh/verify.py`（`PLAN_SPECS["176"]`）

## 关键修复
1. `seenGoalIds` 跨模块表示对齐：`fold.at` 存为 `JsVal` 数组，将 `index.at` 中 `gs_set_new`/`gs_set_add`/`gs_set_values` 由 `{ __goal_seen: {} }` 对象统一改为数组，修复 `trap:ObjectMissing`。
2. Auto 语法适配：IEEE-754 `(f - f) == 0.0d` 替代 `e308d` 字面量；重命名保留关键字局部变量 `view`/`spec`；移除与 `pub use` 重复的私有 `use`；`char_at(...).to_codepoint()`；补齐 `Context { js_val, root_id }`、`register_js_function` 与 `.move`。
3. 复审修复（`b9a4b30`）：`js_goal_service_proto()` 继承 `TypertRemoteService.prototype`；`gs_parse_goal_projection_state` 改用数组去重避免原型键碰撞。

## 验证结果
- `0d0b65b`：`check-source 176` `PASS`（`manifests=397 vendor=9 symbols=11`）；`compare 176` `PASS`（`vitest=36/36`, `auto_cases=3`, `traces=6`, `bin_sha256=141826a854cd78eb`）；`tests.test_dsh_176_goal` `4/4 OK`（`984.911s`，5/5 变异击杀）
- `b9a4b30`：`test_01_check_source_and_purity` + `test_04_compare_parity` `2/2 OK`（`191.059s`）
- 代码纯净度：0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token
