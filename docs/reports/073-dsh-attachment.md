# PLAN-073 交付报告 · `@deepseek-ai/dsh-attachment`

- **状态**：已完成并经独立复审通过（R1 `FAIL` → `b2149f5` 修复 → R2 `VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-attachment`（整包闭合 `6/6`；`scc_deferred_sources = []`；解锁 84 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/073-dsh-attachment.md) · [复审](../reviews/073-dsh-attachment.md) · [index](../../upstream/maps/packages/attachment/attachment/src/index.toml) / [admission](../../upstream/maps/packages/attachment/attachment/src/admission.toml) / [brand](../../upstream/maps/packages/attachment/attachment/src/brand.toml) / [error](../../upstream/maps/packages/attachment/attachment/src/error.toml) / [request-projection](../../upstream/maps/packages/attachment/attachment/src/request-projection.toml) / [types](../../upstream/maps/packages/attachment/attachment/src/types.toml)

## 交付内容

- `packages/attachment/attachment/pac.at`：纯 Auto 包定义。
- `packages/attachment/attachment/src/brand.at`：`AttachmentId`、`ImageVariantId`、`attachment_id`、`image_variant_id`。
- `packages/attachment/attachment/src/types.at`：`ImageAttachmentRef` 等 14 项附件类型定义与契约。
- `packages/attachment/attachment/src/error.at`：9 项图片准入错误码、17 项附件错误码、`AttachmentError`（继承 `dsh_llm.index.js_harness_error_proto`，`new_error_with_stack(message.clone(), "")`）、`is_attachment_error`、`is_image_admission_error`。
- `packages/attachment/attachment/src/request_projection.at`：纯 Auto IEEE-754 `f64` 牛顿迭代 `sqrt`/`floor`/`round`、向内收缩循环、`request_image_dimensions`、`long_edge_dimensions`。
- `packages/attachment/attachment/src/admission.at`：纯 Auto RFC 4648 规范化 base64 解码与回编码校验（拒绝非规范填充、空白、非零尾位及图片空载荷；文件空载荷合法返回 0 字节 `Uint8Array`）、`admit_encoded_images`、`admit_encoded_file`。
- `packages/attachment/attachment/src/index.at`：`AttachmentStore` 抽象服务基类（`validateImageBatch`/`saveImages`/`admitPromptContent`/`saveFile`/`saveFileStream`/`readFileStream` 异步可迭代对象与延迟中止/拒绝/`readImageRequest`/`imageHostPath`/`fileHostPath`/`isAttachmentError`）及完整桶再导出。
- `packages/attachment/attachment/tests/attachment.spec.at`、`tools/dsh/probes/attachment{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."073"]` + 5 `scc_peer_sources`）、6 份映射 TOML（`index.toml` 强制 `cordis.index`、`error.toml` 强制 `dsh_llm.index`）、`tools/dsh/verify.py`（`PLAN_SPECS["073"]`, `expected_vitest_count=31`）、`tests/test_dsh_073_attachment.py`。

## 提交记录

- `deedda7`：`feat(dsh-attachment): port @deepseek-ai/dsh-attachment (PLAN-073)`（20 文件，`+2616`）
- `b2149f5`：`fix(dsh-attachment): align readFileStream async iterable and AttachmentError stack`（5 文件，`+83 / -3`）

## 验证结果（基线 `b2149f5`）

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 073` | PASS（`manifests=397`, `vendor=9`, `symbols=11`, `scc_deferred_sources=[]`） |
| `verify.py compare 073` | PASS（`vitest=31/31`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=9ef5a979fe4c1374`） |
| `ts-resolved-imports.json` | 覆盖全部 5 份运行时 `.ts`（`index.ts`, `admission.ts`, `error.ts`, `brand.ts`, `request-projection.ts`） |
| `tests/test_dsh_073_attachment.py` | `3/3 OK`（`948.899s`；含 2 负控 + 4 语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`299.876s`） |
| 跨计划回归（`072`/`071`/`070`/`027`） | 全部 PASS（`41/41`, `32/32`, `12/12`, `skip(probe)`；均 `traces=8`, `first_diff=null`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` `prop_own_value`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | R1 `FAIL`（2 阻塞）→ `b2149f5` → R2 `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 3`） |

## 排障记录

1. 初版实施修正：消除 `index.at` 重复 `use`/`pub use`；`1.0e-15d` 改为十进制字面量 `0.000000000000001d`；`List<int>` 改写显式拷贝循环；Vitest 精确数量更新为 `31`；数值转换统一用 `n.to(f64)` / `x.to(i64)`；`Uint8Array` 长度改用 `buffer_byte_length()`；变异 3 修正为 `var valid = true`。
2. R1 复审修复（`b2149f5`）：`readFileStream` 改为返回 `AsyncIterable<Uint8Array>`（延迟 `throwIfAborted` 与 `ATTACHMENT_FILES_UNSUPPORTED` 拒绝至 `.next()`）；`attachment_error_create` 修正 `new_error_with_stack(message.clone(), "")` 传参顺序；探针新增 `call_0` 与 `[Symbol.asyncIterator]()` / `for await` 验证。

## 后续遗留（非阻塞）

见[复审报告](../reviews/073-dsh-attachment.md) `[N1]`–`[N3]`。
