import type {
  JobChannel,
  JobChunk,
  JobErrorCode,
  JobEvent,
  JobEvents,
  JobId as JobIdType,
  JobKind,
  JobOutcome,
  JobRead,
  JobSpec,
  JobStatus,
  JobView,
} from '@deepseek-ai/dsh-jobs'
import JobRegistryDefault, { JOB_ERROR_CODES, JobError, JobId, JobRegistry } from '@deepseek-ai/dsh-jobs'
import { HarnessError } from '@deepseek-ai/dsh-error'

type _T = [
  JobChannel, JobChunk, JobErrorCode, JobEvent, JobEvents, JobIdType,
  JobKind, JobOutcome, JobRead, JobSpec, JobStatus, JobView,
  typeof JobRegistry, typeof JobError, typeof HarnessError,
]

void JOB_ERROR_CODES
void JobId
void JobRegistryDefault
void (0 as unknown as _T)
