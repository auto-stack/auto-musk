# PLAN-196 — `@deepseek-ai/dsh-sandbox-windows-acl`（第 1/2 片，6/11 文件）

## 元信息
- **状态**: 进行中（待验证与独立复审）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **目标包**: `@deepseek-ai/dsh-sandbox-windows-acl` (`packages/sandbox/sandbox-windows-acl`, 第 1/2 片：6/11 文件；其余 5 文件交接 `PLAN-197`)
- **前置**: `104`, `111`, `112`（`dsh-lazy-require`, `dsh-win32-process`）；纯 Auto SHA-256 复用 `dsh-attachment-local`
- **工作树**: `D:/autostack/.wt/musk-196/auto-musk`（分支 `plan-196-dev`）

## 移植范围（6/11）
1. `src/win32-abi.ts` (`2968ff5b1b09c074e407918ce42adb8ec79c5fb9`) → `src/win32_abi.at`
2. `src/workspace-sid.ts` (`db313ce09232b7e68287694d962282dff14cc6d6`) → `src/workspace_sid.at`
3. `src/path-boundary.ts` (`c801bbb99500fc3e4e6d86c75a479234539ca873`) → `src/path_boundary.at`
4. `src/ffi.ts` (`5ef39a4530d51bf997df733e483aecd7604879e2`) → `src/ffi.at`
5. `src/token.ts` (`25e06ae3f4f586c825b34a54ff382b5fdce3685e`) → `src/token.at`
6. `src/acl.ts` (`82f7030b6779df4c5d20f921df510def3e5f1f46`) → `src/acl.at`

## 延迟文件（`PLAN-197`）
`grant.ts`, `spawn.ts`, `runner.ts`, `acl-skill.ts`, `index.ts`

## Host Seam 说明
- 复用 `dsh-win32-process` 共享的纯 Auto Koffi host seam 与 `dsh-lazy-require`，零原生绑定、零 `.rs` 文件。
- `realpathSync.native`（`path_boundary.at`）、`mkdirSync`（`acl.at`）、`process.pid`（`token.at`）通过可注入纯 Auto host seam 抽象，并在对应 symbol map `[gaps]` 中记录。

## 验证清单
- [ ] `check-source 196` 通过
- [ ] `compare 196`（Windows Vitest + TS/Auto 3 用例轨迹 + TS 类型探针）通过
- [ ] `tests/test_dsh_196_sandbox_windows_acl_core.py` 4/4（含 5/5 变异击杀）通过
- [ ] 独立只读复审通过
