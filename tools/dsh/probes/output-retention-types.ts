import type {
  ItemRetentionStrategy,
  Omitted,
  PushDecision,
  RetainedItems,
  RetainedText,
  RetentionNotice,
  TextRetentionStrategy,
} from '@deepseek-ai/dsh-output-retention'
import {
  ItemRetainer,
  TextRetainer,
  describeOmitted,
  formatRetentionNotice,
  truncateWithoutSplittingSurrogatePair,
} from '@deepseek-ai/dsh-output-retention'

type _T1 = ItemRetentionStrategy
type _T2 = Omitted
type _T3 = PushDecision
type _T4 = RetainedItems<string>
type _T5 = RetainedText
type _T6 = RetentionNotice
type _T7 = TextRetentionStrategy

void ItemRetainer
void TextRetainer
void describeOmitted
void formatRetentionNotice
void truncateWithoutSplittingSurrogatePair
void (0 as unknown as [_T1, _T2, _T3, _T4, _T5, _T6, _T7])
