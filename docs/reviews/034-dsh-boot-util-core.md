---
plan: PLAN-034
plan_id: PLAN-034
plan_revision: 1
stage: review
task_id: T-06
commit: 43b74b4776ee39705da393701fc939537285817c
reviewed_commit: 43b74b4776ee39705da393701fc939537285817c
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 5
reviewer: Independent Reviewer
reviewed_at: 2026-12-18
---

# PLAN-034 独立复审报告 · 启动前置纯逻辑工具包（Package-Manifest / Official-Bundles / Brand / Launch-Environment）

> **复审结论**：**`outcome: pass`**（首轮即通过于提交 `43b74b4776ee39705da393701fc939537285817c`，`blocking_findings: 0`，`non_blocking_findings: 5`）。

- **Plan**：[034-dsh-boot-util-core.md](../plans/archived/034-dsh-boot-util-core.md)
- **Worktree**：`D:/autostack/.wt/musk-034/auto-musk`（分支 `plan-034-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `packages/util/package-manifest/src/{types,index}.ts`
  - `packages/util/official-bundles/src/{bundles,plugin-manager,catalog.generated,index}.ts`（原测 `official-bundles.spec.ts` 2 项）
  - `packages/util/brand/src/index.ts`（原测 `brand.spec.ts` 1 项）
  - `packages/util/launch-environment/src/index.ts`（原测 `launch-environment.spec.ts` 15 项）

---

## 1. 审核要点与上游逐行核对

1. **`packages/util/package-manifest`（`pac.at`、`src/types.at`、`src/index.at`）**：
   - 依赖仅含 `cosmokit`；`types.at` 完整实现全部 8 项结构类型封装（`DshEnginesManifest`、`DshBundleManifest`、`DshProfileManifest`、`DshClientManifest`、`LocalizedText`、`PluginLocalizedMeta`、`DshManifest`、`DshPackageManifest`）；`index.at` 以 `pub use` 桶导出全部 8 项。
2. **`packages/util/official-bundles`（`pac.at`、`src/{bundles,plugin_manager,catalog_generated,index}.at`）**：
   - 依赖经 `cosmokit.index.*` 与 `package_manifest.index.*`；`bundles.at` 中全部 33 处 `@deepseek-ai/*` 引用顺序逐字一致（5 项 `PROFILE_TEMPLATES`、`INSTALLATION_OWNED_PROFILE_TUPLES`、`RETIRED_BUNDLES`、`DEFAULT_PROFILE_BUNDLES`、16 项 `OPTIONAL_BUNDLES`、2 项 `ON_DEMAND_BUNDLES`）；`plugin_manager.at` 中全部 54 处引用逐字一致（`PROTECTED_PLUGINS` 17、`HIDDEN_BUNDLES` 8、`EXTENSION_BUNDLES` 3、`MORE_BUNDLES` 11、`EXPERIMENTAL_BUNDLES` 15）；`catalog_generated.at` 完整保留 2 项扩展目录 × 8 语种（`de`/`en`/`es`/`fr`/`ja`/`pt`/`ru`/`zh`）的 `title`/`description` 与 1102 字符 `data:image/svg+xml;base64,...` SVG 图标；`index.at` 汇总桶导出全部符号与 `OfficialBundleCatalogEntry`。
3. **`packages/util/brand`（`pac.at`、`src/index.at`）**：
   - 实现 `Branded`、`BrandedNumber`、`brand_string`、`brand_number`、`brand_int`、`brand_js`（零运行时包装开销、名义身份保持）。
4. **`packages/util/launch-environment`（`pac.at`、`src/index.at`）**：
   - 实现 `dsh_launch_environment_key`、`source_order`、`lookup_key`、`LaunchEnvironmentSource`、`LaunchEnvironmentEntry`、`LaunchEnvironmentLayerInput`、`LaunchEnvironmentSnapshot`、`create_launch_environment_snapshot`（规范层序 `process > project-env > user-env`、深度复制隔离、可选 `path`、空串保留、Win32 ASCII 大小写折叠 vs POSIX 精确匹配）、`launch_environment_of`、`launched_through_ssh` 与在 `[gaps]` 诚实登记的测试钩子（`set_launch_env_win32`/`set_process_env_fallback`/`reset_launch_env_test_hooks`）。
5. **验证底座、锁文件与映射**：
   - `tools/dsh/verify.py` 扩展 `PlanSpec.extra_upstream_specs` 并注册 `PLAN_SPECS["034"]`；`upstream/dsh.lock`（`[leaves."034"]` + 7 条 `scc_peer_sources`）、8 份 TOML 映射、`tools/dsh/probes/boot-util-core{,-types}.ts`、`packages/util/official-bundles/tests/boot_util_core.spec.at` 与 `tests/test_dsh_034_boot_util_core.py` 齐全、无桩代码或硬编码输出。

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`packages/util/**/*.at`（共 18 个 `.at` 文件）中 `use.rs` / `extern "C"` 为 **0 匹配**（`PURITY_FILES=18 PURITY_MATCHES=0`）。
2. **跨包桶边界**：4 个包及测试全部经 `cosmokit.index.*`、`cordis.index.*`、`schemastery.index.*`、`package_manifest.index.*`、`official_bundles.index.*`、`brand.index.*`、`launch_environment.index.*` 导入，无任何子模块绕过。
3. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-034/auto-musk` 输出 `clean`。
4. **独立复审机在 `43b74b47` 实测**：
   - `python -B tools/dsh/verify.py check-source 034 --repo D:/github/deepseek-harness` -> `PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=44`）
   - `python -B tools/dsh/verify.py compare 034 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=18/18`, `vitest_total_count=18`, `vitest_pending_count=0`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `a2r_dispatches=1`, `bin_sha256=4c4505c049e1ba95`）
   - `python -B -m unittest tests.test_dsh_034_boot_util_core.Plan034BootUtilCoreTest.test_01_check_source_and_purity tests.test_dsh_034_boot_util_core.Plan034BootUtilCoreTest.test_04_typeprobe_and_cross_pkg_controls -v` -> `Ran 2 tests in 93.291s — OK`
   - 程序化核对：`CATALOG_VERBATIM_OK 2 entries, 8 locales each, icon len 1102`、`BUNDLES_PM_EXACT_MATCH 33 bundle refs, 54 pm refs`

