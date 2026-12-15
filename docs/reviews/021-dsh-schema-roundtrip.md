---
plan: PLAN-021
plan_id: PLAN-021
plan_revision: 1
stage: review
task_id: T-06
commit: 02acdab18ad2742ff8fdd91e13d40e6598763fe6
reviewed_commit: 02acdab18ad2742ff8fdd91e13d40e6598763fe6
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-15
---

# PLAN-021 独立复审报告 · 元数据、引用图重建与延迟解析

> **复审结论**：**`outcome: pass`**（`commit: 02acdab18ad2742ff8fdd91e13d40e6598763fe6`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 3 项非阻塞提示）。

- **Plan**：[021-dsh-schema-roundtrip.md](../plans/021-dsh-schema-roundtrip.md)（`plan_id: PLAN-021`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05 独立重放、纯 Auto 零 FFI 与 `wt-guard` 卫生、`cosmokit.index.*` 桶导入边界、`index.toml`/`dsh.lock`/`verify.py` 核对、RC 源码逐分支审计、`$env:TEMP` 独立外部消费者包对端原始 JSON 双向实测）
- **Worktree**：`D:/autostack/.wt/musk-021/auto-musk`（分支 `plan-021-dev`）
- **待审提交**：`02acdab18ad2742ff8fdd91e13d40e6598763fe6`（`dsh(021): schemastery toJSON, two-pass refs, lazy, simplify & i18n/metadata`，10 files changed, +3087/-50）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/schemastery/src/index.ts` blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、计划或设计文件；未触碰主检出 `D:/autostack/auto-musk`；所有验证命令均在 `D:/autostack/.wt/musk-021/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 临时目录均已清理；唯一写入文件为本复审报告 `docs/reviews/021-dsh-schema-roundtrip.md`。

---

