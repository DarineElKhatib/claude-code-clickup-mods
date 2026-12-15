/** A daily plan task: its name, its link and its description. */
export type Plan = { name: string; url: string; text: string }

/** Reads ClickUp's "filtered tasks" response body: the task due latest, undefined when there is none. */
export const toPlan = (body: string): Plan | undefined => {
  const tasks = (JSON.parse(body) as { tasks?: { name?: string; url?: string; due_date?: string | null; markdown_description?: string; description?: string }[] }).tasks ?? []
  const task = [...tasks].sort((a, b) => Number(b.due_date) - Number(a.due_date))[0]
  return task && { name: task.name ?? '', url: task.url ?? '', text: task.markdown_description ?? task.description ?? '' }
}

/** Reads ClickUp's "authorized user" response body. */
export const toUserId = (body: string): number | undefined => (JSON.parse(body) as { user?: { id?: number } }).user?.id

// "Name (Name ([link](link))): what to do" keeps what to do, or the name when nothing follows it.
const brief = (entry: string): string => (entry.includes(')): ') ? entry.slice(entry.lastIndexOf(')): ') + 4) : (entry.split(' (')[0] ?? '')).replace(/\\(.)/g, '$1')

// The entry with the id of the task it links, which is what `/timer` takes: "what to do [86abc123]".
const withId = (text: string, line: string): string => {
  const id = /\/t\/([^\s\])]+)/.exec(line)?.[1]?.split('/').at(-1)
  return id ? `${text} [${id}]` : text
}

/** The plan as lines: each timed block, then the first fallback tasks, each with its task's id, the entry that links the task `tracked` (its id) marked. */
export const planText = (plan: Plan, tracked?: string): string => {
  // A link is written "[url](url)" in markdown and "(url)" in plain text.
  const isTracked = (line: string) => !!tracked && (line.includes(`/t/${tracked}]`) || line.includes(`/t/${tracked})`))
  const lines = plan.text.split('\n')
  const blocks = lines.flatMap(line => {
    const [, from, to, entry] = /^(\d\d:\d\d) - (\d\d:\d\d): (.*)$/.exec(line) ?? []
    return from && to && entry ? [`${isTracked(line) ? '▶' : '·'} ${from} - ${to}  ${withId(brief(entry), line)}`] : []
  })
  const bullets = lines.filter(line => /^\*\s+/.test(line))
  const fallback = bullets.map(line => withId(brief(line.replace(/^\*\s+/, '')), line))
  const at = bullets.findIndex(isTracked)
  // A plan not written as "HH:MM - HH:MM: ..." lines is shown as it is.
  if (!blocks.length) return `${plan.name} · ${plan.url}\n${plan.text}`
  const rest = fallback.length > 3 ? ` (+${fallback.length - 3} more)` : ''
  return [`${plan.name} · ${plan.url}`, ...blocks, ...(at >= 0 ? [`▶ Fallback: ${fallback[at]}`] : []), ...(fallback.length ? [`Fallback: ${fallback.slice(0, 3).join('; ')}${rest}`] : [])].join('\n')
}
