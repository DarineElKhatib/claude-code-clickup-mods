import { describe, expect, test } from 'claude-code/testing'

import { planText, toPlan, toUserId } from '../hooks/plan'

const TEXT = [
  '09:30 - 10:15: Check runs (Check runs ([https://app.clickup.com/t/a1](https://app.clickup.com/t/a1))): Check why forecasting does so many runs',
  '13:00 - 13:30: Lunch',
  '13:30 - 14:15: Graph API (Graph API ([https://app.clickup.com/t/a2](https://app.clickup.com/t/a2))): Step 5: parsed\\_payload',
  'Fallback, in order:',
  '*   Charts (Charts ([https://app.clickup.com/t/a3](https://app.clickup.com/t/a3)))',
  '*   Deploy (Deploy ([https://app.clickup.com/t/a4](https://app.clickup.com/t/a4))): Deployment and validation',
  '*   B (B ([https://app.clickup.com/t/a5](https://app.clickup.com/t/a5))): Bee',
  '*   C (C ([https://app.clickup.com/t/a6](https://app.clickup.com/t/a6))): Sea',
].join('\n')

describe('daily plan', () => {
  test('the plan is the task due latest', async () => {
    const body = JSON.stringify({
      tasks: [
        { name: 'old', url: 'u1', due_date: '100', markdown_description: 'x' },
        { name: 'new', url: 'u2', due_date: '200', description: 'y' },
      ],
    })
    expect(toPlan(body)).toEqual({ name: 'new', url: 'u2', text: 'y' })
    expect(toPlan('{"tasks":[]}')).toBe(undefined)
    expect(toUserId('{"user":{"id":7}}')).toBe(7)
    expect(toUserId('{}')).toBe(undefined)
  })

  test('blocks are cut to what to do, the timed task marked', async () => {
    expect(planText({ name: 'Plan', url: 'u', text: TEXT }, 'a1')).toBe(
      ['Plan · u', '▶ 09:30 - 10:15  Check why forecasting does so many runs [a1]', '· 13:00 - 13:30  Lunch', '· 13:30 - 14:15  Step 5: parsed_payload [a2]', 'Fallback: Charts [a3]; Deployment and validation [a4]; Bee [a5] (+1 more)'].join('\n'),
    )
    // No timer, or one on a task the plan does not link: nothing is marked.
    expect(planText({ name: 'Plan', url: 'u', text: TEXT })).not.toContain('▶')
    expect(planText({ name: 'Plan', url: 'u', text: TEXT }, 'a')).not.toContain('▶')
    // A timed fallback task is named even when the short list cuts it.
    expect(planText({ name: 'Plan', url: 'u', text: TEXT }, 'a6').split('\n').slice(-2)).toEqual(['▶ Fallback: Sea [a6]', 'Fallback: Charts [a3]; Deployment and validation [a4]; Bee [a5] (+1 more)'])
    expect(planText({ name: 'Plan', url: 'u', text: 'just notes' }, 'a1')).toBe('Plan · u\njust notes')
  })
})
