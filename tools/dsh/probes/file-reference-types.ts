import type { ActiveAtToken, FileReferenceCandidate } from '@deepseek-ai/dsh-file-reference'
import FileReferenceDefault, {
  FILE_REFERENCE_PROMPT,
  FileReferenceService,
  activeAtToken,
  formatFileMention,
} from '@deepseek-ai/dsh-file-reference'

type _T = [ActiveAtToken, FileReferenceCandidate, typeof FileReferenceService]
void FILE_REFERENCE_PROMPT
void activeAtToken
void formatFileMention
void FileReferenceDefault
void (0 as unknown as _T)
