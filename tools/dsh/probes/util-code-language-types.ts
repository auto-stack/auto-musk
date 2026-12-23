import {
  CODE_HIGHLIGHT_EXTENSIONS,
  languageForPath,
  readLangHintForPath,
} from '@deepseek-ai/dsh-util-code-language'

const exts: readonly string[] = CODE_HIGHLIGHT_EXTENSIONS
const firstExt: string | undefined = exts[0]
const lang: string | undefined = languageForPath('a.ts')
const hint: string | undefined = readLangHintForPath('a.tsx')

void firstExt
void lang
void hint

// @ts-expect-error CODE_HIGHLIGHT_EXTENSIONS is readonly
exts.push('zig')
// @ts-expect-error languageForPath expects string
languageForPath(123)
// @ts-expect-error readLangHintForPath expects string
readLangHintForPath(null)
