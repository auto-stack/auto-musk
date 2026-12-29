# PLAN-207 交付报告 · `@deepseek-ai/dsh-credentials-local`（**整包闭合 1/1，闭合 `packages/credentials/` 4/4**）

- **状态**：已完成并归档（2026-12-29）
- **实现与修复提交**：`7188f4d`（初始移植）+ `0885473`（Round 1 复审修复，`plan-207-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/credentials/credentials-local/src/index.at`（`scc_deferred_sources = []`，**整包闭合 `@deepseek-ai/dsh-credentials-local` 1/1，闭合 `packages/credentials/` 4/4**）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/credentials/credentials-local/src/index.at` | `packages/credentials/credentials-local/src/index.ts` | `c767adea73ca15db08b6e57d6bf0d673d2e86f57` |

- `package.json` blob：`9cbc50a76713e3f2994e02083ae2efd1a573b55e`
- `tests/local.spec.ts` blob：`36b2789528df13e55d1709484c69bb6b26d7d76e`
- `tests/records.spec.ts` blob：`08aec98ad67d4cd9856cbebc2ce573dee266c9a1`
- `tests/migration.spec.ts` blob：`85babed89eaa96159cbece6abb51152718bdd35b`
- `tests/review-fixes.spec.ts` blob：`835b9ee747ad9e99f1c563c975ede6fa00ee9ad8`
- `tests/drain.spec.ts` blob：`2a4a6ca36f3919bed4ee706e754e0a65a952c586`
- `tests/watcher.spec.ts` blob：`273debf7bd9947fe8650d2166475d5084e22a9c2`

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 207` | `PASS plan=207 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9` |
| `compare 207` | `PASS plan=207 vitest=118/118 auto_cases=4 traces=8 bin_sha256=540a19eba0064c3c`（`1` 项 win32 `skipIf`，总计 `119`；严格 TS 类型探针 `ts_typeprobe_relaxed_any=False` PASS） |
| `tests.test_dsh_207_credentials_local` | 4/4 通过（`test_01`/`test_02`/`test_04` OK；`test_03_mutations_killed` 8/8 变异全部被 `"TS vs Auto divergence"` 击杀，`857.177s`） |
| 差异与纯净度 | 10 个 PLAN-207 改动/新增文件（零改动 `PLAN-163~199`）；`packages/credentials/credentials-local/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` |
| 独立复审 | Round 1 `FAIL`（`7188f4d`，5 阻塞 / 4 非阻塞）→ 修复 `0885473` → Round 2 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/207-dsh-credentials-local.md)） |

## 关键实现与闭环

1. **纯 Auto YAML 解析与注释保留补丁**：实现作用域完备的 YAML 解析器（引号转义含 `\uXXXX` 代理对、块标量 `|`/`>` 与 chomping、flow 容器、重复键拒绝、`%` 指令与 `---`/`...` 文档标记、非 BMP emoji 码点安全处理）及保留注释与空行的行级补丁器（支持空/非空行内 flow map `refs: { ... }` 转写、多行条目删除边界安全检查）。
2. **文档解析与旧版扁平布局迁移**：对齐 `resolve_spec`（`CREDENTIALS_FILENAME = ".credentials.yaml"`、默认 `watch: true`、`debounceMs: 100`）、`parse_credentials_document`（`DOCUMENT_VERSION = 1`、单/复数 `entry`/`entries` 扁平布局错误提示、`ignoredKeys` 警告不泄露密钥值、`assertJsonValue` 循环/非有限数/非普通对象校验、`assertStorableApiKey`）、`render_flat_layout_migration`（原文拒绝指令/`---`/`...`）。
3. **`LocalCredentialProvider` 四层优先级与全路径安全**：对齐 `file` > `process` (`env`) > `project-env` > `user-env` 优先级、`cl_mask_credential` 码点脱敏、串行 `_ops` 写队列与 `DOCUMENT_LOCK_WAIT_MS = 30000`、`0o700`/`0o600` 写入、owner-only 权限检查（win32 钩子可切）、可注入 watcher 工厂与销毁排空、`cl_has_own` 原型键冲突防护。
4. **文档化缺口（`[gaps]`）**：`host_fs_and_chokidar`（虚拟 FS 接缝 + `set_credentials_local_watcher_factory`）与 `yaml_library`（纯 Auto YAML 实现），均已登记于 `upstream/maps/packages/credentials/credentials-local/src/index.toml`。
5. **后续推进**：`packages/credentials/` **4/4 已全部闭合**，Desktop 直连关键路径可继续推进下一包（如 `api/*-controller` 或 `llm/llm-pi-ai` / `util/time`）。
