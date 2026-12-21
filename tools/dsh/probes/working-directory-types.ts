import type { WorkingDirectoryErrorCode } from '@deepseek-ai/dsh-working-directory'
import WorkingDirectoryService, { WorkingDirectoryError } from '@deepseek-ai/dsh-working-directory'

const _code: WorkingDirectoryErrorCode = 'WORKING_DIRECTORY_NOT_FOUND'
const _err: WorkingDirectoryError = new WorkingDirectoryError('missing', _code)
type _Checks = [typeof WorkingDirectoryService]
void [_err]
