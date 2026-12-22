# PLAN-086 独立复审报告：`@deepseek-ai/dsh-output-retention`

- 审查轮次：R1
- 结论：**`VERDICT: PASS`**
- `blocking_findings`: `0`
- `non_blocking_findings`: `3`
- 审查对象：`plan-086-dev` @ `9fc2eda8fd69613b8ed1000d5186982af954d3d3`（基线 `main` @ `7037758d0051e17a523e4721313d124607e8add9`）
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 审查代理：`self`（只读独立审查，会话 `9d32cc44-7266-485a-9fc8-52bcd787f157`）

## 1. 纯 Auto 与工程卫生（PASS）

- `git diff --name-only main...9fc2eda`：严格 10 个 `PLAN-086` 文件。
- 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `__pycache__`、全部 10 文件 LF-only（`crlf=0`）、`wt-guard.ps1` 输出 `clean`。
- 跨包 `use` 仅经 `<pkg>.index.*` barrel；`JsCallable`（`RecCb`）严格 2 字段；`TAG_*` 常量与 `vendor/cosmokit/src/misc.at:5-20` 完全一致。
- `pac.at` 仅声明 `cosmokit`、`schemastery`、`cordis`（上游零运行时依赖）。

## 2. 上游语义对齐（PASS）

- `upstream/dsh.lock` 全部 3 个 blob 哈希与上游 `9c2670d3bce5275e0d1610272958121af87787bb` 完全一致。
- `ItemRetainer`、`TextRetainer`（`head`/`tail`/`headTail`、无截断相邻切片保码点、UTF-8 前尾残缺序列修剪、游离续字节/非法前导字节保留、精确省略字节计数）、`or_encode_utf8`/`or_decode_utf8`（WHATWG `U+FFFD` 替换行为）、`describe_omitted`（防虚假精度）、`format_retention_notice` 与 `truncate_without_splitting_surrogate_pair` 全部逐项对齐上游。

## 3. 非阻塞发现（3 项）

1. `packages/util/output-retention/src/index.at:40`：`or_is_non_neg_int` 对 `TAG_FLOAT` 上限为 `9007199254740991.0`（`Number.MAX_SAFE_INTEGER`），对 `i64` 转换安全。
2. `packages/util/output-retention/src/index.at:535-537`：`truncate_without_splitting_surrogate_pair` 将负 `max_chars` 钳制为 `0`，优于契约外负索引切片。
3. `packages/util/output-retention/src/index.at:391-392`：`TextRetainer.push` 以 `.total = .total` 触发 A2R `&mut self` 推断以覆盖经 `push_bytes()` 的传递修改。

## 4. 独立复验回执

- `check-source 086`：`PASS`（`manifests=397, vendor=9, symbols=5, scc_deferred_sources=[]`）
- `compare 086`：`PASS`（`vitest=40/40, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0, binary_sha256=0afe8b01bd7e3f17e82667794d5fd92ff2cdd14f8610ada1e82dadfb297f2dfd`）
- `ts-resolved-imports.json`：含 `packages/util/output-retention/src/index.ts`。
