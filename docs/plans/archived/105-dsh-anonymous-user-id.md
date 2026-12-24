# PLAN-105: `@deepseek-ai/dsh-anonymous-user-id` 匿名用户 ID 持久化与记忆化（整包闭合 1/1）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-anonymous-user-id` (`packages/identity/anonymous-user-id`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts`（1/1 闭合，`scc_deferred_sources = []`）
- 测试文件: `tests/anonymous-user-id.spec.ts`
- 目标包: `packages/identity/anonymous-user-id` (`dsh_anonymous_user_id`)
- 运行时依赖: `cosmokit`, `cordis`, `brand`, `home_paths`, `util_crypto`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`node:fs`/`process.env` 经纯 Auto VFS/env 接缝抽象并记录于 `index.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 `ANONYMOUS_USER_ID_FILE_NAME`、`AnonymousUserId`、`AnonymousUserIdOptions`、`getOrCreateAnonymousUserId`（UUID 校验与 JS 空白裁剪、`wx` 排他创建并发胜者采纳、损坏文件覆写、不可写/阻塞主目录 best-effort 回退、防删除按路径记忆化、默认 `env` 回退）。
2. `check-source 105` 与 `compare 105` 全绿（Vitest `9/9`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_105_anonymous_user_id.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
