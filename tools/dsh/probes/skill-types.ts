import type {
  Config,
  SkillCandidate,
  SkillCatalogSnapshot,
  SkillDefinition,
  SkillInvocationPolicy,
  SkillInvocationSource,
  SkillLookupOptions,
  SkillProvider,
  SkillProviderControl,
  SkillProviderObservation,
  SkillRegistration,
  SkillResourceBase,
  SkillSource,
  SkillSummary,
  SkillViewOptions,
} from '@deepseek-ai/dsh-skill'
import SkillRegistry, {
  BUNDLED_SKILL_RANK,
  escapeText,
  isModelInvocable,
  isSkillName,
  isUserInvocable,
  renderSkillContent,
} from '@deepseek-ai/dsh-skill'

type AssertAssignable<T, U extends T> = U

type _CheckRank = AssertAssignable<number, typeof BUNDLED_SKILL_RANK>
type _CheckConfig = Config
type _CheckSource = SkillSource
type _CheckBase = SkillResourceBase
type _CheckPolicy = SkillInvocationPolicy
type _CheckSummary = SkillSummary
type _CheckCandidate = SkillCandidate
type _CheckDef = SkillDefinition
type _CheckReg = SkillRegistration
type _CheckLookup = SkillLookupOptions
type _CheckView = SkillViewOptions
type _CheckInvSource = SkillInvocationSource
type _CheckSnap = SkillCatalogSnapshot
type _CheckObs = SkillProviderObservation
type _CheckProvider = SkillProvider
type _CheckControl = SkillProviderControl
type _CheckSvc = typeof SkillRegistry

void BUNDLED_SKILL_RANK
void escapeText
void isModelInvocable
void isSkillName
void isUserInvocable
void renderSkillContent
void (0 as unknown as _CheckRank)
void (0 as unknown as _CheckConfig)
void (0 as unknown as _CheckSource)
void (0 as unknown as _CheckBase)
void (0 as unknown as _CheckPolicy)
void (0 as unknown as _CheckSummary)
void (0 as unknown as _CheckCandidate)
void (0 as unknown as _CheckDef)
void (0 as unknown as _CheckReg)
void (0 as unknown as _CheckLookup)
void (0 as unknown as _CheckView)
void (0 as unknown as _CheckInvSource)
void (0 as unknown as _CheckSnap)
void (0 as unknown as _CheckObs)
void (0 as unknown as _CheckProvider)
void (0 as unknown as _CheckControl)
void (0 as unknown as _CheckSvc)
