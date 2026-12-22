import type {
  PtcBindingErrorClass,
  PtcBindingFunction,
  PtcBindingNamespace,
  PtcJsonValue,
  PtcProgramFormat,
  PtcRunFailure,
  PtcRunRequest,
  PtcRunResult,
  PtcRunSandbox,
  PtcRunSpec,
} from '@deepseek-ai/dsh-ptc-runtime'
import PtcRuntimeDefault, {
  DUNDER_MEMBER,
  PORTABLE_RESERVED_WORDS,
  PtcRuntime,
  RESERVED_BINDING_GLOBALS,
  RESERVED_ERROR_MEMBERS,
} from '@deepseek-ai/dsh-ptc-runtime'

type _T = [
  PtcBindingErrorClass, PtcBindingFunction, PtcBindingNamespace, PtcJsonValue,
  PtcProgramFormat, PtcRunFailure, PtcRunRequest, PtcRunResult, PtcRunSandbox,
  PtcRunSpec, typeof PtcRuntime,
]

void DUNDER_MEMBER
void PORTABLE_RESERVED_WORDS
void RESERVED_BINDING_GLOBALS
void RESERVED_ERROR_MEMBERS
void PtcRuntimeDefault
void (0 as unknown as _T)
