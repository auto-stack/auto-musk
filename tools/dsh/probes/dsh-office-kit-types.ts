// Type-only verification probe for PLAN-265 (`@deepseek-ai/dsh-office-kit`).
import {
  OfficeKit,
  OfficeKitError,
  OfficeSourceKey,
  OfficeKitGeneration,
  OfficeKitKey,
  Config,
  type Config as OfficeKitConfig,
  type OfficeKitRequest,
  type OfficeKitResult,
  type OfficeImagesRequest,
  type OfficeImagesResult,
  type OfficeConversionRequest,
  type OfficeRecalculationRequest,
  type OfficeFileResult,
} from './rc/packages/document/office-kit/src/index.ts'

export type CheckOfficeKitTypes = [
  OfficeKitConfig,
  OfficeKitRequest,
  OfficeKitResult,
  OfficeImagesRequest,
  OfficeImagesResult,
  OfficeConversionRequest,
  OfficeRecalculationRequest,
  OfficeFileResult,
]
export {
  OfficeKit,
  OfficeKitError,
  OfficeSourceKey,
  OfficeKitGeneration,
  OfficeKitKey,
  Config,
}
