---
plan_id: PLAN-008
plan_revision: 1
stage: review
task_id: T-05
reviewed_commit: "9c4dd37070565e3103537415216eda0bfaca158a"
reviewed_sha: "9c4dd37070565e3103537415216eda0bfaca158a"
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: "9c2670d3bce5275e0d1610272958121af87787bb"
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-008 独立复审报告 · CosmoKit `types.ts` 类型判定与 Binary

> **复审结论**：**`outcome: pass`**（`reviewed_commit: 9c4dd37070565e3103537415216eda0bfaca158a`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 3 项 S4 非阻塞提示）。

- **Plan**：[008-dsh-cosmokit-binary.md](../plans/archived/008-dsh-cosmokit-binary.md)（`plan_id: PLAN-008`，`plan_revision: 1`，`status: in_review`，`current_step: 4 / 6`）
- **复审任务**：T-05（`owner_stage: review`，AC-01～04、V-01～05）
- **Worktree**：`D:/autostack/.wt/musk-008/auto-musk`（分支 `plan-008-dev`）
- **reviewed_commit / reviewed_sha**：`9c4dd37070565e3103537415216eda0bfaca158a`（`feat(dsh-008): port cosmokit is and Binary with dual Buffer/fallback parity`，12 files changed, +1731/-12）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；主检出当前分支 `master` at `da0d9842537f4ce72691d53ad9467eaa5a0b0a8`，零未提交改动）
- **复审约束遵守**：全部源码、测试、`upstream/dsh.lock`、`upstream/maps/**`、`tools/dsh/**`、`docs/designs/**` 与 `docs/plans/008-dsh-cosmokit-binary.md` 严格只读；全程使用 `python -B`（工作树内无 `__pycache__`）；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；全部临时检查与探针目录均在检查后清理；唯一仓内写入为本复审报告 `docs/reviews/008-dsh-cosmokit-binary.md`（未提交，保持 untracked）。

---

## 1. 复审命令与实测结果

以下全部命令均在 `D:/autostack/.wt/musk-008/auto-musk`（及工作树外独立 OS 临时目录）上于本复审会话独立执行，未修改任何源码或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git -C D:/autostack/.wt/musk-008/auto-musk rev-parse HEAD` & `git show --stat 9c4dd370...` | 0 | — | `HEAD` 确为 `9c4dd37070565e3103537415216eda0bfaca158a`；仅含 12 个对应文件（+1731/-12）；`D:/github/deepseek-harness` 工作树干净 |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-008/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-008\auto-musk 下无任何 reparse point` |
| `python -B tools/dsh/verify.py check-source 008 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-008/auto-musk` | 0 | — | `check-source PASS plan=008 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14`（事后清理临时输出目录） |
| `python -B tools/dsh/verify.py compare 008 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-008/auto-musk --keep-rc` | 0 | 41 s | `compare PASS plan=008 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=ab430657843d4fc8`；`exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`、`ts_node_flags=["--experimental-transform-types"]`、`first_diff=null`、`proof.engine="a2r"`（`a2r_dispatches=1`、`legacy_dispatches=0`；审计 `generated.rs` 后已清理保留目录） |
| `python -B -m unittest -v tests/test_dsh_008_cosmokit_binary.py` | 0 | 296.497 s | `Ran 7 tests in 296.497s — OK`（含依赖边/静态导入核验、错误 commit/blob/缺失 `depends_on`/删除符号拒绝、`compare 008` 全量对照，以及 3 项 Auto 变体负控 `binary-is-accepts-view`、`binary-from-source-ignores-view-offsets`、`binary-from-hex-mishandles-invalid-pair`） |
| V-05 回归：`compare 003`..`007`（均带 `--repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-008/auto-musk`） | 0 | ~350 s | `003` PASS（72.3s，5 cases / 25 traces，`bin_sha256=40a85c49df9390d0`）；`004` PASS（74.0s，`vitest=1/1`，5 cases / 8 traces，`bin_sha256=5939095474633dc1`）；`005` PASS（72.6s，4 cases / 6 traces，`bin_sha256=779c8c627933d85d`）；`006` PASS（71.5s，4 cases / 4 traces，`bin_sha256=f14bd86980307c0f`）；`007` PASS（59.9s，4 cases / 4 traces，`bin_sha256=71da0e24897d6ace`）；五项均 `first_diff=None`、`engine=a2r`、`a2r=1`、`legacy=0` |
| 独立 OS 临时目录 TS + Auto 边缘探针（`dsh008-rev-probe-*`） | 0 | — | `PROBE_MATCH=True`、`MISMATCHES=[]`（零长度 `ArrayBuffer`/`SharedArrayBuffer` 视图、非零偏移 `SharedArrayBuffer` `Uint8Array`/`DataView`、`is('Date', undefined)`、跨 realm `Date`/`ArrayBuffer`/`SharedArrayBuffer`、null-proto `Symbol.toStringTag`、`Buffer` 对 `Uint8Array`/`Buffer`、`Object` 对 `null`/`undefined`、空串、0..255 全字节双路径往返、`atob` 严格抛错与宽容空白、Node 单字符/中间 `=` 与 `fromHex` 奇数尾/`z1`） |

