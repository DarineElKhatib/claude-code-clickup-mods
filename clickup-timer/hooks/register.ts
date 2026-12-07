import type { EngineInterface, Register } from 'claude-code'

import { judgeText, statusText, toTaskId, toTimer, toWorkspaceId, VERDICTS } from './timer'
import type { Timer, Verdict } from './timer'
import { planText, toPlan, toUserId } from './plan'

const API = 'https://api.clickup.com/api/v2/team'

let poll: { cancel: () => void } | null = null
let workspaceId: string | undefined
let timer: Timer | null = null
let verdict: Verdict
let prompts: string[] = []
let folder = ''
let hasToldFailure = false
let token = ''
let userId: number | undefined
// Prompts typed since ClickUp last said no timer runs; undefined while what ClickUp says is unknown.
let untimed: number | undefined

const show = async ($: EngineInterface) => $.ui.status(statusText(timer, await $.clock.now(), verdict))

const ask = ($: EngineInterface, url: string, body?: object) =>
  $.http.fetch(url, { headers: { Authorization: token, 'Content-Type': 'application/json' }, ...(body && { method: 'POST', body: JSON.stringify(body) }) })
const check = async ($: EngineInterface) => {
  try {
    // Looked up once: a failure leaves it unset, so the next poll asks again.
    const teams = workspaceId === undefined ? await ask($, API) : undefined
    if (teams?.ok) workspaceId = toWorkspaceId(teams.text)
    const res = teams && workspaceId === undefined ? teams : await ask($, `${API}/${encodeURIComponent(String(workspaceId))}/time_entries/current`)
    if (res === teams) untimed = undefined
    if (!res.ok) {
      // What ran before the error may not run now: nothing is shown or judged as if it did.
      timer = null
      verdict = undefined
      // No timer is a guess now, so the count stops; one already nudged stays nudged.
      if (untimed !== undefined && untimed < 3) untimed = undefined
      return $.ui.status(`⏱ ClickUp answered ${res.status}${res.status === 401 ? ': check the token' : ''}`)
    }
    if (res === teams) return $.ui.status('⏱ ClickUp: this token sees no workspace')
    const now = toTimer(res.text)
    // Another task, or none: the old verdict says nothing about it.
    if (now?.id !== timer?.id) verdict = undefined
    timer = now
    // A timer ends the count, so the next stretch without one is nudged afresh.
    untimed = now ? undefined : (untimed ?? 0)
    await show($)
  } catch {
    // Offline or a bad body: keep the last line, the next poll tries again.
  }
}

export const register: Register = (on, options) => {
  token = String(options.apiToken)

  on('session.start', async ($, e, next) => {
    // A prompt like "still broken" names no work: the folder's name often does.
    folder = e.cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? ''
    await $.command.register({ name: 'timer', description: 'Stop the ClickUp timer, or start it on another task', argumentHint: 'stop | <task id or link>' })
    await $.command.register({ name: 'today', description: 'Show your latest ClickUp daily plan, the task you are timing marked' })
    // shortcut: the line is up to a minute behind ClickUp, poll faster or tick locally if that matters.
    poll ??= $.clock.every(60_000, () => void check($))
    void check($)
    return next(e)
  })

  on('command.run', { command: 'timer' }, async ($, e) => {
    const typed = e.args.trim()
    const isStop = typed.toLowerCase() === 'stop'
    if (!typed) return { text: 'Usage: /timer stop, or /timer <task id or ClickUp task link>' }
    try {
      if (workspaceId === undefined) await check($)
      if (workspaceId === undefined) return { text: 'ClickUp could not be reached: see the line under the prompt.' }
      const entries = `${API}/${encodeURIComponent(workspaceId)}/time_entries`
      const tid = toTaskId(typed)
      // An id with a dash is a custom one (DEV-123), which ClickUp only reads when told so.
      const res = isStop ? await ask($, `${entries}/stop`, {}) : await ask($, `${entries}/start${tid.includes('-') ? `?custom_task_ids=true&team_id=${encodeURIComponent(workspaceId)}` : ''}`, { tid })
      if (!res.ok) return { text: `ClickUp answered ${res.status}: ${res.text.slice(0, 200)}` }
      // The line is redrawn from ClickUp itself, so it shows what ClickUp took, not what was typed.
      await check($)
      return { text: timer ? `Timing ${timer.task}.` : 'No ClickUp timer running.' }
    } catch (error) {
      return { text: `ClickUp could not be reached (${error instanceof Error ? error.message : String(error)})` }
    }
  })

  on('command.run', { command: 'today' }, async $ => {
    try {
      // Asked afresh: the mark follows the timer, which the line may be a minute behind on.
      await check($)
      if (workspaceId === undefined) return { text: 'ClickUp could not be reached: see the line under the prompt.' }
      // Whose plans: asked once, without it a teammate's plan could be shown.
      const me = userId === undefined ? await ask($, 'https://api.clickup.com/api/v2/user') : undefined
      if (me?.ok) userId = toUserId(me.text)
      if (userId === undefined) return { text: `ClickUp did not say who this token belongs to (${me?.status})` }
      // The latest plan due by tonight: today's, or the last one made while today's is not written yet.
      const until = new Date(await $.clock.now()).setHours(23, 59, 59, 999)
      const res = await ask($, `${API}/${encodeURIComponent(workspaceId)}/task?statuses%5B%5D=daily%20plan&assignees%5B%5D=${userId}&include_closed=true&include_markdown_description=true&due_date_gt=${until - 7 * 86_400_000}&due_date_lt=${until}`)
      if (!res.ok) return { text: `ClickUp answered ${res.status}: ${res.text.slice(0, 200)}` }
      const plan = toPlan(res.text)
      return { text: plan ? planText(plan, timer?.taskId) : 'No task of yours in status "daily plan" is due in the last week.' }
    } catch (error) {
      return { text: `ClickUp could not be reached (${error instanceof Error ? error.message : String(error)})` }
    }
  })

  on('prompt.submit', ($, e, next) => {
    const judged = timer
    // A slash command, or a prompt the person did not type, says nothing about the work.
    if (!e.command && !e.isMeta) {
      // A lone "do that" means little: the judge reads the last three.
      prompts = [...prompts, e.text].slice(-3)
      // The line alone is easy to stop seeing: said once, on the third prompt of work nobody is timing.
      if (untimed !== undefined && ++untimed === 3) $.ui.toast('No ClickUp timer running: /timer <task id or link> starts one')
      // Unawaited: the prompt never waits on the judge, and with no timer nothing is spent.
      if (judged)
        void $.model
          .classify(judgeText(judged.task, folder, prompts), VERDICTS)
          .then(said => {
            // "cannot tell", or a timer that changed meanwhile, keeps the face as it was.
            if (timer?.id !== judged.id || said === undefined || said === VERDICTS[2]) return
            verdict = said === VERDICTS[1] ? 'off' : 'on'
            return show($)
          })
          .catch((error: unknown) => {
            // Said once: a judge that cannot run would otherwise look like a happy face.
            if (!hasToldFailure) $.ui.log(`clickup-timer: could not judge the prompt (${error instanceof Error ? error.message : String(error)})`)
            hasToldFailure = true
          })
    }
    return next(e)
  })
}