## 1. 提交卫生、纯 Auto 与映射核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git rev-parse HEAD`：`02acdab18ad2742ff8fdd91e13d40e6598763fe6`
   - `git status --short`：复审启动时工作区干净（无未跟踪或未提交改动）。
   - `git show --stat HEAD`：10 个文件变更（`docs/designs/014-native-harness.md`、`docs/plans/021-dsh-schema-roundtrip.md`、`tests/test_dsh_021_schema_roundtrip.py`、`tools/dsh/probes/schema-roundtrip-types.ts`、`tools/dsh/probes/schema-roundtrip.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/vendor/schemastery/src/index.toml`、`vendor/schemastery/src/index.at`、`vendor/schemastery/tests/schema-roundtrip.spec.at`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-021/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-021\auto-musk 下无任何 reparse point`（退出码 0，零 junction/symlink）。
   - `git ls-files "*use.rs*"`：返回空（退出码 0，零 `use.rs`）。
   - `git grep -n 'extern "C"' -- vendor/ tools/ tests/`：返回空（退出码 1，零 `extern "C"`，纯 Auto 实现、零 FFI）。
3. **桶导入与映射契约核对**：
   - [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at#L6-L23) 第 6–23 行共 18 条 `use`，全部来自 `cosmokit.index.*`（`Binary`、`Dict`、`JsKey`、`JsSymbol`、`JsVal`、`clone`、`deep_equal`、`deep_equal_loose`、`is_non_nullable`、`is_nullable`、`is_plain_object`、`js_builtin_ctor`、`js_get_prototype_of`、`js_instanceof`、`js_number_to_string`、`parse_iso_date`、`pick`、`str_to_utf16`），全文件无其他 `use` 语句或绕过桶导入。
   - [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml) 注册 `[plans."021"]`、16 项 `plan = "021"` `[[symbols]]`（`toJSON`->`Schema.to_json`、`refs`->`Schema.from_options`、`lazy`->`schema_lazy`、`simplify`->`Schema.simplify`、`i18n`->`Schema.i18n`、`deprecated`->`Schema.deprecated`、`experimental`->`Schema.experimental`、`description`->`Schema.description`、`comment`->`Schema.comment`、`link`->`Schema.link_url`、`disabled`->`Schema.disabled`、`collapse`->`Schema.collapse`、`hidden`->`Schema.hidden`、`mergeDesc`->`merge_desc`、`getInner`->`get_inner`、`extractKeys`->`extract_keys`）、4 项 `[[tests]]`，以及 `[gaps].dynamic_js_function_eval`（明确登记 AOT 原生二进制无 `new Function` JIT，保留回调文本并分类合法/非法函数串，无 `tf_cb` 调用时显式抛 `missing runtime handler`）。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock#L213-L227) 注册 `[leaves."021"]`（`schemastery-roundtrip`，`depends_on = ["010", "018", "019", "020"]`，`source_blob = "6edc132c49e2d0a2d845ddd00a8dae7d2d525380"`）。
   - [`tools/dsh/verify.py`](../../tools/dsh/verify.py#L494-L526) 注册 `PLAN_SPECS["021"]`（`ts_use_rc_loader=True`、`expected_auto_cases=4`、`expected_case_steps` 含 4 案共 9 步、`auto_pac_deps=(("cosmokit","vendor/cosmokit"),("schemastery","vendor/schemastery"))`、`forbidden_tokens=("use.rs", "extern \"C\"")`）。

---

## 2. 独立验证命令与实测输出（V-01～V-05）

### 2.1 `check-source` 与 `compare` 全量回归（`009`、`018`、`019`、`020`、`021`）

| 编号 | `check-source` 退出码与输出 | `compare` 退出码与回执摘要 |
|---|---|---|
| `009` | `0` · `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2` | `0` · `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=6 bin_sha256=4b3466837774a65e` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `018` | `0` · `check-source PASS plan=018 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=20` | `0` · `compare PASS plan=018 vitest=skip(probe) auto_cases=3 traces=13 bin_sha256=0c6de96ef7010629` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `019` | `0` · `check-source PASS plan=019 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` | `0` · `compare PASS plan=019 vitest=skip(probe) auto_cases=3 traces=11 bin_sha256=8f9e672db5d25c58` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `020` | `0` · `check-source PASS plan=020 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14` | `0` · `compare PASS plan=020 vitest=skip(probe) auto_cases=4 traces=14 bin_sha256=28705221970df758` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |
| `021` | `0` · `check-source PASS plan=021 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=16` | `0` · `compare PASS plan=021 vitest=skip(probe) auto_cases=4 traces=9 bin_sha256=1e62623a604d20c2` · `engine=a2r`, `legacy_dispatches=0`, `first_diff=None` |

`compare 021` 回执（`compare-receipt.json`）核对：
- `exits`：`pnpm_install=0`、`vitest=null`、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`9`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案）
- `binary_sha256`：`1e62623a604d20c2d49064f074657dd54d29043d4b447439ee79d7460cd8c1ce`
- `ts_resolved_imports`：`@deepseek-ai/schemastery` -> `vendor/schemastery/src/index.ts`，`@deepseek-ai/cosmokit` -> `vendor/cosmokit/src/index.ts`
- `auto_consumed_files`：独立加载 `cosmokit`（`vendor/cosmokit/pac.at` 及 7 个 `src/*.at`）、`schemastery`（`vendor/schemastery/pac.at` + `vendor/schemastery/src/index.at`）与 `app`（`vendor/schemastery/tests/schema-roundtrip.spec.at`）。

### 2.2 `unittest` 验收套件

执行命令：`python -B -m unittest -v tests/test_dsh_021_schema_roundtrip.py`
- **退出码**：`0`
- **结果**：`Ran 4 tests in 999.630s` — `OK`
  - `test_v01_check_source_positive_and_negative`：ok（`check-source` 正例 16 符号 + 错误 commit、重命名 `schema_lazy`、绕过桶导入 3 项负控）
  - `test_v01_to_v04_compare_parity_and_cross_endpoint_roundtrip`：ok（`compare 021` 9 步全同、`type_probe=0`、`engine=="a2r"`、`legacy_dispatches==0`、TS→Auto→TS 真实 JSON 往返身份与校验一致）
  - `test_v03_v04_compile_positive_and_negative_ts_and_gap`：ok（TS `tsc` 3 项负控 + Auto 跨包 1 正 3 负编译控 + `[gaps].dynamic_js_function_eval` 缺 handler 显式报错）
  - `test_v04_four_mandatory_mutation_negative_controls`：ok（4 项变异负控 `single-pass-ref-hydration`、`duplicate-shared-nodes`、`lazy-disable-cache`、`simplify-drop-dict-nulls` 均触发失败）

---

## 3. RC 源码逐分支审计结论

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb:vendor/schemastery/src/index.ts`（第 259–278、311–388、401–458、576–585、640–646、875–962 行）核查 [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at)：

1. **`toJSON` 与两遍 `refs` 还原（[`index.at`](../../vendor/schemastery/src/index.at#L2758-L2966) 与 [`index.at`](../../vendor/schemastery/src/index.at#L3347-L3492)）**：
   - `schema_to_json_core` 维护 BFS 队列并先插入 `refs[uid_str] = entry`，再递归/迭代遍历 `sKey`、`inner`、`list`、`dict` 转为引用 UID，避免循环图无限递归；过滤内部字段 `cb_kind`/`cb_name`/`cb_flag`/`builder_name`，将函数 `callback` / `constructor` 分别序列化为函数名字符串。
   - `hydrate_refs_graph` 严格分两遍：第一遍为每个 `refs` 键分配新 `Schema`（保留新自增非枚举 `uid`、初始化 `meta ||= {}`，并对字符串 `callback` 按 `is_plausible_js_fn_expr` 分类为 `TF_USER` 或 `TF_INVALID_STRING`）；第二遍经 `get_ref_node` 将 `sKey`/`inner`/`list`/`dict` 回连到同一实例，保持共享别名与自环/互环引用身份。
2. **`schema_lazy` 与 `FR_LAZY`（[`index.at`](../../vendor/schemastery/src/index.at#L3269-L3395) 与 [`index.at`](../../vendor/schemastery/src/index.at#L4115) / [`L4826-L4891`](../../vendor/schemastery/src/index.at#L4826-L4891)）**：
   - `schema_lazy` 构造带 `__lazy_sentinel` 与 `__lazy_owner_uid` 的延迟节点，首次解析前不调用 `builder` 且 `to_string` 回退为 `Schema<lazy>`（与 RC 未注册 `lazy` formatter 一致）。
   - `FR_RESOLVE` 第 4115 行保留 `is_nullable(cur_data) && s_type != "lazy"` 守卫，使 `nullable` 输入也触发首次构建。
   - 首次求值（`FR_LAZY`）或首次序列化（`schema_to_json_with_lazy`）调用 `lazy_cb(bname)`，通过 `merge_lazy_meta` 以 `{ ...outer.meta, ...inner.meta }` 合并并缓存 `owner.raw.inner`，后续调用与序列化复用缓存实例。
3. **`i18n`、`merge_desc`、`get_inner`、`extract_keys` 与元数据/徽章共享（[`index.at`](../../vendor/schemastery/src/index.at#L615-L668) 与 [`L2810-L3160`](../../vendor/schemastery/src/index.at#L2810-L3160)）**：
   - `deprecated`/`experimental` 与 `i18n` 调用 `Schema.from_options(orig.raw.share())`，就地共享 `meta`（及 `meta.badges` 数组），而 `description`/`comment`/`link_url`（映射关键字 `link`）/`disabled`/`collapse`/`hidden` 通过 `self.extra(...)` 对 `meta` 执行浅拷贝后再写字段，与 RC 第 355–413、470–478 行完全一致。
   - `merge_desc` 保持 `string -> { "": original }` 规范化及 `$description || $desc` 优先级；`get_inner` 取 `$value ?? $inner`；`extract_keys` 过滤 `$` 前缀键；`schema_i18n_impl` 分别处理 `dict`、`list`、`inner`、`sKey` 的容器重建与消息转发。
4. **`simplify` 全分支（[`index.at`](../../vendor/schemastery/src/index.at#L3162-L3267)）**：
   - 顶部与容器收尾均按 `is_dict = (st == "dict")` 传入 `deep_equal(..., is_dict)`：对 `dict` 严格比较且保留值为 `null` 的子项键（如 `{ k1: null, k2: "keep" }`），对 `object` 省略可空结果与未定义未知键并在全项简化后匹配 `default` 时返回 `null`。
   - `array`/`tuple` 通过 `arr_has_slot(ai)` 跳过稀疏空洞，仅对已定义下标分别按 `inner` 或 `list[ai]` 简化；`intersect` 按成员顺序展开合并；`union` 按顺序试探首个 `schema_resolve` 成功的分支并以其简化，全失败时原值透传。
   - `volatile` 解包按 `[deferred].plan_022` 延后至 `PLAN-022`。

---

## 4. `$env:TEMP` 独立外部消费者包对端原始 JSON 双向实测

在 `$env:TEMP` 下创建独立临时目录（`rev021-ext-*`，测试结束后由 `TemporaryDirectory` 自动删除），新建依赖工作树 `vendor/cosmokit` 与 `vendor/schemastery` 且仅通过 `schemastery.index.*` 导入的独立 Auto 包，通过 `AUTO_ACE_RUST=ace` 编译运行：

1. **TS RC `9c2670d3` 原始 `toJSON()` -> 独立 Auto 原生二进制解析与执行**：
   - TS RC 生成并输出 `aliasGraph`（共享叶子节点 `shared` 挂于 `dict.a`/`dict.b`/`d.inner`/`t.list[0]`，附 `deprecated().experimental()` 与 `comment`/`link`/`disabled`/`collapse(false)`/`hidden`）、`i18nGraph`（`en` locale 覆盖含 `a` 与 `d.$inner`）、递归 `lazy` `Tree`、`dictSim`/`objSim` 及 `transform`（`(v) => v + 5`）。
   - Auto 原生二进制编译产物（`PROOF_JSON={"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`）成功解析运行：
     - `same_ref` 确认 `a === b === d.inner === t.list[0]` 且 `a.meta.badges === b.meta.badges`（长度 2），输出 `{"a":"hi","b":"hi","d":{"ok":"hi"},"t":["hi",9]}`。
     - `i18nGraph` 的 `a.meta.description` 返回 `{"":"SharedLeaf","en":"Dict Inner EN"}`，实证 Auto 与 TS RC 在多处引用同一 `shared` 时均就地共享 `meta` 对象。
     - 递归 `Tree` 输出 `{"name":"root","children":[{"name":"child1","children":[]}]}`。
     - `simplify` 区分 `dict`（`{"k1":null,"k2":"keep"}`）与 `object`（`{"b":7}`）。
     - 无 `tf_cb` 直接调用 TS 序列化 `transform` 时明确抛出 `[gaps].dynamic_js_function_eval` 错误：`missing runtime handler for transform callback "(v) => v + 5"`；传入 `schema_call_with_transform` 时正确返回 `15`。
2. **独立 Auto `schema_to_json_str_with_lazy` -> TS RC `new Schema(JSON.parse(...))` 消费验证**：
   - Auto 端构造共享叶子、`badges`、`comment`/`link_url`/`disabled_default`/`hidden_default` 与递归 `schema_lazy("AutoTree")`，经 `schema_to_json_str_with_lazy` 序列化后喂回隔离 TS RC `9c2670d3`。
   - TS RC 断言通过（输出 `EXT_PROBE_TS_ROUNDTRIP_PASS`）：引用身份 `===`、`meta` 与 `badges` 字段、递归 `Tree` 解析及 `root.simplify(...)` 结果全部一致。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`clone_json_value` 的 16 层深度上界**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at#L3282-L3283) 在 `toJSON` 复制单节点标量/元数据值（如深层嵌套的 `meta` / `const` 对象）时设 `depth >= 16` 回落 `null`；节点拓扑本身通过 BFS `refs` 扁平化不受此限制，但若后续出现 >16 层纯 JSON `meta`/`default` 数据需留意放宽深度上限或改为显式迭代栈。
2. **`to_json` 匿名函数 `callback` 与未知/空构造器名**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at#L3447-L3465) 中 `v.func_name() == ""` 时省略 `callback` 字段（对应 TS RC 回调对象默认调用 `callback.toString()`），且当前表列出的运行时缺口仅针对静态 AOT 无法 `eval` JS 文本源码（已于 `index.toml` `[gaps].dynamic_js_function_eval` 登记并经负控实测）。
3. **测试工具中 `verify.py` 用法形式**：[`tools/dsh/verify.py`](../../tools/dsh/verify.py) 的 `plan` 参数为位置参数（`python -B tools/dsh/verify.py check-source 021 --repo ...` / `compare 021 --repo ...`），本复审报告已按实际可执行位置参数形式重放并记录全部实测结果。