### 工具链与产物哈希记录（来自本次 `compare-receipt.json` 与 `Get-FileHash` 核验）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `auto-lang` 前置修复提交：`35384d801107f9e03797cfd821ad77ee62495df4`（`fix(a2x-rust): promote/move Str captures in move closures and CallClosure`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **A2R 代码生成证明（`compare-receipt.json` `proof`）**：`schema = auto.plan982.rust.proof/1`，`engine = a2r`，`a2r_dispatches = 1`，`legacy_dispatches = 0`。
- **关键文件 SHA-256**：
  - `upstream/licenses/cosmokit-LICENSE`：`034FB52B1D57360ECBAE6CB1632A88F86FD7C3D3F5631A5F082710203DDA0BE7`
  - `tools/dsh/probes/cosmokit-binary.ts`：`544C08484369597BDE882BEFCFCF79B2592805317308D39BFBBA50F8B952A283`（259 行）
  - `tools/dsh/probes/cosmokit-binary-types.ts`：`E4D6A42BAC1ACDEDF8F0D1AFD81CD2C2F7632D7696C5352782FA57C4B07A0653`（57 行）
  - `upstream/maps/vendor/cosmokit/src/types.toml`：`B726541F5874EF21B5E9CB3C54CBC930C08C784BB7F27E59D3801E9FEB78E371`（145 行）
  - `vendor/cosmokit/src/types.at`：`EDD58CEDF5E8CA2EB00E384A179421455B9B475CBDB9709977DD4170A7643682`（404 行）
  - `vendor/cosmokit/src/misc.at`：`F62BB3AD99501A71E09317BFEAE4631B6298A9C1F61B70AD6001D14BE2083BE1`（1710 行）
  - `vendor/cosmokit/tests/binary.spec.at`：`114632B1C481179AF49E49CEAB260F86A68CBFA95363FFCA4D18D7F0065CDA70`（235 行）
  - `vendor/cosmokit/tests/binary_consumer.at`：`849048927639257937EA50A9BC984B8274959DDD78DD7822214E8AC82229696E`（33 行）
  - `tests/test_dsh_008_cosmokit_binary.py`：`D857B08778E0E4E0E9DBF6ADE94AF6F76639FFD4CD578076BA0262B319FC0E13`（197 行）
  - 本次 `compare 008` 编译产出原生可执行文件 `types-verify.exe`：`ab430657843d4fc8436abc63c08b22a8908e31f3e4cfd806cc6c9c85a820c7c5`

---

## 2. 上游来源、分段映射与依赖核验（DSH RC `9c2670d3`）

直接对照 `D:/github/deepseek-harness` 冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`：

| 对象 | `upstream/dsh.lock` / `types.toml` 声明 | `git -C D:/github/deepseek-harness rev-parse 9c2670d3:...` 实测 | 结论 |
|---|---|---|---|
| `vendor/cosmokit/package.json` | `68a8153db08b194a688a51684f512eeeb4ff0928` | `68a8153db08b194a688a51684f512eeeb4ff0928` | ✅ |
| `vendor/cosmokit/LICENSE` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6`；本地 `upstream/licenses/cosmokit-LICENSE` SHA-256 `034FB52B1D57360ECBAE6CB1632A88F86FD7C3D3F5631A5F082710203DDA0BE7` | ✅ |
| `vendor/cosmokit/src/types.ts` | `0aab4420c16776750ae4c5891ec3d6c3a1a8231b` | `0aab4420c16776750ae4c5891ec3d6c3a1a8231b` | ✅ |

