import { Context } from './rc/vendor/cordis/src/index.ts'
import JobController, {
  type Config,
  type JobFollowFrame,
  type JobFollowRequest,
  type JobKillRequest,
  type JobKillValue,
  type JobListFrame,
  type JobListRequest,
} from './rc/packages/api/job-controller/src/index.ts'
import { observeJobOutput, type ObserveJobOptions } from './rc/packages/api/job-controller/src/observe.ts'
import { streamJobRows, type RowsOptions } from './rc/packages/api/job-controller/src/rows.ts'
import { OutputWaiter, sleep } from './rc/packages/api/job-controller/src/wake.ts'
import { ClientJobsModel, type JobsSnapshot, type ObservedJob } from './rc/packages/api/job-controller/src/client/model.ts'

const cfg: Config = { observeFlushMs: 100, observeMaxFrameBytes: 65536 }
const ctx = new Context()
void JobController
void cfg
void ctx
void observeJobOutput
void streamJobRows
void OutputWaiter
void sleep
void ClientJobsModel
export type _Check = [
  JobFollowFrame,
  JobFollowRequest,
  JobKillRequest,
  JobKillValue,
  JobListFrame,
  JobListRequest,
  ObserveJobOptions,
  RowsOptions,
  JobsSnapshot,
  ObservedJob,
]
