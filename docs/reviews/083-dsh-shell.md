# PLAN-083 独立复审报告：`@deepseek-ai/dsh-shell`

- 审查轮次：R1
- 结论：**`VERDICT: PASS`**
- `blocking_findings`: `0`
- `non_blocking_findings`: `3`
- 审查对象：`plan-083-dev` @ `089f6bac9bdc1ca378978185afb7b01738073e0d`（基线 `main` @ `8765674`）
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 审查代理：`self`（只读独立审查，会话 `39defcbe-4340-447b-ab70-33943904fdda`）

## 1. 纯 Auto 与工程卫生（PASS）

- `git diff main...089f6ba --name-only`：严格 14 个 `PLAN-083` 文件。
- 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `__pycache__`、全部 14 文件 LF-only（`crlf=0`）、`wt-guard.ps1` 输出 `clean`。
- 跨包 `use` 仅经 `<pkg>.index.*` barrel；`JsCallable`（`ShCb`, `ShStubCb`）均严格 2 字段；`TAG_*` 常量与 `vendor/cosmokit/src/misc.at:5-20` 一致。
- `dsh-sandbox` 为上游纯类型引用，正确从 `pac.at` / `auto_pac_deps` 省略，保留于 `pnpm_filters` 与 `dsh.lock` `depends_on`。

## 2. 上游语义对齐（PASS）

- `DSH_ENV_PREFIX` 自 `dsh_subprocess.index` 透传再导出（`"DSH_"`）。
- `parse_exit_status`：严格匹配 `/\n\[killed by signal: ([^\]\n]+)\]$/` 优先于 `/\n\[exit code: (\d+)\]$/`，无匹配回退 `{ body: text, exitCode: 0 }`；超时标记、缺少前置换行、空信号、含 `]` 信号、非数字退出码与尾部杂文本均保留在 `body`。
- `ShellExecutor`：Cordis `Service('shell')` 抽象基类，`sandboxMode` 访问器通过 `cosmokit.index.register_getter_const(JsVal.of_undefined())` + `define_accessor(..., -1, false, true)` 返回 `undefined`。

## 3. 非阻塞发现（3 项）

1. `packages/shell/shell/src/render.at:7-13`：`sh_starts_with_at` 为未使用辅助函数。
2. `packages/shell/shell/src/render.at:47-57`：`sh_parse_digits` 累加未加溢出保护。
3. `upstream/maps/packages/shell/shell/src/index.toml:29-36`：`case_1` / `case_2` 的 `[[tests]]` 上游标签挂载在 `service.spec.ts` 下（实际对应 `render.spec.ts`，符合 `PLAN-082` 约定）。

## 4. 独立复验回执

- `check-source 083`：`PASS`（`manifests=397, vendor=9, symbols=3, scc_deferred_sources=[]`）
- `compare 083`：`PASS`（`vitest=7/7, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0, binary_sha256=9f493fa86c2136a41204b4d9e2d8d9cefdee4199ba20e230a90095d204e166e4`）
- `ts-resolved-imports.json`：含全部 3 份运行时 `.ts`（`index.ts`, `types.ts`, `render.ts`）。
