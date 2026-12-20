import {
  applyHunks,
  parsePatch,
  PatchParseError,
  type ApplyHunksResult,
  type HunkApplyFailure,
  type PatchHunk,
  type PatchOperation,
} from '@deepseek-ai/dsh-fs-patch'

const _ops: PatchOperation[] = parsePatch('*** Begin Patch\n*** End Patch')
const _err: PatchParseError = new PatchParseError(1, 'test')
const _hunk: PatchHunk = { lineNumber: 2, oldLines: ['a'], newLines: ['b'], isEndOfFile: false }
const _res: ApplyHunksResult = applyHunks('a\n', [_hunk])
const _fail: HunkApplyFailure | undefined = _res.ok ? undefined : _res.failure

void [_ops, _err, _hunk, _res, _fail]
