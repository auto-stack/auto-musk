// Type-only verification probe for PLAN-261 (`@deepseek-ai/dsh-skill-filesystem`).
import {
  name,
  inject,
  Config,
  apply,
  FileSystemSkillProvider,
  type Config as SkillFilesystemConfig,
} from './rc/packages/skill/skill-filesystem/src/index.ts'

export type CheckSkillFilesystemTypes = [SkillFilesystemConfig]
export { name, inject, Config, apply, FileSystemSkillProvider }