- **分段映射与依赖边核验**：
  - `upstream/maps/vendor/cosmokit/src/types.toml` 顶层标明 `status = "partial"`，并在 `[plans."008"]` 中将状态、探针和范围严格限定为 `lines 1-101`（`clone/deepEqual deferred to PLAN-009`），全部 14 条 `[[symbols]]` 与 4 条 `[[tests]]` 均带 `plan = "008"`，`tools/dsh/verify.py` 通过 `plan_map_cfg` 与 `_entry_applies_to_plan` 按计划隔离核验，未提前将整个 `types.ts` 标为完成。
  - `upstream/dsh.lock` `[leaves."008"]` 声明 `expected_static_imports = ["./misc.ts", "./volatile.ts"]`、`depends_on = ["003", "004"]`；`check-source 008` 统计 **397** 份成员清单（`vendor` 9），`manifest_edges.runtime: []`；`tests/test_dsh_008_cosmokit_binary.py` 已实测篡改 `depends_on` 被拒绝。
- **TS 类型探针与运行时执行**：`tools/dsh/probes/cosmokit-binary-types.ts`（`tsc --noEmit --strict`）与 `tools/dsh/probes/cosmokit-binary.ts`（`node --experimental-transform-types`）在隔离 RC 副本中均以退出码 `0` 通过，覆盖 `is` 双向重载、`Binary.Source`、四个别名及 `@ts-expect-error` 负例。

---

## 3. AC-01～04 与 V-01～05 逐项核验表

| 判据 | 要求摘要 | 实测证据 | 结论 |
|---|---|---|---|
| **AC-01 / V-01** | `is` 1 参闭包与 2 参即时判定（含显式 `undefined`）、跨 realm `Date`、`Symbol.toStringTag`、null 原型、基元包装标签、`Binary.is` vs `Binary.isSource` | `check-source 008` 校验 14 符号全部存在；`case_1_is_predicates` 21 项断言与 TS 全同（`[false,false,true,true,true,true,true,true,true,false,true,true,true,true,true,true,false,true,true,true,false]`）；`is('Date', undefined) == false`、`is_pred("Date")` 闭包容纳 `Date` 并拒绝 `{}`；`Binary.is_binary(view) == false`、`Binary.is_source(view) == true` | ✅ |
| **AC-02 / V-02 / V-03** | `Binary.fromSource` 保持 `ArrayBuffer`/`SharedArrayBuffer` 身份与种类、视图仅复制 `[byteOffset, byteOffset + byteLength)`；`Buffer` 存在与不可用双路径的编解码/截断/报错与容器类型对齐 | `case_2_binary_source_and_views`：`same_sab=true`、`same_ab=true`、`s1_tag="ArrayBuffer"`/`[20,30,40]`、`s2_bytes=[30,40]`、`s3_tag="SharedArrayBuffer"`/`[80,90]`；`case_3_base64_hex_and_env_branches`：`n_b64_ok_tag="ArrayBuffer"`、`n_b64_bad=[]`、`n_from_hex_inv=[255]`、`n_from_hex_odd=[171]`；无 `Buffer` 时 `fb_b64_ok_tag="Uint8Array"`、`fb_b64_ws=[1,2]`、`fb_b64_err=true`、`fb_hex_inv_tag="ArrayBuffer"`、`fb_hex_inv=[255,1,34]`、`fb_hex_zz=[0]`、`fb_hex_odd=[171]`；与 TS 逐字段一致 | ✅ |
| **AC-03 / V-04** | 4 个废弃别名与 Schemastery 外部消费者（`vendor/schemastery/src/index.ts:625-632`）一致；3 项 Auto 变体与删符号/错提交/改锁文件均失败 | `case_3` 四个别名与 TS 全同；`case_4_schemastery_arraybuffer_consumer` 经 `binary_consumer.at` 调用产品 `Binary.*` 与 TS 全同；`test_dsh_008_cosmokit_binary.py` 7/7 OK（3 项 Auto 变体均触发 `divergence` 失败） | ✅ |
| **AC-04 + V-05 + T-05** | 回归 `003`～`007`、核对 `SD-01` 与 `auto-lang` 修复 `35384d8011`、纯 Auto 与生成 Rust 审计、独立边缘探针 | `compare 003`～`007` 全部 PASS（`first_diff=None`、`engine=a2r`）；`docs/designs/014-native-harness.md:43` 已登记 `SD-01`；`vendor/cosmokit/` 18 个 `.at` 文件 0 处 `use.rs`/`extern "C"`；`generated.rs`（5531 行）0 处 `extern "C"`；独立边缘探针 `PROBE_MATCH=True` | ✅ |

