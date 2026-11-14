// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ModelActivity } from '../src/client/ModelActivity.js'
afterEach(cleanup)
it('shows exact last-used model, effort, pending change and task routes without expanding a panel', () => {
  render(<ModelActivity selection={{ lastUsed: { provider: 'bharatcode', model: 'deepseek-v4.1-flash', reasoningEffort: 'high' }, next: { provider: 'codex', model: 'gpt-6-luna' } }} todos={[
    { content: '[review] Review — reviewer · codex/gpt-6.1-sol · medium (assigned) (waiting)', status: 'pending' },
    { content: 'Ordinary checklist', status: 'pending' },
  ]} />)
  expect(screen.getByText('bharatcode/deepseek-v4.1-flash · high')).toBeTruthy()
  expect(screen.getByText(/Last request/)).toBeTruthy()
  expect(screen.getByText(/Next request: codex\/gpt-6-luna/)).toBeTruthy()
  expect(screen.getByText(/\[review\].*codex\/gpt-6.1-sol/)).toBeTruthy()
  expect(screen.queryByText('Ordinary checklist')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})
it('does not claim a configured model has made a request', () => {
  render(<ModelActivity selection={{ next: { provider: 'muse', model: 'muse-spark-1.3' } }} todos={[]} />)
  expect(screen.getByText('muse/muse-spark-1.3').parentElement?.textContent).toContain('Selected: muse/muse-spark-1.3')
  expect(screen.queryByText(/Last request/)).toBeNull()
})
