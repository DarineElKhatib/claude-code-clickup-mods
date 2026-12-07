/** The running time entry: its id, its task's name and id, and when it started, ms since the epoch. */
export type Timer = { id: string; task: string; start: number; taskId?: string }

/** Reads ClickUp's "current time entry" response body; null when no timer runs. */
export const toTimer = (body: string): Timer | null => {
  const data = (JSON.parse(body) as { data?: { id?: string; start?: string | number; task?: { id?: string; name?: string } | null; description?: string } | null }).data
  const start = Number(data?.start)
  if (!data || !Number.isFinite(start)) return null
  // A timer can run with no task attached: fall back to its description.
  return { id: String(data.id), task: data.task?.name || data.description || 'no task', start, taskId: data.task?.id }
}

/** What the judge last said of the prompts: on the timed task, off it, or nothing yet. */
export type Verdict = 'on' | 'off' | undefined

export const statusText = (timer: Timer | null, now: number, verdict?: Verdict): string => {
  if (!timer) return '⏱ no ClickUp timer running'
  const minutes = Math.max(0, Math.floor((now - timer.start) / 60_000))
  const line = `${timer.task} · ${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
  // Past a working day the timer was more likely forgotten than worked: that outranks the judge.
  if (minutes >= 8 * 60) return `(｡•́︿•̀｡) ${line} · did you forget to stop it?`
  if (verdict === 'off') return `(｡•́︿•̀｡) ${line} · is this what you are working on?`
  return `${verdict === 'on' ? '(｡◕‿◕｡)' : '(｡•_•｡)'} ${line}`
}

/** The judge's answers: a happy face, a sad one, and the face left as it was. */
export const VERDICTS = ['on the timed task', 'on something else', 'cannot tell'] as const

/** What the judge reads: the timed task, the folder worked in and the person's latest prompts, each cut short. */
export const judgeText = (task: string, folder: string, prompts: readonly string[]): string =>
  `Timed task: "${task}"\nProject folder the person is working in: "${folder}"\nWhat the person asked their coding assistant, latest last:\n${prompts.map(p => `- ${p.slice(0, 500)}`).join('\n')}`

/** The task `/timer <task>` names: an id as typed, or the last part of a ClickUp task link. */
export const toTaskId = (typed: string): string => typed.split(/[?#]/)[0]?.split('/').filter(Boolean).at(-1) ?? ''

/** Reads ClickUp's "workspaces" response body. */
// shortcut: takes the first workspace the token sees, add a workspace option if you track time in several.
export const toWorkspaceId = (body: string): string | undefined => (JSON.parse(body) as { teams?: { id?: string }[] }).teams?.[0]?.id
