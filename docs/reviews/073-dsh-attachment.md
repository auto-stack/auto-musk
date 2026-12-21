# PLAN-073 独立复审报告 · `@deepseek-ai/dsh-attachment`

- **复审结论**：`PASS`（R1 `FAIL` 2 项阻塞 → 修复 `b2149f5` → R2 `PASS`, `blocking_findings: 0`, `non_blocking_findings: 3`）
- **复审基线**：分支 `plan-073-dev` @ `b2149f543559a0cc50f50b76fb4a4d74f9596eda`（对比 `main` @ `33e86e6`；含 `deedda7` + `b2149f5`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/attachment/attachment/pac.at`、`src/{brand,types,error,request_projection,admission,index}.at`（6/6 源文件）、`tests/attachment.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/attachment/attachment/src/{brand,types,error,request-projection,admission,index}.toml`、`tools/dsh/probes/attachment{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["073"]`）、`tests/test_dsh_073_attachment.py`、`docs/plans/073-dsh-attachment.md`
- **独立复审会话**：R1 `28c7449f-52f3-41a6-81f5-88036e490cc4`（只读 `self` subagent） → R2 `ff71973e-2ce1-4804-a37c-c8a20134b72d`（只读 `self` subagent）

## 复审轮次与修复记录

### R1（`28c7449f-52f3-41a6-81f5-88036e490cc4`）— `FAIL`（2 项阻塞）

1. **[HIGH] `packages/attachment/attachment/src/index.at:398-406`（`readFileStream`）**：初版直接返回 rejected Promise 并在中止时同步抛错，未匹配上游 `async *readFileStream` 返回 `AsyncIterable<Uint8Array>`、将 `signal?.throwIfAborted()` 与 `ATTACHMENT_FILES_UNSUPPORTED` 拒绝延迟至 `.next()` 的语义。
2. **[MEDIUM] `packages/attachment/attachment/src/error.at:142`（`attachment_error_create`）**：`new_error_with_stack("Error", message.clone())` 传参顺序颠倒（`vendor/cordis/src/utils.at:92` 签名为 `(message, stack_str)`），导致 `err.stack === message`。
3. **[DOC] `docs/plans/073-dsh-attachment.md:38`**：文档表述仍写 `JsVal.of_int(n).as_f64()`，与实际 `n.to(f64)` / `x.to(i64)` 不一致。

### 修复提交 `b2149f5`

- `packages/attachment/attachment/src/index.at:400-439`：导入 `cosmokit.index.define_property` 与 `cordis.index.sym_async_iterator`；`readFileStream` 返回含 `next` 与 `[Symbol.asyncIterator]`（`return_self` 返回 `iter.share()`）的异步可迭代对象，持 `done` 状态位；首次 `.next()` 将 `done` 置 `true`、在 `try ... catch m` 中执行 `check_throw_if_aborted(sig)` 并转为 `promise_reject(err_val)`，否则返回 `promise_reject(ATTACHMENT_FILES_UNSUPPORTED)`；后续 `.next()` 返回 `promise_resolve({ value: undefined, done: true })`。
- `packages/attachment/attachment/src/error.at:142`：修正为 `new_error_with_stack(message.clone(), "")`。
- `docs/plans/073-dsh-attachment.md:38`：修正为 `n.to(f64)` 与 `x.to(i64)`。
- `packages/attachment/attachment/tests/attachment.spec.at` 与 `tools/dsh/probes/attachment.ts`：补充 `call_0` 并经 `[Symbol.asyncIterator]()` / `for await` 校验 `readFileStreamErr`（`AttachmentError:ATTACHMENT_FILES_UNSUPPORTED`）与 `readFileStreamAbort`（`true`）。

### R2（`ff71973e-2ce1-4804-a37c-c8a20134b72d`）— `PASS`（`blocking_findings: 0`, `non_blocking_findings: 3`）

- R1 全部 3 项发现确认修复到位。
- 直接核对上游 6 份源文件、20 个变更文件、`0` `.rs`、`0` `use.rs` / `extern "C"` / `prop_own_value`、`0` 非桶跨包导入、全部 `JsCallable`（`AeCtorCb`, `AsCb`, `SpCb`）均为 2 字段、`TAG_*` 对齐 `vendor/cosmokit/src/misc.at:5-19`、`0` CRLF。
- 直接重算 8 份源文件/测试/探针 SHA256 与 `source-check.json` / `compare-receipt.json` 完全一致，并直跑只读 `check-source 073` 通过（`manifests=397`, `vendor=9`, `symbols=11`）。
- 核对收据 `compare-receipt.json`（`vitest=31/31`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `binary_sha256="9ef5a979fe4c137492bc5917b160b0e76de805edeaee59cc120bc5b18d6ada44"`）、`ts-resolved-imports.json`（覆盖全部 5 份运行时 `.ts`）与 `auto-traces.jsonl` 第 11 行。

## R2 非阻塞发现（3 项）

- **[N1]** `packages/attachment/attachment/src/index.at:407` 与 `vendor/cosmokit/src/misc.at:3675`：`define_property` 将 `[Symbol.asyncIterator]` 设为 `configurable: false`（JS `%AsyncIteratorPrototype%[Symbol.asyncIterator]` 为 `configurable: true`）；且 `return_self` 捕获 `iter.share()` 形成短生命周期自引用。
- **[N2]** `packages/attachment/attachment/tests/attachment.spec.at:553-570` 与 `tools/dsh/probes/attachment.ts:268-285`：未在拒绝后显式二次调用 `.next()` 断言 `{ value: undefined, done: true }`（代码路径 `index.at:413-421` 已人工核验）。
- **[N3]** `packages/attachment/attachment/src/error.at:142`：`stack` 传空串 `""`，与仓内其它包既有约定一致（如 `packages/boot/app-boot/src/index.at:2116`、`packages/core/agent-loop/src/agent.at:202`）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 3
```