---

## 4. 上游 `9c2670d3:vendor/cosmokit/src/types.ts`（L1–101）对照与生成 Rust 审计

### 4.1 纯 Auto 边界与关键字映射核查

扫描 `vendor/cosmokit/` 下全部 18 个 `.at` 文件（含 `src/` 6 个与 `tests/` 12 个）：**0 处 `use.rs`、0 处 `extern "C"`、0 处 Node/子进程调用**。

- 关键字透明映射：因 `is` 为 Auto 保留字（用于 `enum` 模式匹配），`types.at` 与 `types.toml` 将其显式映射为：
  - `is(type, value)`（2 参）→ `is_type(type_name Str, item JsVal) bool`（`types.at:94-96`）
  - `is(type)`（1 参）→ `is_pred(type_name Str) fn(JsVal) bool`（`types.at:99-101`）
  - `Binary.is` → `Binary.is_binary`（`types.at:323-325`）
  - `Binary.isSource` / `fromSource` / `toBase64` / `fromBase64` / `toHex` / `fromHex` → `Binary.is_source` / `from_source` / `to_base64` / `from_base64` / `to_hex` / `from_hex`（`types.at:327-388`），与四个顶层别名 `array_buffer_to_base64` / `base64_to_array_buffer` / `array_buffer_to_hex` / `hex_to_array_buffer`（`types.at:390-404`）。

### 4.2 逐符号控制流与语义对比（`types.ts` L1–101 vs `types.at` & `misc.at`）

1. **`GlobalConstructorNames` 与 `is`**（TS L4–17 vs `types.at:23-101`、`misc.at:20-36, 448-627, 753-901`）：
   - `instance_matches_global_ctor` 对 `JS_OBJECT` 先检查 `OBJ_PLAIN` 的 `null_proto` 标记（`Object.create(null)` 不通过 `instanceof Object`，转由 `to_string_tag()` 返回 `"Object"`），再检查 `item.is_cross_realm()`（跨 realm 对象不通过 `instanceof`，回落到 `to_string_tag()`）。
   - `to_string_tag()`（`misc.at:874-901`）依次映射基元（`Undefined`/`Null`/`Boolean`/`Number`/`String`/`Symbol`/`Function`/`Array`），对 `JS_OBJECT` 优先读取 `Symbol.toStringTag`（`sym_to_string_tag()`，`id = -101`）字符串属性覆盖，再按 `obj_kind` 返回 `"Date"` / `"RegExp"` / `"URL"` / `"ArrayBuffer"` / `"SharedArrayBuffer"` / `self.view_name()` / `"Object"`。
   - `Buffer` 视图在 `instance_matches_global_ctor` 中同时匹配 `"Buffer"` 与 `"Uint8Array"`（`types.at:65-70`），并在 `to_string_tag()` 中保留视图名语义，与 Node 中 `Buffer.from(...) instanceof Uint8Array` 及 `is('Buffer', ...)` 一致。
   - 1 参调用 `is_pred(type_name)` 返回 `move (item JsVal) => is_val(type_name, item.share())`；2 参调用 `is_type(type_name, JsVal.of_undefined())` 立即求值返回 `false`。
2. **`isArrayBufferLike` / `isArrayBufferSource` / `Binary.is` / `Binary.isSource` / `Binary.fromSource`**（TS L19–40 vs `types.at:103-109, 322-341`、`misc.at:765-872`）：
   - `Binary.is_binary` 仅对 `ArrayBuffer` 或 `SharedArrayBuffer` 返回 `true`（视图/Buffer 返回 `false`）；`Binary.is_source` 对缓冲区与 `ArrayBufferView` 均返回 `true`。
   - `Binary.from_source` 对视图调用 `source.buffer_bytes()`（`misc.at:860-872` 经 `view_backing().slice_bytes(off, off + bl)` 按 `[byteOffset, byteOffset + byteLength)` 切片），并依据 `backing.is_shared_array_buffer()` 构造全新的独立 `JsVal.of_shared_array_buffer` 或 `JsVal.of_array_buffer`；对非视图原样返回 `source`（`same_ref == true`）。
