# PLAN-272 独立复审记录：`@deepseek-ai/dsh-host-frontend-static`

- **复审提交**: `0a9043fa1db8155df2a82508a4281da1e655e613`（分支 `plan-272-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`
- **结论**: **`VERDICT: PASS`（0 阻塞项）**

## 核验要点
1. **逐字等价（PASS）**：全部常量（`PLUGIN_NAME`/`HTML_MIME`/`BASE_HREF_TAG`）、9 项 MIME 映射与 fallback、`STATIC_MISS_CODES`、`inject_services`、`config_schema`、`normalize_posix_path`、`fss_decode_uri_component`、`inject_base_href`、`authorizeIndex` 401/303 捕获、`peer` 绕过、`HEAD` 空响应体、`If-None-Match` 304、越界 403、缺失 404 与幂等 `dispose` 均与上游一致。
2. **纯 Auto SHA-1 + base64url（PASS）**：独立对照 `hashlib.sha1` + `base64.urlsafe_b64encode` 验证全部 7 组向量逐位一致。
3. **纯度与换行（PASS）**：零 `.rs`、零禁用标记、全部 LF 换行。
4. **Probe 反作弊核查（PASS）**：真实调用上游 `apply`/`inject`/`name`，使用 `mkdtempSync` + `finally rmSync`，零硬编码输出。
5. **符号表与变异（PASS）**：`index.toml` schema/blobs/symbols 与 `dsh.lock` 及上游完全一致；5/5 变异锚点唯一、非等价且非崩溃，全部以 `TS vs Auto divergence` 击杀。
