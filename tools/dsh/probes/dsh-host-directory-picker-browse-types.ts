import type { Context } from '@deepseek-ai/cordis'
import BrowseDirectoryPicker, {
  boundedInsert,
  fullyQualified,
  raceAbort,
} from '@deepseek-ai/dsh-host-directory-picker-browse'
import type { Config, ListingCandidate } from '@deepseek-ai/dsh-host-directory-picker-browse'

export type _Check = [Config, ListingCandidate, BrowseDirectoryPicker, Context]
export const _fns = [boundedInsert, fullyQualified, raceAbort]