3. **`Binary.toBase64` / `fromBase64` / `toHex` / `fromHex` 及双路径**（TS L42–74 vs `types.at:111-387`）：
   - `to_base64` / `to_hex` 先经 `Binary.from_source` 规范化视图偏移切片再按标准 64 字符表（补 `=`）或小写 2 位 hex 编码。
   - `from_base64_with_env(source, has_buffer)`：
     - `has_buffer = true`（Node `Buffer` 分支）：`decode_base64_node_tolerant` 忽略非 base64 字符、遇到 `=` 终止、单余字符忽略，返回 `ArrayBuffer`。
     - `has_buffer = false`（无 `Buffer` 回退分支）：`decode_base64_atob_strict` 先剔除 WHATWG 五类 ASCII 空白（`\t \n \f \r ' '`），校验尾部 `=` 填充、`m % 4 != 1` 与非法字符（触发 `fail("InvalidCharacterError: ...")`），返回 `Uint8Array` 视图。
   - `from_hex_with_env(source, has_buffer)`：
     - `has_buffer = true`（Node `Buffer` 分支）：`decode_hex_node` 遇首个非法 hex 对即 `break` 截断，返回 `ArrayBuffer`。
     - `has_buffer = false`（无 `Buffer` 回退分支）：`decode_hex_fallback` 先剥离尾部单个奇数字符，再每 2 字符模拟 `parseInt(pair, 16)` + `Uint8Array.from`（首位有效次位无效取 `d0` 如 `"1z" -> 1`；首位无效取 `0` 如 `"z1" -> 0`），返回 `ArrayBuffer`。

### 4.3 `auto-lang` 修复 `35384d8011` 与生成 Rust 代码（`generated.rs`）审计

检查 `D:/autostack/auto-lang` 提交 `35384d801107f9e03797cfd821ad77ee62495df4` 及 `--keep-rc` 保留目录中的 `generated.rs`（共 5531 行，审计后已清理）：

- **100% A2R 产出**：`compare-receipt.json` 中 `proof.engine = "a2r"`、`a2r_dispatches = 1`、`legacy_dispatches = 0`；`generated.rs` 中 `extern "C"` 计数为 **0**，无任何 stub。
- **闭包移动捕获与间接调用落地**：
  - `lower_coll.rs` 在 `CreateClosure` 的 `CaptureMode::Move` 分支对 `Ty::Str | Ty::StrOwned` 提升视图/克隆所有权至 `A2xStr` 局部变量并按 `.as_str()` 传入闭包；在 `CallClosure` 分支将视图参数提升为 `A2xStr`。
  - 对应在 `generated.rs:4688-4692` 实测 `fn_p3_appm5_types_is_pred` 生成：
    - `let __cap_str_0_0: A2xStr = a2x_str_to_owned(l0_type_name)?;`
    - `return Ok(move |p0: RecT3_appm4_misc_JsVal| fn___closure_p3_appm5_types_is_pred_0(__cap_str_0_0.as_str(), &p0));`
  - 随附回归测试 `crates/a2x-rust/tests/dsh_008_closure_move_str.rs`（109 行）覆盖参数、局部变量、`CallClosure` 间接调用及多次调用场景。

---

## 5. 独立 OS 临时目录边缘探针（T-05 必验）

在工作树外隔离 OS 临时目录（`dsh008-rev-probe-*`，`TemporaryDirectory` 退出即自动清理）直接从 `9c2670d3` 检出 `vendor/cosmokit/src/types.ts`（连同 `misc.ts`、`volatile.ts`，使用 `node --experimental-transform-types` 执行），同时复制 `vendor/cosmokit/src/misc.at` 与 `types.at` 用 `auto.exe` + `rustc` 编译原生探针，全部实测 **`PROBE_MATCH=True`**（`MISMATCHES=[]`）：

