# PLAN-233: `@deepseek-ai/dsh-client-file-upload` (**7/7 Files — CLOSES Stage A**)

- **Status**: Completed & Archived
- **Scope**: Port all 7/7 files of `@deepseek-ai/dsh-client-file-upload` in pure Auto: `types.ts`, `protocol.ts`, `http-route.ts`, `index.ts`, `client/contract.ts`, `client/runtime.ts`, and `client/index.ts`. Drops `scc_deferred_sources` (`[]`), **closing `@deepseek-ai/dsh-client-file-upload` 7/7 and Stage A (protocol closure)**.
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `010`, `022`, `027`, `034`, `043`, `044`, `080`, `230`, `231`, `232`

## Acceptance Criteria
- [x] Pure Auto implementation (`packages/client/file-upload/pac.at`, 7 `src/**/*.at` modules, `tests/dsh_client_file_upload.spec.at`), zero `.rs`, zero FFI/CRLF/forbidden tokens (`extern "C"`, `use.rs`, `prop_own_value`).
- [x] `http_route.at`: `handle_file_upload_http` (405 `allow: POST`, 415 `application/octet-stream`, 400 `sessionId`, `uploadStream` vs `uploadImageStream`, `remote_error_of` + `gateway/internal` fallback, 200 JSON with `content-type: application/json; charset=utf-8` & `cache-control: no-store`, `reader_err` lock release + `promise_reject`).
- [x] `index.at`: `FileUploads` (`extends TypertRemoteService`, `inject = ['agents', 'attachments', 'commands', 'connection']`, provides `'fileUploads'`, `bind_typert_remote`, command file-only receipt resolver, streaming `/api/session/uploadFileBinary` route, `session/event` retire on user message `rpcId`, `session/disposed` cleanup, `registerAgentResolver`, `upload` returning rejected promise on pre-aborted signal, `uploadStream`, `uploadImageStream` with `UNSUPPORTED_IMAGE_TYPE` + `readAtMost` `IMAGE_TOO_LARGE` + `throwIfAborted`, `resolve`, `bindPrompt` + `commit()`/`[Symbol.dispose]()` rollback, `retirePrompt`, `SUBAGENT_FILE_UNSUPPORTED`, `stage` disposed-session check, `store` error mapping).
- [x] `client/runtime.at`: `file_upload_worker` (Blob XHR progress/total/complete/error + ReadableStream fetch `duplex: 'half'` progress/non-Uint8Array error + invalid body error), `FileUploadRuntime` (`__DSH_FILE_UPLOAD__` customTransport vs worker-unavailable fallback, `post`, `upload` bytes→Remote base64 vs Blob/stream→`postRaw`, `uploadImage`, strict `parseUploadResult` / `fileUploadValue` / `imageUploadValue` validators).
- [x] All 7 TOML symbol maps under `upstream/maps/packages/client/file-upload/src/**` (`auto-musk.symbol-map/v1`) and `[leaves."233"]` in `upstream/dsh.lock` (`scc_deferred_sources = []`).
- [x] `check-source 233` PASS (`manifests=397 vendor=9 symbols=12`).
- [x] `compare 233` PASS (`vitest=20/20 auto_cases=4 traces=4 bin_sha256=d1ad701ff907d07f`, strict TS type probe).
- [x] Independent read-only review `VERDICT: PASS` (`blocking_findings: 0`, Round 2, `2852fcbc-2f8f-4f04-acb2-e8f40dbab506`).
- [x] Full `unittest` `4/4 OK` (`Ran 4 tests in 2573.198s`, 8/8 mutations strictly killed by `"TS vs Auto divergence"`).
