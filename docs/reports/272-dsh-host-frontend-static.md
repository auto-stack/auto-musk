# PLAN-272 交付报告：`@deepseek-ai/dsh-host-frontend-static`

- **状态**: 已完成（整包闭合 1/1）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `0a9043f`（实现）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-host-frontend-static` 全部 1 个源码模块（零 Rust/FFI、零额外包依赖）：
- `packages/host/frontend-static/src/index.at`（`PLUGIN_NAME`、`HTML_MIME`、`BASE_HREF_TAG`、`inject_services`、`config_schema`、`mime_for_ext`、纯 Auto FIPS 180-4 SHA-1 + 无填充 base64url `weak_etag`、`normalize_posix_path`、`fss_decode_uri_component`、`inject_base_href`、`apply_plugin` 与幂等手动 `dispose`）

## 验证结果
- `check-source 272`: PASS（`manifests=397 vendor=9 symbols=4`）
- `compare 272`: PASS（`vitest=3/3 auto_cases=3 traces=3 bin_sha256=30c984a264d4e225`）
- `unittest tests.test_dsh_272_host_frontend_static`: **`Ran 4 tests in 985.689s — OK`**（5/5 变异严格击杀）
- 独立复审: 首轮 **`VERDICT: PASS`（0 阻塞项）**。

## 已知差距（详见 `index.toml` `[gaps]`）
- `read_file_fn` 显式注入替代 `node:fs/promises.readFile`。
- 纯 Auto 16 位半字 SHA-1 + 无填充 base64url 替代 `node:crypto`。
- 手动幂等 `dispose()` 替代 Cordis `ctx.effect`。
- 返回 `{ status, headers, body }` 记录替代 Fetch `Response`。
- `fss_decode_uri_component` 拒绝非法 `%XX` 并按单字节解码，未重组多字节 UTF-8 序列。