1. **零长度视图与非零偏移 `SharedArrayBuffer` 视图**：
   - `new Uint8Array(ab, 2, 0)`：`Binary.is == false`、`Binary.isSource == true`、`Binary.fromSource` 返回 `ArrayBuffer` `[]`、`toBase64 == ""`、`toHex == ""`；
   - `new Uint8Array(sab, 3, 0)`：`Binary.fromSource` 返回 `SharedArrayBuffer` `[]`；
   - `new Uint8Array(sab, 1, 3)` 与 `new DataView(sab, 2, 2)`：`Binary.fromSource` 分别返回 `SharedArrayBuffer`（`same_ref == false`，`[22, 33, 44]`）与 `SharedArrayBuffer`（`[33, 44]`）。
2. **`is` 跨上下文、符号标签与边界类型**：
   - `is('Date', undefined) == false`、`is('Object', null) == false`、`is('Object', undefined) == false`；
   - `vm.runInNewContext` 构造的跨 realm `Date`、`ArrayBuffer`、`SharedArrayBuffer` 均返回 `true`；
   - `Object.assign(Object.create(null), { [Symbol.toStringTag]: 'Date' })` 返回 `true`；
   - `Buffer.from([1, 2])` 对 `is('Uint8Array', ...)` 与 `is('Buffer', ...)` 均返回 `true`。
3. **双环境编码/解码全字节与边界输入**：
   - 空串 `""`：Node 分支 `fromBase64("")` -> `ArrayBuffer []`、`fromHex("")` -> `ArrayBuffer []`；无 `Buffer` 分支 `fromBase64("")` -> `Uint8Array []`、`fromHex("")` -> `ArrayBuffer []`；
   - `0..255` 全 256 字节经 `toBase64`/`toHex` 往返在两条路径下全部一致；
   - 无 `Buffer` 分支 `fromBase64` 对 `["!!!", "A", "AA=A", "AQI=="]` 4 组非法输入均抛错，对 `"\t A\nQ\rI\f=\t "`（含 5 种 WHATWG ASCII 空白）正确解码 `[1, 2]`；
   - Node 分支 `fromBase64("A") == []`、`fromBase64("AQI=AQI=") == [1, 2]`（遇 `=` 截断）；
   - `fromHex("a") == []`；`fromHex("z1")` 在 Node 分支为 `[]`、无 `Buffer` 分支为 `[0]`。

---

## 6. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 边缘输入行为差异 | Node 实测 `Buffer.from("AQI-_w==", "base64")` 亦接纳 URL-safe 字符 `-`/`_`（得 `[1, 2, 62, 255]`），而 `types.at:181-214` `decode_base64_node_tolerant` 的 `base64_digit_val` 仅映射 `+`/`/`；另外无 `Buffer` 回退下 JS `parseInt(" a", 16) === 10`（跳过前导空白），而 `types.at:300-320` `decode_hex_fallback` 得 `[0]` | 非阻塞；均在标准 base64/hex 正常契约之外，若后续上层模块出现 base64url 或含空白十六进制输入再按实测补齐 |
| F-2 | S4（非阻塞） | 环境分支显式参数 | `types.at:343-387` 通过 `*_with_env(..., has_buffer)` 表达 Node `Buffer` 存在与不可用双路径，默认 `Binary.from_base64` / `from_hex` 固定取 `has_buffer = true`（原生 Auto 运行期无 `globalThis.Buffer` 对象） | 非阻塞；当前行为与 Node 默认服务端运行环境一致，保持探针持续覆盖两条分支即可 |
| F-3 | S4（非阻塞） | 文档前置引用 | `docs/designs/014-native-harness.md:43` 已包含链接 `[交付报告](../reports/008-dsh-cosmokit-binary.md)`，该报告按流程在 T-06 生成，当前工作树中尚未创建 | T-06 合入阶段按该路径生成 `docs/reports/008-dsh-cosmokit-binary.md`，并同步更新 `docs/roadmaps/native-harness.md` 的 PLAN-008 状态列 |

---

## 7. 交接建议

PLAN-008 在 committed baseline `9c4dd37070565e3103537415216eda0bfaca158a` 上通过全部 T-05 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-06（合入阶段）**：核实 `wt-guard.ps1`、rebase 到最新 `main`、快进合回、在主检出落地复验、生成 `docs/reports/008-dsh-cosmokit-binary.md`、更新计划与路线状态并归档至 `docs/plans/archived/008-dsh-cosmokit-binary.md` 后清理 worktree。
