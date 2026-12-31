# PLAN-195 — `@deepseek-ai/dsh-tool-bash`（3/3 完整包闭合）

## 元信息
- **状态**: 已完成（`VERDICT: PASS`，已归档）
- **实现提交**: `b8e136f`（`plan-195-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **目标包**: `@deepseek-ai/dsh-tool-bash` (`packages/shell/tool-bash`, 3/3 源码文件完整闭合，`packages/shell/*` 100%)
- **前置**: `022`, `027`, `046`, `048`, `049`, `055`, `056`, `057`, `058`, `065`, `067`, `069`, `072`, `082`, `083`, `089`, `128`
- **工作树**: `D:/autostack/.wt/musk-195/auto-musk`（分支 `plan-195-dev`）

## 移植范围
1. `packages/shell/tool-bash/src/render.ts` (`2e78b6201fb61dcd140d3e1239e84d0ab00ed37a`) → `src/render.at`（含 `parse_exit_status` 重导出）
2. `packages/shell/tool-bash/src/background.ts` (`8835c6603c3295593bd2f81b369d07b4a9fa2dd2`) → `src/background.at`
3. `packages/shell/tool-bash/src/index.ts` (`f3e8b14eb2eec8c2877f355090b7b6f8e3306c1e`) → `src/index.at`

## 与 `dsh-tool-pwsh` 的关键差异
- `render.ts` 直接重导出 `parseExitStatus`（`pub use dsh_shell.index.parse_exit_status`）。
- `validateBashArgs(args, effectiveMode)` 在解析 `standingPolicy` 之后执行，支持 `sandbox_permissions === effectiveMode` 跳过提权校验，以及省略 `sandbox_permissions` 时将空白 `justification` 归并为 `undefined`。
- `bashDescription()` 内嵌 `DSH_ENV_PREFIX` 与 `${VAR:?}` 说明。
- `resolveWorkdir` 遵循上游 `${sessionCwd}${sep}${modelWorkdir}` 语义，不做 `..` 规范化。
- `tool:bash` 提示文本、`kind: 'bash'`、`toolName: 'bash'`、`launchFailure(err, 'bash')`。
- 上游 `vitest.config.ts` 将 `packages/shell/tool-bash` 列入 `windowsUnsupportedPackages`，Windows 下 `verify.py` 跳过 Vitest，由 Auto/TS 双端探针与 5 项变异测试验证。

## 验证清单
- [x] `check-source 195` 通过（`manifests=397 vendor=9 symbols=14`）
- [x] `compare 195` 通过（`vitest=skip(probe) auto_cases=3 traces=6 bin_sha256=5b71d55be93ec0fe`）
- [x] `tests/test_dsh_195_tool_bash.py` 4/4（含 5/5 变异击杀，`1435.154s`）通过
- [x] 独立只读复审通过（`VERDICT: PASS`，0 阻塞项）
