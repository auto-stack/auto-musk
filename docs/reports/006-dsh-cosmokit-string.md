# PLAN-006 交付报告 · CosmoKit 字符串状态机、键名与类型别名

> 2026-12-13。[归档 Plan](../plans/archived/006-dsh-cosmokit-string.md) · [独立复审](../reviews/006-dsh-cosmokit-string.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/string.toml)

## 交付范围

- **纯 Auto 原生模块**：[`vendor/cosmokit/src/string.at`](../../vendor/cosmokit/src/string.at)（394 行），全程 **零手写 Rust/FFI 代码**（无 `use.rs` / `extern "C"`）且 **零运行时导入**（`expected_static_imports = []`），逐分支镜像 `9c2670d3bce5275e0d1610272958121af87787bb:vendor/cosmokit/src/string.ts`：
  - UTF-16 码元编解码与转换通道（`str_to_utf16`、`utf16_to_str`、`capitalize_utf16`、`uncapitalize_utf16`、`tokenize_utf16`），确保 `capitalize`/`uncapitalize` 仅作用于 UTF-16 首码元（保留非 BMP 代理对首位不误改写，并正确处理 `'ß' -> 'SS'` 与 `'İ' -> 'i\u{0307}'` 扩展、组合记号及空串）；
  - `camel_case`（严格仅替换 `/[_-][a-z]/g` 为 ASCII 大写）；
  - `STATE_DELIM` / `STATE_UPPER` / `STATE_LOWER` 状态机及 `tokenize`（含 `STATE_UPPER` 下 `next in [a-z]` 一位前瞻分词、连续分隔符去重、数字/CJK/非字母码元维持当前状态不变）、`param_case`、`snake_case`；
  - 运行时别名 `camelize`（委托 `camel_case`）与 `hyphenate`（委托 `param_case`）；
  - `PropertyKey`（`prop_str` / `prop_num` / `prop_sym` / `prop_sym_empty`）、`format_property` / `format_property_str` 与精确 ES `JSON.stringify` 字符串转义（`json_quote_utf16`）；
  - `trim_slash`（最多移除 1 个尾部 `/`）与 `sanitize`（缺首 `/` 时补 `/` 后调 `trim_slash`）。
- **消费者接线与差分验证**：
  - `vendor/cosmokit/tests/string_consumer.at`：镜像 `vendor/cordis/src/logger.ts` 的 `resolve_logger_name`（调用 `string.hyphenate`）与 `attach_logger_tracker`（调用 `misc.define_property_str`）；
  - `vendor/cosmokit/tests/string.spec.at` 与 `tools/dsh/probes/cosmokit-string.ts`：4 组 `TRACE|` 对照用例（大小写与 `tokenize` 状态机、UTF-16 码元与运行时别名、`formatProperty` 与路径裁剪、logger 消费者接线）；
  - `tools/dsh/probes/cosmokit-string-types.ts`：`tsc --noEmit --strict` 正反类型探针，验证 `Letter` 推导链及 `camelize<'x_y'>` (`'x_y'` vs `'xY'`)、`hyphenate<'AB'>` (`'-a-b'` vs `'ab'`)、`formatProperty({})` 拒绝；
  - `upstream/dsh.lock`（`[leaves."006"]`）、`upstream/maps/vendor/cosmokit/src/string.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["006"]` 配置 `ts_node_flags=("--experimental-transform-types",)` 并在 `compare-receipt.json` 记录 `commands["ts_driver"]` 与 `ts_node_flags`）、`tests/test_dsh_006_cosmokit_string.py`（7 项测试，含前瞻删减、尾斜杠全删及 TS 类型别名删除负控）。
- **设计同步与路线更新**：更新 `docs/designs/014-native-harness.md` §2.1（`SD-01`）与 `docs/roadmaps/native-harness.md` R2-A `PLAN-006` 状态。

## 上游 `auto-lang` 修复与语言边界

