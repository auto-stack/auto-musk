---
plan_id: PLAN-006
plan_revision: 1
stage: review
task_id: T-05
reviewed_commit: bffd98051df9277a36087aa84873cac81ce78626
reviewed_sha: bffd98051df9277a36087aa84873cac81ce78626
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
---

# PLAN-006 独立复审报告 · CosmoKit 字符串状态机、键名与类型别名

> **复审结论**：**`outcome: pass`**（`reviewed_commit: bffd98051df9277a36087aa84873cac81ce78626`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 1 项 S4 非阻塞提示）。

- **Plan**：[006-dsh-cosmokit-string.md](../plans/archived/006-dsh-cosmokit-string.md)（`plan_id: PLAN-006`，`plan_revision: 1`，`status: in_progress`，`current_step: 4 / 6`）
- **复审任务**：T-05（`owner_stage: review`，AC-01～04、V-01～05）
- **Worktree**：`D:/autostack/.wt/musk-006/auto-musk`（分支 `plan-006-dev`）
- **reviewed_commit / reviewed_sha**：`bffd98051df9277a36087aa84873cac81ce78626`（`feat(dsh-006): port cosmokit/string.ts to pure Auto with UTF-16 state machine and differential verification`，11 files changed, +1429/-6）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；主检出当前分支 `master` at `da0d9842537f4ce472691d53ad9467eaa5a0b0a8`，零未提交改动）
- **复审约束遵守**：全部源码、测试、`upstream/dsh.lock`、`upstream/maps/**`、`tools/dsh/**`、`docs/designs/**` 与 `docs/plans/006-dsh-cosmokit-string.md` 严格只读；全程使用 `python -B`（工作树内无 `__pycache__`）；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；全部临时检查与探针目录均在检查后清理；唯一仓内写入为本复审报告 `docs/reviews/006-dsh-cosmokit-string.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在 `D:/autostack/.wt/musk-006/auto-musk`（及工作树外独立 OS 临时目录）上于本复审会话独立执行，未修改任何源码或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git rev-parse HEAD` & `git status --short` & `git show --stat bffd9805...` | 0 | — | `HEAD` 确为 `bffd98051df9277a36087aa84873cac81ce78626`；复审前工作树干净；仅含 11 个对应文件（+1429/-6）；`D:/github/deepseek-harness` 工作树干净 |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-006/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-006\auto-musk 下无任何 reparse point` |
| `python -B tools/dsh/verify.py check-source 006 --repo D:/github/deepseek-harness` | 0 | — | `check-source PASS plan=006 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14`（事后清理临时输出目录） |
| `python -B tools/dsh/verify.py compare 006 --repo D:/github/deepseek-harness --keep-rc` | 0 | ~56 s | `compare PASS plan=006 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=c0daf7d13b73e9b2`；`exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`、`ts_node_flags=["--experimental-transform-types"]`、`first_diff=null`、`proof.engine="a2r"`（检查 `generated.rs` 后已清理保留目录） |
| `python -B -m unittest -v tests/test_dsh_006_cosmokit_string.py` | 0 | 229.548 s | `Ran 7 tests in 229.548s — OK`（含零运行时导入核验、错误 commit/blob/删除符号拒绝、`compare 006` 全量对照、Auto 变体负控 `remove-acronym-lookahead` 与 `strip-all-trailing-slashes`，以及 TS 类型别名删除负控） |
| `python -B tools/dsh/verify.py compare 005 --repo D:/github/deepseek-harness` | 0 | 1m 18s | `compare PASS plan=005 vitest=skip(probe) auto_cases=4 traces=6 bin_sha256=5836c7720fafabc2`；`first_diff=null`、`proof.engine="a2r"`（事后清理临时输出目录） |
| 独立 OS 临时目录 TS + Auto 边缘探针（`dsh006-rev-probe-*`） | 0 | — | `PROBE_MATCH=True`（状态跨数字/标点、非 BMP UTF-16 输入、运行时 `camelize`/`hyphenate` 全字段逐字节一致）；`tsc --strict` 合法断言 `TSC_OK=0`、伪造运行时等式断言 `TSC_BAD=2` |

### 工具链与产物哈希记录（来自本次 `compare-receipt.json` 与哈希核验）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `auto-lang` 前置修复提交：`2a98ed8b7a221db67d92f51661f2e078f83837af`（`fix(a2x-rust): promote borrowed Str params on return and skip redundant clone on multi-read let/assign`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **A2R 代码生成证明（`compare-receipt.json` `proof`）**：`schema = auto.plan982.rust.proof/1`，`engine = a2r`，`a2r_dispatches = 1`，`legacy_dispatches = 0`。
- **关键文件 SHA-256**：
  - `upstream/licenses/cosmokit-LICENSE`：`034fb52b1d57360ecbae6cb1632a88f86fd7c3d3f5631a5f082710203dda0be7`（1071 字节 / 21 行）
  - `tools/dsh/probes/cosmokit-string.ts`：`365c32eb2094b5ca9cec562af94a2e3a23afca8da9a85172fe13d34c2f3009cb`（4561 字节 / 164 行）
  - `tools/dsh/probes/cosmokit-string-types.ts`：`a51b220363afa375b2e319baa9aa96ddb5a756a87da85214c2b0d171c7c3ba81`（1971 字节 / 66 行）
  - `upstream/maps/vendor/cosmokit/src/string.toml`：`c57a837efe5e582d584e9f1c416207021b725e6648eb0078e519cb8a1579f333`（6911 字节 / 154 行）
  - `vendor/cosmokit/src/string.at`：`27909abeb5ce87a7846ffbfce80b5b69b9bfcaee680fee7ca471b6e4a5089d7a`（12039 字节 / 482 行）
  - `vendor/cosmokit/tests/string.spec.at`：`594710bcdbd861c930a2ebd912076e6c7521717d6c575895df8321616b1fbb2f`（7935 字节 / 263 行）
  - `vendor/cosmokit/tests/string_consumer.at`：`9e804e353ceaf02d8d590d9c2b83bbbe33e9a89973bdebbabcca353c97059a5b`（612 字节 / 20 行）
  - `tests/test_dsh_006_cosmokit_string.py`：`a70f42702162e9638c388604e697b59007ba1db3b89555fc045e7c5bca94bd64`（9882 字节 / 227 行）
  - 编译产出原生可执行文件 `string-verify.exe`：`c0daf7d13b73e9b22bef9f93df2c80ed59f52f36bbffc2535c2783363fd517d3`

---

## 2. 上游来源、许可证与零依赖核验（DSH RC `9c2670d3`）

直接对照 `D:/github/deepseek-harness` 冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`：

