# PLAN-217 独立复审记录 · `@deepseek-ai/dsh-api-session-controller` Host 基础与子控制器模块（第 1 批，10/40）

- **复审子代理**: `936fa29a-1e2a-4830-9ede-7b872beaaf79`（只读独立复审）
- **上游锚点**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Round 1 基线**: `cb172e1fb39ceb11e1dc7a507910c4249915d225` → **VERDICT: FAIL**（`blocking_findings: 4`, `non_blocking_findings: 11`）
- **Round 2 基线**: `43b8f161912f3e0c529fd26d1426e9c0adea993c` → **VERDICT: PASS**（`blocking_findings: 0`, `non_blocking_findings: 7`）

## Round 1 Blocking Findings 修复与 Round 2 核验

| # | 位置 | 问题 | 修复与验证 | 状态 |
|:---|:---|:---|:---|:---|
| 1 | `catalog.at:327` | 同步 `listModels()` 抛出时传递了空参数列表，`failure.message` 变成 `"undefined"` | 改为 `promise_resolve(cat_dispatch("prov_err", pst, JsVal.of_undefined(), cat_one_arg(err)))`，probe `syncboom` 覆盖 `syncFailMsg: "sync boom"` | 已修复 |
| 2 | `catalog.at:258-260` | `refs` 为空时 `has_provider_api_key` 直接返回原始布尔 `false` 而非 `Promise<boolean>` | 改为 `return promise_resolve(JsVal.of_bool(false))`，probe `emptyKeyIsPromise` 校验 `typeof p?.then === 'function'` | 已修复 |
| 3 | `media_references.at:510-518` | `fs.resolve()` 同步抛出 `FsError` 时 `serve_file` 返回裸响应对象而非 `Promise<Response>` | 改为 `is_fs_error` 返回 `promise_resolve(mr_fail_resp(...))`，非 `FsError` 返回 `promise_reject(err)`，probe `/err/sync-sandbox` 覆盖 `syncFsIsPromise: true` / `sSyncSbx: 403` | 已修复 |
| 4 | `media_references.at:107-260` | `mr_percent_decode` 按字节直推 UTF-16 导致非 ASCII 乱码；`mr_encode_qs` 将 UTF-16 代理对编码为 CESU-8 | 重写 `mr_flush_utf8`（完整 1–4 字节 UTF-8 校验与代理对解码）和 `mr_encode_qs`（UTF-16 代理对组合为 4 字节 UTF-8，孤立代理映射 `%EF%BF%BD`），probe `/tmp/caf%C3%A9.png` 覆盖 `utf8Loc: "?path=%2Ftmp%2Fcaf%C3%A9.png&v=v1"` | 已修复 |

## 同步修复的 Non-Blocking 项

- `catalog.at`: `TAG_ARRAY` 兼容 `settingsPath` 遍历与 `apiKeyEnv` 判断；`resolveModelInfo` 同步抛错不再短路循环；`settings.describe`/`listConfigurableProviders` 包入 `try/catch` 返回 `promise_reject(err)`。
- `assistant_stream.at`: `_sas_empty_box` 共享缓存 `EMPTY_BASELINE`。
- `control.at`: `ctl_baseline` 包入 `try/catch`，抛错时调用 `ctl_cleanup_iter(st)` 并返回 `promise_reject(err)`。
- `upstream/maps/packages/api/session-controller/src/assistant-stream.toml`: `test_path`/`test_blob` 修正为 `assistant-stream.host.spec.ts` (`bc69bb88f81d21194993acae3e8cc7ff844d5104`)。

## 遗留 Non-Blocking 项（7，无阻塞）

1. `media_references.at:124-156`: 非法 3/4 字节 UTF-8 序列回退策略按 `i += 1` 而非 WHATWG maximal-subpart；合法 UTF-8 不受影响，且 4 字节 emoji 代理对暂无运行时 probe 向量（数学逻辑静态核验无误）。
2. `catalog.at:71-86`: `cat_err_msg` 从任意 `TAG_OBJECT` 提取 `.message`，非整数有限浮点显示为 `"[object Object]"`。
3. `assistant_stream.at:42-50`: `sas_i32` 截断浮点/非有限 `revision`/`index`。
4. `history.at:70-82`: `validate_history_window` 使用 `hs_i32` 比较 `minMessages > maxMessages`。
5. `media_references.at:305,323,369`: `maxBytes.as_int()` 假设 `maxImageBytes` 在 `i32` 范围；`after_read` 未做 `.slice()` 拷贝。
6. `media_references.at:222-232`: `mr_is_absolute` 同时接受 POSIX 与 Windows 绝对路径。
7. `tools/dsh/verify.py`: 仅新增 `"217"` `PlanSpec`（`+97` 行）。

## 最终结论

- `VERDICT: PASS`
- `blocking_findings: 0`
- `non_blocking_findings: 7`
