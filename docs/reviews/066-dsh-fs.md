# PLAN-066 独立复审报告 · `@deepseek-ai/dsh-fs`

- **复审结论**：`PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）
- **复审基线**：分支 `plan-066-dev` @ `4de31fc`（对比 `main` @ `ee24de7`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/fs/fs/src/{index,types,errno}.at`（3/3 源文件）、`tests/fs.spec.at`、`upstream/dsh.lock`、3 份 `upstream/maps/packages/fs/fs/src/*.toml`、`tools/dsh/probes/fs{,-types}.ts`、`tools/dsh/verify.py`、`tests/test_dsh_066_fs.py`，以及适配新版 `auto.exe`（`2026-12-21 02:49:14`）的 4 处跨包最小借用/移动修复
- **独立复审会话**：`d670be44-d290-4a3a-a03c-ad76397764aa`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价（3/3 源文件 vs `9c2670d3`）**：
   - `types.at`：`fs_target_key`/`fs_version` 运行时恒等；`fs_error_codes` 精确 16 项且顺序一致；`FsError` 继承 `dsh_llm.index.js_harness_error_proto()`，设置 `name`/`message`/可枚举 `code` 及可选自有 `cause`（保留 `{ cause: undefined }`）；`is_fs_error` 先 `js_instanceof` 再走原型链。
   - `errno.at`：`fs_error_from_errno` 严格保留守卫顺序（`is_fs_error` → `!is_js_error` → `!proxy_has('code')` → `code.tag() != TAG_STR`）、精确诊断格式 `cannot <op> "<displayPath>": ...`、`{ cause: error }` 及全部错误码映射（`ENOENT`/`ENOTDIR`、`EACCES`/`EPERM`、`EISDIR`、default → `FS_IO_ERROR`）。
   - `index.at`：完整桶重导出；`FileSystem` 继承 Cordis `Service('fs')`（读取 `ctx.reflect._root_id`，零 `fiber.root_id`）；`watch()` 同步执行 `signal.throwIfAborted()` 后返回 rejected `Promise(FsError('Filesystem watching is not supported by this provider.', 'FS_IO_ERROR'))`；`sandboxMode` 默认 `undefined`；`processPathFromHostPath()` 返回 `undefined`。
2. **4 处跨包借用/移动最小修复**（全部经确认语义严格等价）：
   - `packages/llm/llm/src/attribution.at:124`：`raw.move` → `raw.clone()`（真实 use-after-move 修复）。
   - `packages/sandbox/sandbox/src/roots.at:569`：`var owned = val.clone(); out.push(owned.move)`。
   - `packages/core/tools/src/index.at:323`：`var owned = target.clone(); xs.push(owned.move)`。
   - `packages/core/session/src/tool_history.at:117,135`：`var owned_name = name.clone(); ...push(owned_name.move)`。
3. **纯净度与验证证据**：
   - 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `fiber.root_id`、零 `__pycache__`、全部跨包导入仅经 `<pkg>.index.*`、`FsCb`/`FsErrCtorCb`/`SpecCb` 均仅 2 字段、具名 `TAG_*`/`FN_*` 常量对齐 `vendor/cosmokit/src/misc.at:5-37`、全部 18 个改动文件 LF-only（`0` CRLF）。
   - `cmp066_r5` 收据哈希审计：`target_sha256`、`target_test_sha256`、`probe_sha256` 及 `72/72` `auto_consumed_files` 与 `4de31fc` 全匹配；`vitest=24/24`（`pending=0`）、`type_probe=0`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`ts_resolved_imports` 覆盖全部 3 份源文件。
   - `test_dsh_066_fs.py`：`3/3 OK`（824.514s，含 2 项负控 + 4 项语义变异）；`test_dsh_011_verify_contract.py`：`4/4 OK`（181.711s）；跨计划回归 `065`/`064`/`062`/`058`/`050`/`048`/`046`/`036`/`027` 全部 PASS。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（6 项）

- **[N1]** `types.at:109` 使用 `options.has_own(JsKey.str("cause"))` 而非原型链 `proxy_has`（与 `packages/llm/llm/src/error.at:72,107` 约定一致）。
- **[N2]** `types.at:128-134` `fst_ctor_dispatch` 对非字符串 `message`/`code` 归一化为 `""` 而非 JS `ToString`。
- **[N3]** `types.at:99` `js_fs_error_proto()` 在原型上以 `set_str` 设置 `name`（与 `packages/llm/llm/src/error.at:95,102` 一致）；实例自有 `name` 已定义为不可枚举。
- **[N4]** `index.at:122` 将 `sandboxMode` 定义为 `configurable: true`、`undefined` 数据描述符而非 getter（读取恒为 `undefined` 且允许子类覆盖）。
- **[N5]** `types.toml` / `errno.toml` 省略了 `[[tests]]` 条目（两份上游 spec 已由 `verify.py` 固定并全部执行，`24/24`）。
- **[N6]** `errno.at:45` `proxy_get(error.share(), JsKey.str("message"), error)` 将 `error` 作为 receiver 移出（安全，后续未再使用）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 6
```
