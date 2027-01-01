# PLAN-265: `@deepseek-ai/dsh-office-kit`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-office-kit` (8/8 closure)
- **Depends On**: `022`, `027`, `034`, `035`, `044`, `052`, `066`, `212`
- **Sources**:
  - `packages/document/office-kit/src/errors.ts` (`a1ee9162e093a12725369ff58e9eb809cd5484fb`)
  - `packages/document/office-kit/src/identity.ts` (`707f59ccc224d6102506cb5e4bf1765cbfc45068`)
  - `packages/document/office-kit/src/types.ts` (`4420de14ce0088a2090eb849ba8a0a08ee3e6dbb`)
  - `packages/document/office-kit/src/locate.ts` (`827ecfe4e6ec076af9cbbfac1f39b0ebbbaf0901`)
  - `packages/document/office-kit/src/output.ts` (`856ade21b2eda46869137c0a74688752cedbe204`)
  - `packages/document/office-kit/src/outputs.ts` (`2b5cfef65684505d52bd11f7cc7fb40263929c91`)
  - `packages/document/office-kit/src/queue.ts` (`c8141b1a34ad16517634fc8e4f7adc4d592f3d77`)
  - `packages/document/office-kit/src/index.ts` (`e86a49f6ed87b4e7601f56358596fc85392fd7fc`)
- **Specs** (10 `.spec.ts` files; excludes helper `default-outputs.ts`):
  - `anchors.spec.ts`, `engine-package.spec.ts`, `engine-resolver.spec.ts`, `kit-lookup.spec.ts`, `operations.spec.ts`, `output.spec.ts`, `outputs.spec.ts`, `provider.spec.ts`, `queue.spec.ts`, `remote.spec.ts`

## Scope
- Pure Auto port of all 8 modules reusing `brand.index.brand_string`, `home_paths.index.dsh_home_path`, `atomic_write.index.sha256_hex`, and `dsh_typert_protocol.index.*`.
- Native `node:fs`/`node:fs/promises`, `node:module` (`createRequire`), `node:os` (`tmpdir`), `randomUUID`, `setTimeout`/`clearTimeout`, and dynamic `@deepseek-ai/libreoffice-kit` (`createConverter`) abstracted via `set_office_kit_host` / `reset_office_kit_host`.
