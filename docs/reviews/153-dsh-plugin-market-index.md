# PLAN-153 独立复审 · `@deepseek-ai/dsh-plugin-market-index`（2/2）

- **复审日期**：2026-12-28
- **被审提交**：`plan-153-dev` @ `7607a8799de595e6402e6fc8e44ad3deb4965a14`（基线 `1c2da07`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 审计摘要

1. **Diff 与范围**：12 文件（`+2532`，零删除，无 `__pycache__`/`.pyc`），严格限定于 `PLAN-153`。
2. **源码等价（2/2）**：15/15 导出符号（11 个载体类型、`MarketIndexError`、`MAX_INLINE_ICON_BYTES = 32768`、`parse_market_index`、`market_install_target`）逐行对齐；format-1 全量校验（含 `plugins` 先于 `title`/`description`、`order` 先于 `title`、`__proto__` 普通自有键保持、`null` 元数据归一化且保留 `0`、SemVer 2.0.0 精确校验与降序 `rcompare`、WHATWG URL 与相对图标解析、`file:` 来源拒绝、`32 KiB` base64 零切片校验、npm/git 钉版本安装参数）一致。
3. **纯度与规范**：零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel；5 项变异锚点唯一、`ISO_ROOT_DIRS` + `max_workers=1`。

## 非阻塞意见（3）

1. `packages/util/plugin-market-index/src/index.at`：`pm_plugin_metadata` 逐元素判重 `labels`，而上游先映射全部 `declaredId` 再判重（仅同一数组同时含重复与后置未声明 id 时先后不同）。
2. `pm_semver_valid_range` 未额外拒绝 range 内前置零预发布数字（如 `1.0.0-01`）或重复等号（`>==1.0.0`）；精确版本校验 `pm_is_semver_exact` 无此影响。
3. URL 解析器未检查端口 `<= 65535`，且裸 `?query`/`#frag` 相对路径按目录拼接而非基准 pathname。
