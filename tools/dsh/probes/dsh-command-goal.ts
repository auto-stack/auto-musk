// Differential probe for PLAN-267 (`@deepseek-ai/dsh-command-goal`).
import { name, inject, apply } from './rc/packages/goal/command-goal/src/index.ts'

function makeHarness() {
  let registered: any = undefined
  let goal: any = undefined
  const followups: any[] = []
  const ctx = {
    commands: { register(def: any) { registered = def; return () => {} } },
    goals: {
      get: () => goal,
      create: (_a: any, req: any) => {
        goal = { id: 'g1', revision: 1, phase: 'active', objective: req.objective, roundsStarted: 0, maxGoalRounds: 4, activation: 'armed' }
        return goal
      },
      edit: (_a: any, _r: any, req: any) => {
        goal = { ...goal, objective: req.objective, revision: 2 }
        return goal
      },
      pause: () => {
        goal = { ...goal, phase: 'paused', activation: 'disarmed' }
        return goal
      },
      resume: () => {
        goal = { ...goal, phase: 'active', activation: 'armed' }
        return goal
      },
      clear: () => { goal = undefined },
    },
  }
  const run = (rawInput: string, attachments: any[] = []) =>
    registered.handler({ rawInput, attachments, agent: { followup: (m: any) => followups.push(m) } })
  return { ctx, run, getRegistered: () => registered, followups }
}

function case1() {
  const h = makeHarness()
  apply(h.ctx as never)
  const reg = h.getRegistered()
  const show = h.run('   ')
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_registration_and_show',
    step: 1,
    op: 'registration_and_show',
    pluginName: name,
    inject,
    defId: reg.definitionId,
    cmdName: reg.name,
    showKind: show.kind,
    showText: show.text,
  })}`)
  console.log('CASE_PASS|case_1_registration_and_show')
}

function case2() {
  const h = makeHarness()
  apply(h.ctx as never)
  const rCreate = h.run('Ship feature')
  const rEditBad = h.run('EDIT')
  const rEdit = h.run('EDIT   Updated feature')
  const rPause = h.run('pause')
  const rResume = h.run('RESUME')
  const rClear = h.run('clear')
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_create_edit_pause_resume_clear',
    step: 1,
    op: 'create_edit_pause_resume_clear',
    created: rCreate.text,
    editBadKind: rEditBad.kind,
    edited: rEdit.text,
    paused: rPause.text,
    resumed: rResume.text,
    cleared: rClear.text,
  })}`)
  console.log('CASE_PASS|case_2_create_edit_pause_resume_clear')
}

function case3() {
  const h = makeHarness()
  apply(h.ctx as never)
  const atts = [{ type: 'text', text: 'spec' }]
  const rAttBad = h.run('pause', atts)
  const rMiss = h.run('pause')
  const rAttOk = h.run('With attachment', atts)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_attachments_and_missing_goal',
    step: 1,
    op: 'attachments_and_missing_goal',
    attBadKind: rAttBad.kind,
    attBadText: rAttBad.text,
    missKind: rMiss.kind,
    missText: rMiss.text,
    attOkKind: rAttOk.kind,
    followupCount: h.followups.length,
  })}`)
  console.log('CASE_PASS|case_3_attachments_and_missing_goal')
}

case1()
case2()
case3()
console.log('ALL_SPEC_PASS|3')
