# PLAN-209 独立复审报告 · `@deepseek-ai/dsh-api-job-controller`（**整包闭合 8/8**）

- **最终裁决**：`VERDICT: PASS`（Round 2）
- **阻塞项**：`0`
- **非阻塞项**：`4`（Round 1 为 `6`；其中 NB1 经源码核实为 `i32` 误报，NB2 已修复，NB5 已补齐关键断言与 2 项变异）
- **复审对象**：
  - Round 1（`VERDICT: FAIL`，`2` 阻塞 / `6` 非阻塞）：`plan-209-dev @ 8ee070cae2825901d14ae4da0d2958edb74fae4c`
  - Round 2（`VERDICT: PASS`，`0` 阻塞 / `4` 非阻塞）：`plan-209-dev @ 77bfeab4f0f5f86fc2652443ff08158e17786205`（`git diff 8ee070c..77bfeab`）
- **复审代理**：`360b3dcc-ac77-42be-ac9c-8018210c23cc`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## Round 1 → 修复 → Round 2 核验结论

- **阻塞项 #1 已解决（`packages/api/job-controller/src/index.at:100-110` `ji_method_entry`）**：原实现写入 `{ export, name, mode? }`，缺少 `method` 与 `invocation`。`77bfeab` 改为冻结 marker `{ method: name, mode? (非空时), invocation: Object.freeze({ kind: "direct" }) }`，与上游 `mark()`（`packages/typert/protocol/src/index.ts:449-456`）及仓内 `packages/interaction/commands/src/index.at:1193-1202` 一致。已由 `case_1` `remoteMethods` 断言与 `index_wrong_remote_method_key` 变异护卫。
- **阻塞项 #2 已解决（`packages/api/job-controller/src/index.at:191-243` 原型链）**：原实现以裸对象 `JsVal.of_object()` 和原始 `register_js_function` 构造 `JobController`，导致 `instanceof TypertRemoteService` 与 `instanceof Service` 为 `false`。`77bfeab` 改为 `JsVal.of_object_with_proto(ji_gp(typert_remote_service_ctor(), "prototype"))` 与 `Service.define_subclass("JobController", typert_remote_service_ctor(), ...)` 并挂载 `prototype`/`constructor` 描述符。已由 `case_1` `isTrs`/`isService` 断言与 `index_bare_proto_chain` 变异护卫。
- **NB1 核实撤销（`jo_is_valid_from` `TAG_INT` 上界）**：经核实 `vendor/cosmokit/src/misc.at:2302` 中 `JsVal.as_int()` 返回 `int`（`i32`），不可能容纳 `2**53`；`TAG_FLOAT` 分支已拒绝 `f > 9007199254740991.0`。`case_2` 新增 `from: 9007199254740992`（`unsafeFromMsg`）与 TS 逐字节一致。
- **NB2 已解决（`packages/api/job-controller/src/client/service.at:400-445` `pump_item`）**：同步帧处理（`rowsReplaced`、`accept`、`observeOpened`、`observeOutput`、`observeSettled`）已包入 `try/catch`，异常统一路由至 `pump_err` 执行状态清理与流释放。
- **NB5 强化探针与变异**：`case_1` 断言 `isTrs`/`isService`/`remoteMethods`；`case_2` 断言 `unsafeFromMsg`（`2**53`）；`case_3` 改为 `'a'.repeat(100) + '😀' + 'a'.repeat(131071)`（`next: 131173`，`drop_u16 = 101 > 64`），同时覆盖 `cm_drop_utf16_prefix_scalars` 分治二分分支与低代理边界；变异总数增至 `8/8`。
- **关键算法核验**：`cm_utf16_len` / `cm_drop_utf16_prefix_scalars` 数学与边界（`left_u == drop_u16`、`left_u == drop_u16 ± 1`）经复审确认无 `TextIndex` 越界、无 off-by-one、无拆分代理对。
- **验证回执（`77bfeab`）**：
  - `check-source 209`：`PASS plan=209 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=27`
  - `compare 209`：`PASS plan=209 vitest=54/54 auto_cases=4 traces=8 bin_sha256=1e0c36ce6af12997`
  - `tests.test_dsh_209_api_job_controller`：`Ran 4 tests in 1077.245s — OK`（8/8 变异全部被 `"TS vs Auto divergence"` 击杀）

## 残留非阻塞发现（4）

1. `observe.at:413-420` 与 `client/model.at:57-76`（`cm_to_str`）：非字符串/非整数/非 Error 回退为 `js_json_stringify`，对 `NaN`/`Infinity` 与普通对象不同于 JS `String(x)`。
2. `observe.at:159,279` 与 `client/model.at:264-267`：线协议数值读取（`last.at`、`next_cur`、`j_total`、`from`、`earliest`）仅处理 `TAG_INT`，未处理安全整数范围 `TAG_FLOAT`。
3. 探针覆盖补充空间（上游 54/54 Vitest 已全绿）：`case_2` 空 chunk `lossy: true` 与 `it.return()` 清理；`case_3` `freshPastHead` / `from < earliest` / anchor 后 `observeFailed`；`case_4` 非空流帧（`stream_ended`、`pump_item`、`pump_err`、重连续读、活跃 `effect_dispose`、`release_after_dispose`）；`wake.at` 自定义 timer 钩子取消路径。
4. `upstream/maps/packages/api/job-controller/src/*.toml`：8 份映射均指向主测试文件 `rows.host.spec.ts`，而非各模块独立 spec。
