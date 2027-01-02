// Strict TypeScript type-surface probe for `@deepseek-ai/dsh-client-file-upload` (PLAN-233).
import { FILE_UPLOAD_PATH, FILE_UPLOAD_ROUTE } from './rc/packages/client/file-upload/src/protocol.ts'
import { handleFileUploadHttp } from './rc/packages/client/file-upload/src/http-route.ts'
import { FileUploads, type AgentResolver, type PromptFileBinding } from './rc/packages/client/file-upload/src/index.ts'
import type { FileUploadValue, ImageUploadValue, StagedAttachment } from './rc/packages/client/file-upload/src/types.ts'
import type { FileUploadProgress, FileUploadService } from './rc/packages/client/file-upload/src/client/contract.ts'
import { FileUploadRuntime, fileUploadWorker } from './rc/packages/client/file-upload/src/client/runtime.ts'
import { apply, inject } from './rc/packages/client/file-upload/src/client/index.ts'

export type AssertPath = typeof FILE_UPLOAD_PATH
export type AssertRoute = typeof FILE_UPLOAD_ROUTE
export type AssertHttp = typeof handleFileUploadHttp
export type AssertService = typeof FileUploads
export type AssertResolver = AgentResolver
export type AssertBinding = PromptFileBinding
export type AssertFileVal = FileUploadValue
export type AssertImgVal = ImageUploadValue
export type AssertStaged = StagedAttachment
export type AssertProgress = FileUploadProgress
export type AssertClientSvc = FileUploadService
export type AssertRuntime = typeof FileUploadRuntime
export type AssertWorker = typeof fileUploadWorker
export type AssertClientInject = typeof inject
export type AssertClientApply = typeof apply