---

## 3. 遗留非阻塞项（`5`）

1. **`[NB-01]` 计划前置元数据与清单状态滞后**（已在本收尾 `T-07` 关闭）：基线提交 `43b74b4` 中 `docs/plans/034-dsh-boot-util-core.md` 仍显示 `current_step: 1` 与 `T-02`–`T-05` 未勾选；已在收尾提交更新为 `status: done`、`current_step: 7`、`T-01`–`T-07` 全勾选并归档至 `docs/plans/archived/034-dsh-boot-util-core.md`。
2. **`[NB-02]` `DshPackageManifest` 其余可选字段未提供具名 getter**：`packages/util/package-manifest/src/types.at` 提供了 `name`/`version`/`dsh`/`engines` 的强类型访问器；其余可选字段（`description`/`icon`/`private`/`dependencies`/`optionalDependencies`/`peerDependencies`）需调用方读取 `.js_val.prop_own_value(...)`，若后续 `app-boot` 使用可按需补齐。
3. **`[NB-03]` `launch-environment` 中 `ascii_to_upper` 仅折叠 ASCII**：`packages/util/launch-environment/src/index.at` 的大小写折叠按 ASCII 范围与 UTF-16 code unit 处理，与 JS `String.prototype.toUpperCase()` 在非 ASCII（如 `ä`）或非 BMP 代理对变量名上存在差异；对常规 ASCII 环境变量名无影响。
4. **`[NB-04]` 测试注释文案偏差**：`tests/test_dsh_034_boot_util_core.py` 第 82–94 行注释写为 `# Neg 2: corrupt depends_on for leaf 034 in dsh.lock`，实际破坏 `test_blob` 并断言 `"test blob mismatch"`，验证行为本身有效。
5. **`[NB-05]` `extra_upstream_specs` 未单独钉死 `test_blob` 与 `-0` 探针覆盖**：`verify.py` `check-source` 校验了 `official-bundles.spec.ts` 的 `test_blob`，`brand.spec.ts` 与 `launch-environment.spec.ts` 在 `compare 034` 的 Vitest 运行中通过冻结仓库实测验证；`boot-util-core` 已覆盖 `NaN`/`7`/`3.5`/`-42`/Unicode，可按需补充显式 `-0` 用例。
