// Type-level probe for PLAN-152 (`@deepseek-ai/dsh-util-ripgrep`).
import { readRipgrepLines, resolveRgPath, spawnRipgrep } from '@deepseek-ai/dsh-util-ripgrep'
import type { RipgrepLinesResult } from '@deepseek-ai/dsh-util-ripgrep'

const _p: Promise<string> = resolveRgPath()
type _Check = [typeof spawnRipgrep, typeof readRipgrepLines, RipgrepLinesResult]
void _p
export type { _Check }
