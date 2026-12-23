# PLAN-096 独立复审 · `@deepseek-ai/dsh-permission-presets`

- **复审轮次**: R1（只读）
- **被审提交**: `bbb3a112d4f3dcad3359eb6cdf246d46aa5f807c` (`bbb3a11`)
- **分支 / 工作树**: `plan-096-dev` / `D:/autostack/.wt/musk-096/auto-musk`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`

## 核查要点

1. **上游 1:1 对齐**：3/3 源文件逐项核验，`CUSTOM_PRESET`/`AUTO_PRESET`/`AUTO_PRESET_SPEC`/`EMPTY_KNOBS`、严格 4 键 `permissionStateSchema`、`applyPermissionEvent`、`PermissionPresetService`（继承 `TypertRemoteService`、构造函数守卫、`settings.configure({ auto: false })`、`permissions` v2 投影、`/permission` 命令、`@Remote('catalog')` 冻结描述符、`PpProxyHandler` 动态 getter、`registerAuto`、`emitCatalogChanged` 同步/异步异常隔离、`derive`/`set`/`apply`/`pinInitialPermission`）全部一致。
2. **纯 Auto 与卫生**：零 `.rs`、零禁止符号、全部 13 个文件 LF-only；`dsh_commands.brand` 为合法子路径导入。
3. **验证产物**：`upstream/dsh.lock` 全部 blob SHAs、3 份映射 TOML（均含 `probe_path`/`type_probe_path`/`target_test_path`）、`PLAN_SPECS["096"]`（3 份上游 spec 共 `45` 例）与 2 负例 + 5 非等价变异体准确有效。
4. **独立复跑**：
   - `check-source 096`: `PASS` (`manifests=397`, `vendor=9`, `symbols=6`)
   - `compare 096`: `PASS` (`vitest=45/45`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=8d25bb6c7b74cb28`)

## 非阻塞备注

- `pp_config_validate` 自定义 `~standard.validate` 未对绕过 `schemastery` 的非法 preset 枚举值再校验。
- `pp_dispatch` 中 `get_names` 与 `get_default_preset` 分支未被调用（已由 `PpProxyHandler` 承接）。
- 保留名检查使用 `pp_has_own`（上游使用 `in`）。
- `pp_err_msg` 对缺少字符串 `message` 的非 Error 对象回退 `err.as_int().to(Str)`。
- `pp_is_valid_selection` 检查 `currentValue` 非空字符串但未剥离额外键。