| 对象 | `upstream/dsh.lock` / `string.toml` 声明 | `git -C D:/github/deepseek-harness rev-parse 9c2670d3:...` 实测 | 结论 |
|---|---|---|---|
| `vendor/cosmokit/package.json` | `68a8153db08b194a688a51684f512eeeb4ff0928` | `68a8153db08b194a688a51684f512eeeb4ff0928` | ✅ |
| `vendor/cosmokit/LICENSE` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6`；本地 `upstream/licenses/cosmokit-LICENSE` 1071 字节（SHA-256 `034fb52b1d57360ecbae6cb1632a88f86fd7c3d3f5631a5f082710203dda0be7`） | ✅ |
| `vendor/cosmokit/src/string.ts` | `6f7084488196e9d73075dfcdb72cd5998ba6dfe6` | `6f7084488196e9d73075dfcdb72cd5998ba6dfe6` | ✅ |

- **零运行时依赖核验**：`check-source 006` 统计 **397** 份成员清单（`vendor` 9），叶 `006`（`vendor/cosmokit/src/string.ts`）`static_imports: []`、`manifest_edges.runtime: []`；`upstream/dsh.lock` `[leaves."006"]` 声明 `expected_static_imports = []`、`depends_on = []`；`vendor/cosmokit/src/string.at` 顶部无任何 `use` 导入声明。
- **`const enum` 执行与 `tsc --strict` 类型验证**：`tools/dsh/verify.py` `PLAN_SPECS["006"]` 配置 `ts_node_flags=("--experimental-transform-types",)`，并在 `compare-receipt.json` 中记录 `ts_node_flags` 与完整 `commands.ts_driver` 命令；隔离 RC 副本中执行 `node --experimental-transform-types` 运行时探针（`cosmokit-string.ts`）及 `tsc --noEmit --strict` 类型探针（`cosmokit-string-types.ts`）均以退出码 `0` 通过。

---

## 3. AC-01～04 与 V-01～05 逐项核验表

| 判据 | 要求摘要 | 实测证据 | 结论 |
|---|---|---|---|
| **AC-01 / V-01** | `State.DELIM`/`UPPER`/`LOWER`、`tokenize` 一次前瞻、连续分隔符压缩、状态跨非字母延续、`camelCase`/`paramCase`/`snakeCase` 等价 | `check-source 006` 校验 14 符号全部存在；`run_case_1`（13 组输入）与 TS 探针逐项一致：`__HTTPServer2FA-` -> `http-server2-fa-` / `http_server2_fa_` / `__HTTPServer2FA-`；`x--a_B-c` -> `x-a-b-c` / `x_a_b_c` / `x-A_BC`；`""`、`--__a___b--`、`fooA`、`XML`、`v2Beta3D`、`中文HTTPServer测试`、`foo_`、`HTTPServer`、`a-b_c`、`foo-1barBaz`、`a_1_2B` 全部匹配 | ✅ |
| **AC-02 / V-02** | `capitalize`/`uncapitalize` UTF-16 码元 0 转换、多字符扩展、代理对处理、`camelize`/`hyphenate` 运行时别名与类型规则分歧 | `run_case_2` 实测 `capitalize("ßeta")="SSeta"`（`[83,83,101,116,97]`）、`capitalize("😀a")="😀a"`（`[55357,56832,97]`）、`capitalize("𐐨a")="𐐨a"`（`[55297,56360,97]`）、`capitalize("\u0301a")="\u0301a"`、`uncapitalize("İa")="i\u0307a"`（`[105,775,97]`）；`camelize("x_y")="xY"`、`hyphenate("AB")="ab"`；`cosmokit-string-types.ts` 验证 `camelize<'x_y'> == 'x_y'`、`hyphenate<'AB'> == '-a-b'` 及 `@ts-expect-error` 反向拒绝 | ✅ |
| **AC-03 / V-03 / V-04** | `formatProperty`（标识符/JSON 转义/数字/Symbol）、`trimSlash`/`sanitize`、`logger.ts` 形态消费者、三项负对照均失败 | `run_case_3` 实测 `.foo`、`.$x`、`._1`、`[""]`、`["a.b"]`、`["123abc"]`、`["a\"b\nc\td\\e\u0007"]`、`[0]`、`[-42]`、`[Symbol(x)]`、`[Symbol()]`，`trim_slash("a///")="a//"`、`sanitize("/")=""`、`sanitize("a//")="/a/"`；`run_case_4` 实测 `string_consumer`（`resolve_logger_name` + `attach_logger_tracker`）`fiber_http="http-server"`、`fiber_service="my-service2-fa"`、`own_keys=["name"]`、`tracker_ok=true`；`test_dsh_006_cosmokit_string.py` 7/7 通过（含 `remove-acronym-lookahead`、`strip-all-trailing-slashes`、`camelize`/`hyphenate` 类型别名隐藏负对照） | ✅ |
| **AC-04 + V-05 + T-05** | 回归 005、核对 SD-01 与 `auto-lang` 修复 `2a98ed8b7a`、纯 Auto 与生成 Rust 审计、独立边缘探针 | `compare 005` PASS（6 步零差异）；`docs/designs/014-native-harness.md` SD-01 已登记；`vendor/cosmokit/*.at` 0 处 `use.rs`/`extern "C"`；`generated.rs`（4704 行）`extern "C"` 计数 0 且完整物化全部函数；独立边缘探针 `PROBE_MATCH=True`、`TSC_OK=0`、`TSC_BAD=2` | ✅ |

---

## 4. 上游 `9c2670d3:vendor/cosmokit/src/string.ts` 逐行控制流对照与生成 Rust 审计

### 4.1 纯 Auto 边界扫描

扫描 `vendor/cosmokit/` 下全部 12 份 `.at` 文件，全部为纯 Auto 实现（0 处 `use.rs`、0 处 `extern "C"`）：
- `vendor/cosmokit/src/string.at`（482 行）：`use_rs=False`，`extern_c=False`，0 个 `use` 运行时导入
- `vendor/cosmokit/tests/string.spec.at`（263 行）：`use_rs=False`，`extern_c=False`
- `vendor/cosmokit/tests/string_consumer.at`（20 行）：`use_rs=False`，`extern_c=False`

### 4.2 逐函数控制流对比（`9c2670d3:vendor/cosmokit/src/string.ts` vs `string.at`）

1. **`capitalize` / `uncapitalize`**（TS L2–9 vs `string.at:233-297`）：
   - TS `source.charAt(0).toUpperCase() + source.slice(1)`（及 `toLowerCase()`）按 UTF-16 码元 0 操作。
   - Auto 通过 `str_to_utf16` 展开码元序列；`capitalize_utf16` / `uncapitalize_utf16` 若 `n == 0` 返回空表；若 `is_surrogate(u0)`（`0xD800..0xDFFF`）原样保留 `u0`（匹配 JS 对孤立高位代理不转换大小写），否则将 `char.from_codepoint(u0).to(Str)` 经 `.to_upper()` / `.to_lower()` 转回 UTF-16 单元压入结果（保留 `'ß' -> 'SS'` 与 `'İ' -> 'i\u0307'` 等多码元扩展），随后原样拷贝 `units[1..n]`，经 `utf16_to_str` 重组代理对。语义一致。
2. **`camelCase`**（TS L12–14 vs `string.at:300-319`）：
   - TS `source.replace(/[_-][a-z]/g, str => str.slice(1).toUpperCase())`。
   - Auto 在 UTF-16 码元上遍历：`code == 95 || code == 45` 且 `i + 1 < n` 且 `next` 在 `97..122` 时输出 `next - 32` 并步进 `i = i + 2`；否则原样输出 `code` 并 `i = i + 1`。精确匹配 `/[_-][a-z]/g` 的非重叠贪心扫描（如 `"-_a"` 保留 `'-'` 后消费 `"_a"` 为 `'A'`）。
3. **`State` + `tokenize` / `paramCase` / `snakeCase`**（TS L16–57 vs `string.at:5-7, 333-392`）：
   - TS `const enum State { DELIM, UPPER, LOWER }` 对应 `STATE_DELIM = 0`、`STATE_UPPER = 1`、`STATE_LOWER = 2`。
   - `tokenize_utf16` 逐分支与 TS 一一对应：
     - `65..90`（`A-Z`）：若 `state == STATE_UPPER`，前瞻下一码元 `next`（越界时为 `-1`，对应 JS `charCodeAt(i + 1)` 返回 `NaN` 使区间判断为 `false`），仅当 `next in 97..122` 时插入 `delimiter`，再输出 `code + 32`；否则若 `state != STATE_DELIM` 插入 `delimiter`，再输出 `code + 32`；置 `state = STATE_UPPER`。
     - `97..122`（`a-z`）：输出 `code`，置 `state = STATE_LOWER`。
     - `contains_int(delimiters, code)`（`[45, 95]`）：若 `state != STATE_DELIM` 插入 `delimiter`（压缩连续分隔符），置 `state = STATE_DELIM`。
     - `else`：原样输出 `code`，**保持 `state` 不变**（状态跨数字、标点、汉字与代理对延续）。
   - `param_case` 传 `delimiters=[45, 95], delimiter=45`；`snake_case` 传 `delimiters=[45, 95], delimiter=95`。
4. **`camelize` / `hyphenate` 运行时别名与类型别名**（TS L60–88 vs `string.at:395-402` & `cosmokit-string-types.ts`）：
   - 运行时 `camelize` 直接转发 `camel_case`，`hyphenate` 直接转发 `param_case`。
   - 编译期 `Letter` 与递归模板字面量类型 `camelize<S>` / `hyphenate<S>` 由 `cosmokit-string-types.ts` 在 `tsc --strict` 下独立核验，已按设计 §4 记入 `string.toml` `[gaps]`。
5. **`formatProperty`**（TS L91–94 vs `string.at:9-54, 177-231, 404-456`）：
   - 非字符串分支：`PROP_NUM` 输出 `"[" + int_to_text(n) + "]"`，`PROP_SYM` 按 `has_desc` 输出 `"[Symbol(" + str_val + ")]"` 或 `"[Symbol()]"`。
   - 字符串分支：`is_js_ident` 精确对应 `/^[a-z_$][\w$]*$/i` 返回 `"." + key`；其余经 `json_quote_utf16` 按 UTF-16 转义（`"`、`\`、`\b\f\n\r\t`、`< 32` 转 `\uXXXX`、合法代理对合为 UTF-8 标量、孤立代理转 `\uXXXX`）返回 `"[" + ... + "]"`。
6. **`trimSlash` / `sanitize`**（TS L97–105 vs `string.at:459-482`）：
   - `trim_slash` 检查末尾 UTF-16 码元是否为 `47`（`'/'`），若是则仅裁去最后 1 个码元；`sanitize` 若空串或首码元非 `47` 则前置 `"/"`，随后调用 `trim_slash`。

### 4.3 `auto-lang` 修复 `2a98ed8b7a` 与生成 Rust 代码（`generated.rs`）审计

检查 `auto-lang` 提交 `2a98ed8b7a221db67d92f51661f2e078f83837af` 及 `--keep-rc` 保留目录中的 `generated.rs`（共 4704 行，检查后已清理）：

- **100% A2R 产出**：`compare-receipt.json` 中 `proof.engine = "a2r"`、`a2r_dispatches = 1`、`legacy_dispatches = 0`；`generated.rs` 中 `extern "C"` 计数为 **0**，无任何 stub。
- **修复落点实化**：
  - `fn_p3_appm6_string_trim_slash`（`generated.rs:4458-4493`）：未裁剪尾斜杠时直接返回借用形参 `l0_source: &'a str`，经 `a2x_str_to_owned(l0_source)` 正确提升为 `A2xStr` 并释放 `l1_units`。
  - `fn_p3_appm6_string_sanitize`（`generated.rs:4496-4516`）：`let mut l2_prefixed: A2xStr = a2x_str_to_owned(l0_source)` 在 `l0_source` 多次读取场景下不重复包装 `copy_for_live_source`，分支拼接后统一交 `fn_p3_appm6_string_trim_slash(l2_prefixed.as_str())` 并安全释放。
  - `fn_p3_appm15_string_consumer_resolve_logger_name`（`generated.rs:4519-4531`）：`explicit_name` / `config_name` 两个借用 `Str` 形参直接返回路径均生成 `a2x_str_to_owned`，默认分支真实调用 `fn_p3_appm6_string_hyphenate(l4_fiber_name)`。

---

## 5. 独立 OS 临时目录边缘探针（T-05 必验）

在工作树外隔离 OS 临时目录（`dsh006-rev-probe-*`，`TemporaryDirectory` 退出即自动清理）直接从 `9c2670d3` 检出 `vendor/cosmokit/src/string.ts`（用 `node --experimental-transform-types` 与 `tsc --strict` 执行），同时复制 `string.at` 与 `misc.at` 用 `auto.exe` + `rustc` 编译原生探针：

1. **状态跨数字与标点延续（`paramCase` / `snakeCase` / `camelCase`）**：
   - 输入 `["foo123Bar", "AB12Cd", "A1_B2c", "XML2HTTPServer", "x--1y"]`
   - TS 与 Auto 双端一致输出（`PROBE_MATCH=True`）：
     - `paramCase`：`["foo123-bar", "ab12-cd", "a1-b2c", "xml2http-server", "x-1y"]`
     - `snakeCase`：`["foo123_bar", "ab12_cd", "a1_b2c", "xml2http_server", "x_1y"]`
     - `camelCase`：`["foo123Bar", "AB12Cd", "A1_B2c", "XML2HTTPServer", "x--1y"]`
2. **非 BMP UTF-16 输入（`capitalize` / `uncapitalize` / `paramCase` / `camelCase` / `formatProperty`）**：
   - 输入 `["\u{10400}B", "\u{10428}b", "a😀B", "foo\u{1F600}bar"]`
   - TS 与 Auto 双端一致输出：
     - `capitalize`：`["𐐀B", "𐐨b", "A😀B", "Foo😀bar"]`（码元序列 `[[55297,56320,66],[55297,56360,98],[65,55357,56832,66],[70,111,111,55357,56832,98,97,114]]`）
     - `uncapitalize`：`["𐐀B", "𐐨b", "a😀B", "foo😀bar"]`（码元序列 `[[55297,56320,66],[55297,56360,98],[97,55357,56832,66],[102,111,111,55357,56832,98,97,114]]`）
     - `paramCase`：`["𐐀b", "𐐨b", "a😀-b", "foo😀bar"]`（验证高位/低位代理对前后不误切且保持 `DELIM`/`LOWER` 状态）
     - `camelCase`：`["𐐀B", "𐐨b", "a😀B", "foo😀bar"]`
     - `formatProperty`：`["[\"𐐀B\"]", "[\"𐐨b\"]", "[\"a😀B\"]", "[\"foo😀bar\"]"]`
3. **`tsc --strict` 类型级 `camelize<S>` / `hyphenate<S>` 与运行时别名分歧**：
   - `Equal<camelize<'x_y'>, 'x_y'>`、`Equal<hyphenate<'AB'>, '-a-b'>`、`Equal<camelize<'a-b_c'>, 'aB_c'>`、`Equal<hyphenate<'A_B'>, '-a_-b'>` 及对应 `@ts-expect-error` 断言在 `tsc --strict` 下返回 `0`（`TSC_OK=0`）；
   - 将 `camelize<'x_y'> === 'xY'`、`hyphenate<'AB'> === 'ab'` 作为裸类型断言时，`tsc --strict` 按预期报错拒绝（`TSC_BAD=2`）；
   - 同输入下 TS 与 Auto 运行时均输出 `camelize("x_y") = "xY"`、`hyphenate("AB") = "ab"`。

---

## 6. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 文档前置引用 | `docs/designs/014-native-harness.md:41` 已包含链接 `[交付报告](../reports/006-dsh-cosmokit-string.md)`，该报告按流程在 T-06 创建，当前工作树中尚未生成 | T-06 合入阶段按该路径生成 `docs/reports/006-dsh-cosmokit-string.md`，并同步更新 `docs/roadmaps/native-harness.md` 的 PLAN-006 状态列 |

---

## 7. 交接建议

PLAN-006 在 committed baseline `bffd98051df9277a36087aa84873cac81ce78626` 上通过全部 T-05 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-06（合入阶段）**：核实 `wt-guard.ps1`、rebase 到最新 `main`、快进合回、在主检出落地复验、生成 `docs/reports/006-dsh-cosmokit-string.md`、更新计划与路线状态并归档至 `docs/plans/archived/006-dsh-cosmokit-string.md` 后清理 worktree。
