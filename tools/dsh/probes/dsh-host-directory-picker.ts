import { Context } from './rc/vendor/cordis/src/index.ts'
import DirectoryPickerDefault, {
  DirectoryPicker,
  DirectoryPickerError,
  type DirectoryPickerCapability,
} from './rc/packages/host/directory-picker/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

class NativeStubPicker extends DirectoryPicker {
  private readonly stub: DirectoryPickerCapability = { kind: 'native', pick: async () => null }
  capability(): DirectoryPickerCapability {
    return this.stub
  }
}

class BrowseStubPicker extends DirectoryPicker {
  private readonly stub: DirectoryPickerCapability = {
    kind: 'browse',
    list: async () => ({ path: '/home/u', home: '/home/u', crumbs: [], entries: [], truncated: false }),
    createDirectory: async (p: string, name: string) => `${p}/${name}`,
  }
  capability(): DirectoryPickerCapability {
    return this.stub
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_error_taxonomy_and_fields'
  const exists = new DirectoryPickerError('directory-exists', '/home/u/x', '/home/u/x already exists')
  emit(id, 1, 'exists_error', {
    name: exists.name,
    code: exists.code,
    path: exists.path,
    message: exists.message,
    is_error: exists instanceof Error,
    is_picker_error: exists instanceof DirectoryPickerError,
  })
  const unread = new DirectoryPickerError('directory-unreadable', '/nope', 'cannot read')
  const fail = new DirectoryPickerError('directory-create-failed', '/ro/dir', 'mkdir failed')
  emit(id, 2, 'other_codes_and_negative', {
    unread_code: unread.code,
    fail_code: fail.code,
    plain_is_picker_error: ({ name: 'DirectoryPickerError' } as unknown) instanceof DirectoryPickerError,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_subclass_mount_and_capability'
  const ctx1 = new Context()
  const f1 = ctx1.plugin(NativeStubPicker)
  await f1.await()
  const s1 = ctx1.get('directoryPicker')
  emit(id, 1, 'native_mounted', {
    present: s1 !== undefined,
    kind: s1?.capability().kind ?? null,
    is_instance: s1 instanceof NativeStubPicker,
  })
  await f1.dispose()

  const ctx2 = new Context()
  const f2 = ctx2.plugin(BrowseStubPicker)
  await f2.await()
  const s2 = ctx2.get('directoryPicker')
  emit(id, 2, 'browse_mounted', {
    present: s2 !== undefined,
    kind: s2?.capability().kind ?? null,
  })
  await f2.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_fiber_disposal_and_cleanup'
  const ctx = new Context()
  const fiber = ctx.plugin(NativeStubPicker)
  await fiber.await()
  emit(id, 1, 'before_dispose', {
    present: ctx.get('directoryPicker') !== undefined,
  })
  await fiber.dispose()
  emit(id, 2, 'after_dispose', {
    present: ctx.get('directoryPicker') !== undefined,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_duplicate_and_default_export'
  const ctx = new Context()
  const f1 = ctx.plugin(NativeStubPicker)
  await f1.await()
  let dupThrew = false
  try {
    const f2 = ctx.plugin(BrowseStubPicker)
    await f2.await()
  } catch {
    dupThrew = true
  }
  emit(id, 1, 'duplicate_service_rejected', {
    dup_threw: dupThrew,
  })
  emit(id, 2, 'default_export_identity', {
    default_matches: DirectoryPickerDefault === DirectoryPicker,
  })
  await f1.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
