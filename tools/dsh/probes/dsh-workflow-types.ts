import WorkflowEngineDefault, {
  WorkflowEngine,
  WorkflowError,
  WorkflowRunId,
  isFatalWorkflowError,
} from './rc/packages/workflow/workflow/src/index.ts'
import type {
  WorkflowAgentEndInfo,
  WorkflowAgentInfo,
  WorkflowAgentOutcome,
  WorkflowErrorCode,
  WorkflowEventName,
  WorkflowMeta,
  WorkflowPhase,
  WorkflowResult,
  WorkflowResultInfo,
  WorkflowRun,
  WorkflowRunInfo,
  WorkflowStartRequest,
  WorkflowStopReason,
} from './rc/packages/workflow/workflow/src/index.ts'

export function checkSignatures(
  endInfo: WorkflowAgentEndInfo,
  agentInfo: WorkflowAgentInfo,
  outcome: WorkflowAgentOutcome,
  code: WorkflowErrorCode,
  evName: WorkflowEventName,
  meta: WorkflowMeta,
  phase: WorkflowPhase,
  res: WorkflowResult,
  resInfo: WorkflowResultInfo,
  run: WorkflowRun,
  runInfo: WorkflowRunInfo,
  req: WorkflowStartRequest,
  reason: WorkflowStopReason,
): void {
  const err = new WorkflowError('m', code)
  void [
    WorkflowEngineDefault, WorkflowEngine, WorkflowRunId('x'), isFatalWorkflowError(err),
    endInfo, agentInfo, outcome, evName, meta, phase, res, resInfo, run, runInfo, req, reason,
  ]
}
