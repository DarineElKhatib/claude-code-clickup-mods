import { describe, expect, test } from 'claude-code/testing'

import { judgeText, statusText, toTimer, toWorkspaceId } from '../hooks/timer'

const START = 1_700_000_000_000

describe('clickup-timer', () => {
  test('reads the running entry, or none', async () => {
    expect(toTimer(JSON.stringify({ data: { start: String(START), duration: -5, task: { id: 'a1', name: 'Fix login' } } }))).toEqual({ task: 'Fix login', start: START })
    expect(toTimer(JSON.stringify({ data: { start: String(START), task: null, description: 'standup' } }))).toEqual({ task: 'standup', start: START })
    expect(toTimer(JSON.stringify({ data: null }))).toBe(null)
    expect(toTimer('{}')).toBe(null)
  })

  test('the line names the task and the time on it', async () => {
    const timer = { task: 'Fix login', start: START }
    expect(statusText(timer, START + 59_000)).toBe('(｡•_•｡) Fix login · 0h 00m')
    expect(statusText(timer, START + 83 * 60_000)).toBe('(｡•_•｡) Fix login · 1h 23m')
    expect(statusText(timer, START + 83 * 60_000, 'on')).toBe('(｡◕‿◕｡) Fix login · 1h 23m')
    // A clock behind ClickUp's never shows a negative time.
    expect(statusText(timer, START - 5_000)).toBe('(｡•_•｡) Fix login · 0h 00m')
    expect(statusText(null, START)).toBe('⏱ no ClickUp timer running')
    expect(statusText(timer, START + 83 * 60_000, 'off')).toBe('(｡•́︿•̀｡) Fix login · 1h 23m · is this what you are working on?')
    // Eight hours on one timer reads as forgotten, whatever the judge said.
    expect(statusText(timer, START + 8 * 60 * 60_000 - 1)).toBe('(｡•_•｡) Fix login · 7h 59m')
    expect(statusText(timer, START + 8 * 60 * 60_000, 'on')).toBe('(｡•́︿•̀｡) Fix login · 8h 00m · did you forget to stop it?')
    // No timer, nothing to be off.
    expect(statusText(null, START, 'off')).toBe('⏱ no ClickUp timer running')
  })

  test('the judge reads the task and the latest prompts, cut short', async () => {
    expect(judgeText('Fix login', 'shop-api', ['a', 'x'.repeat(600)])).toBe(`Timed task: "Fix login"\nProject folder the person is working in: "shop-api"\nWhat the person asked their coding assistant, latest last:\n- a\n- ${'x'.repeat(500)}`)
  })

  test('the workspace is the first one the token sees', async () => {
    expect(toWorkspaceId(JSON.stringify({ teams: [{ id: '42', name: 'Mine' }, { id: '7' }] }))).toBe('42')
    expect(toWorkspaceId(JSON.stringify({ teams: [] }))).toBe(undefined)
  })

  test(
    'a session start asks ClickUp with the token and shows the answer',
    { options: { apiToken: 'pk_test' } },
    async ($, on) => {
      const asked: { url: string; token?: string }[] = []
      const shown: (string | undefined)[] = []
      const judged: string[] = []
      // The check and the judge run unawaited: the test waits for the line each ends with.
      let done = () => {}
      const line = () => new Promise<void>(resolve => (done = resolve))
      let settled = line()
      on('prompt.submit', (_, e) => ({ text: e.text }))
      on('model.classify', (_, e) => {
        judged.push(e.text)
        // The fake judge goes by the latest prompt alone.
        return { value: e.text.split('\n').at(-1)?.includes('cat') ? 'on something else' : 'on the timed task' }
      })
      on('session.start', (_, e) => ({ cwd: e.cwd }))
      // A refused period ends the interval: only the check at the start runs.
      on('clock.every', () => ({ deny: 'no polling in this test' }))
      on('clock.now', () => ({ value: START + 83 * 60_000 }))
      on('http.fetch', (_, e) => {
        asked.push({ url: e.url, token: e.init?.headers?.Authorization })
        const body = e.url.endsWith('/team') ? { teams: [{ id: '42' }] } : { data: { start: String(START), task: { name: 'Fix login' } } }
        return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(body) } }
      })
      on('ui.status', (_, e) => {
        shown.push(e.text)
        done()
        return { value: undefined }
      })

      await $.session.start({ cwd: '/work/shop-api', surface: 'terminal', isInteractive: true })
      await settled

      expect(asked).toEqual([
        { url: 'https://api.clickup.com/api/v2/team', token: 'pk_test' },
        { url: 'https://api.clickup.com/api/v2/team/42/time_entries/current', token: 'pk_test' },
      ])
      // Nothing judged yet: the neutral face.
      expect(shown).toEqual(['(｡•_•｡) Fix login · 1h 23m'])

      const typed = { wait: false, origin: { kind: 'composer' } } as const
      settled = line()
      await $.prompt.submit({ ...typed, text: 'draw the cat a hat' })
      await settled
      expect(shown[1]).toBe('(｡•́︿•̀｡) Fix login · 1h 23m · is this what you are working on?')

      settled = line()
      await $.prompt.submit({ ...typed, text: '/reload-plugins', command: { name: 'reload-plugins', args: '' } })
      await $.prompt.submit({ ...typed, text: 'the login redirect loops' })
      await settled
      expect(shown[2]).toBe('(｡◕‿◕｡) Fix login · 1h 23m')
      // The slash command was not judged, and is not among the prompts the judge read.
      expect(judged.length).toBe(2)
      expect(judged[1]).toContain('"shop-api"')
      expect(judged[1]).not.toContain('reload')
    },
  )
})
