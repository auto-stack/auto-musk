// Type-level probe for PLAN-159 (`@deepseek-ai/dsh-command-feedback`).
import {
  FEEDBACK_CATEGORIES,
  SessionFeedbackService,
  apply,
  inject,
  name,
  recordFeedback,
  type FeedbackCategory,
  type FeedbackRecord,
  type SessionFeedbackRecordRequest,
  type SessionFeedbackRecordResult,
  type SessionFeedbackRecordValue,
  type SessionFeedbackSessionNotFound,
} from '@deepseek-ai/dsh-command-feedback'

const _name: string = name
type _Check = [
  typeof FEEDBACK_CATEGORIES,
  typeof inject,
  typeof recordFeedback,
  typeof SessionFeedbackService,
  typeof apply,
  FeedbackCategory,
  FeedbackRecord,
  SessionFeedbackRecordRequest,
  SessionFeedbackRecordValue,
  SessionFeedbackSessionNotFound,
  SessionFeedbackRecordResult,
]
void _name
export type { _Check }
