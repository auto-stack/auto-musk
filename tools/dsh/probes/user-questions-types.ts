import UserQuestionService, {
  TIMED_WAIT_PARAMETER,
  UserQuestionError,
  isTimedAskUserQuestionSchema,
  type AskUserQuestionAnswer,
  type AskUserQuestionAnswerItem,
  type AskUserQuestionIntent,
  type AskUserQuestionItem,
  type AskUserQuestionOption,
  type AskUserQuestionRequest,
  type PendingUserQuestion,
  type SettledUserQuestion,
  type TimedUserQuestionResult,
  type UserQuestionProjectionView,
  type UserQuestionState,
} from '@deepseek-ai/dsh-user-questions'

const p: string = TIMED_WAIT_PARAMETER
const opt: AskUserQuestionOption = { label: 'Yes', description: 'Confirm' }
const intent: AskUserQuestionIntent = { kind: 'plan-review', approve: 'Yes' }
const item: AskUserQuestionItem = { id: 'q1', question: 'Ok?', detail: '# Plan', options: [opt], intent }
const ansItem: AskUserQuestionAnswerItem = { id: 'q1', selected: ['Yes'] }
const ans: AskUserQuestionAnswer = { answers: [ansItem] }
const req: AskUserQuestionRequest = { questions: [item] }
const st: UserQuestionState = 'continued'
const pq: PendingUserQuestion = { callId: 'c1' as never, questions: [item], state: st }
const sq: SettledUserQuestion = { callId: 'c1' as never, answers: [ansItem] }
const view: UserQuestionProjectionView = { active: [pq], settled: [sq] }
const res: TimedUserQuestionResult = { pending: true, callId: 'c1' as never }
const err = new UserQuestionError('bad', 'BAD_TIMEOUT')
const timed: boolean = isTimedAskUserQuestionSchema({ name: 'ask_user_question', parameters: { type: 'object' } })
type CheckSvc = UserQuestionService
const _u: CheckSvc | null = null
void p; void ans; void req; void view; void res; void err; void timed; void _u

// @ts-expect-error invalid state literal
const badState: UserQuestionState = 'closed'
void badState
// @ts-expect-error selected must be string[]
const badAnswerItem: AskUserQuestionAnswerItem = { id: 'q1', selected: 'Yes' }
void badAnswerItem
// @ts-expect-error approve must be string
const badIntent: AskUserQuestionIntent = { kind: 'plan-review', approve: 123 }
void badIntent