- **前置修复落地**：`vendor/cosmokit/src/string.at`（`trim_slash`、`sanitize`）与 `string_consumer.at`（`resolve_logger_name`）暴露 `ace-a2x-rust/src/lower_coll.rs` 在借用 `Str` 形参时的两处代码生成缺口。已在 `D:/autostack/auto-lang` `master` 落地 commit `2a98ed8b7a221db67d92f51661f2e078f83837af`（`fix(a2x-rust): promote borrowed Str params on return and skip redundant clone on multi-read let/assign`），新增回归测试 `crates/a2x-rust/tests/dsh_006_str_param_gaps.rs`，全量 `ace-a2x-rust` 测试通过后重编 `D:/autostack/auto-man/target/debug/auto.exe`。
- **工具链版本**：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`AUTO_ACE_RUST=ace`，`a2r_dispatches = 1, legacy_dispatches = 0`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，`node v25.2.1`，`pnpm 11.6.0`。
- **已知差异归档（`string.toml` `[gaps]`）**：
  1. Auto 暂无 TS 递归字面量模板类型（`Letter` / `camelize<S>` / `hyphenate<S>`），相关类型约束与运行时分歧保留在 `cosmokit-string-types.ts` 由 `tsc --strict` 独立验证；
  2. Auto 静态函数声明不具备 JS 一等函数指针 `===` 身份比较，`camelize === camelCase` 与 `hyphenate === paramCase` 由 TS 探针直接断言；
  3. Auto `Str` 为合法 UTF-8 序列，无法直接保存孤立未配对 UTF-16 代理码元，UTF-16 首码元边界语义通过 `List<int>` 码元队列及合法代理对用例（`😀a`、`𐐨a`）对齐。

## 提交记录（`plan-006-dev`）

| 提交 | 内容 |
|---|---|
| `bffd980` | `feat(dsh-006)`: 纯 Auto `string.at`、`string_consumer.at`、`string.spec.at`、TS 运行与类型探针、`dsh.lock` / `string.toml`、`verify.py`（`--experimental-transform-types` 选项与收据记录）、`test_dsh_006_cosmokit_string.py`、`SD-01` 与 Plan 状态（11 files, +1429/-6） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/006-dsh-cosmokit-string.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/006-dsh-cosmokit-string.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 大小写、分隔和前瞻分支 | 达成 | `__HTTPServer2FA-` 得 `http-server2-fa-` / `http_server2_fa_`，`x--a_B-c` 得 `x-A_BC`，空串、连续分隔符、尾大写、数字/中文穿插及独立非 BMP + 跨数字探针与 RC 100% 一致 |
| AC-02 别名类型与运行时等价 | 达成 | `capitalize('ßeta') == 'SSeta'`，代理对 `😀a`、`𐐨a` 与 `'\u0301a'` UTF-16 码元序列全同；`tsc --strict` 实证 `camelize<'x_y'> == 'x_y'` vs `'xY'`、`hyphenate<'AB'> == '-a-b'` vs `'ab'`，runtime `camelize`/`hyphenate` 与 `camelCase`/`paramCase` 等价 |
| AC-03 属性、路径、消费者与负控 | 达成 | `formatProperty`（标识符/引号/控制符/`0`/`-42`/`Symbol`）、`sanitize` / `trimSlash` 与 `logger.ts` 形态消费者全同；取消前瞻、全删尾斜杠及删除 `camelize`/`hyphenate` 类型别名三类变体均失败被捕获 |
| AC-04 回归、SD-01 与独立复审 | 达成 | V-05 回归（`003`/`004`/`005` 及 `001`/`003`/`004`/`005` 单测 31/31）全通过；T-05 独立复审（`reviewed_commit: bffd98051df9277a36087aa84873cac81ce78626`）`outcome: pass`，0 阻塞项；主干 `--ff-only` 落地复验全通过 |

## 实测命令

开发阶段（`bffd980`）、独立复审（`bffd980`）及主干落地（`main`）均验证以下命令通过：

1. `python -B tools/dsh/verify.py check-source 006 --repo D:/github/deepseek-harness` -> `check-source PASS plan=006 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14`
2. `python -B tools/dsh/verify.py compare 006 --repo D:/github/deepseek-harness` -> `compare PASS plan=006 vitest=skip(probe) auto_cases=4 traces=4`（`ts_node_flags=["--experimental-transform-types"]`、`exits.type_probe=0`、`exits.ts_driver=0`、`a2r_dispatches=1`、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_006_cosmokit_string.py` -> `Ran 7 tests ... OK`
4. `python -B -m unittest -v tests/test_dsh_001_deque.py tests/test_dsh_003_cosmokit_misc.py tests/test_dsh_004_cosmokit_volatile.py tests/test_dsh_005_cosmokit_array.py` -> `Ran 31 tests ... OK`
5. `python -B tools/dsh/verify.py compare 003` / `004` / `005` -> 全部 `compare PASS`
6. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-006/auto-musk` -> `wt-guard: clean`
