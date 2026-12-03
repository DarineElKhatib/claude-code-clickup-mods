import type { EngineInterface, Register } from 'claude-code'

import { judgeText, statusText, toTimer, toWorkspaceId, VERDICTS } from './timer'
import type { Timer, Verdict } from './timer'

const API = 'https://api.clickup.com/api/v2/team'

let poll: { cancel: () => void } | null = null
let workspaceId: string | undefined
let timer: Timer | null = null
let verdict: Verdict
let prompts: string[] = []
let folder = ''
let hasToldFailure = false

const show = async ($: EngineInterface) => $.ui.status(statusText(timer, await $.clock.now(), verdict))

export const register: Register = (on, options) => {
  on('session.start', async ($, e, next) => {
    // A prompt like "still broken" names no work: the folder's name often does.
    folder = e.cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? ''
    const get = (url: string) => $.http.fetch(url, { headers: { Authorization: String(options.apiToken) } })
    const check = async () => {
      try {
        // Looked up once: a failure leaves it unset, so the next poll asks again.
        const teams = workspaceId === undefined ? await get(API) : undefined
        if (teams?.ok) workspaceId = toWorkspaceId(teams.text)
        const res = teams && workspaceId === undefined ? teams : await get(`${API}/${encodeURIComponent(String(workspaceId))}/time_entries/current`)
        if (!res.ok) return $.ui.status(`⏱ ClickUp answered ${res.status}: check the token`)
        if (res === teams) return $.ui.status('⏱ ClickUp: this token sees no workspace')
        const now = toTimer(res.text)
        // Another task, or none: the old verdict says nothing about it.
        if (now?.task !== timer?.task) verdict = undefined
        timer = now
        await show($)
      } catch {
        // Offline or a bad body: keep the last line, the next poll tries again.
      }
    }
    // shortcut: the line is up to a minute behind ClickUp, poll faster or tick locally if that matters.
    poll ??= $.clock.every(60_000, () => void check())
    void check()
    return next(e)
  })

  on('prompt.submit', ($, e, next) => {
    const judged = timer
    // A slash command, or a prompt the person did not type, says nothing about the work.
    if (!e.command && !e.isMeta) {
      // A lone "do that" means little: the judge reads the last three.
      prompts = [...prompts, e.text].slice(-3)
      // Unawaited: the prompt never waits on the judge, and with no timer nothing is spent.
      if (judged)
        void $.model
          .classify(judgeText(judged.task, folder, prompts), VERDICTS)
          .then(said => {
            // "cannot tell", or a timer that changed meanwhile, keeps the face as it was.
            if (timer?.task !== judged.task || said === undefined || said === VERDICTS[2]) return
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
