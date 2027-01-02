import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { App } from '../App'
import { loadData } from '../data/storage'
import { monthOf, toDateKey } from '../domain/dates'

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const stored = () => {
  const result = loadData()
  return result.ok ? result.data : null
}

test('asks for a name and a budget, then opens Home', async () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Yours and ours, traced' })).toBeInTheDocument()
  expect(screen.getByText(/split bills with friends/)).toBeInTheDocument()
  await click('Get started')
  expect(screen.getByRole('heading', { name: 'What should we call you?' })).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Your name'), '  Alex ')
  await click('Continue')
  expect(screen.getByRole('heading', { name: 'Set your monthly budget' })).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Monthly budget in pesos'), '20,000{Enter}')
  expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument()
  expect(stored()).toMatchObject({
    name: 'Alex',
    onboarded: true,
    budgets: { [monthOf(toDateKey(new Date()))]: 2000000 },
  })
})

test('name and budget can both be skipped', async () => {
  render(<App />)
  await click('Get started')
  await click('Skip for now')
  await click('Skip for now')
  expect(screen.getByRole('button', { name: 'Set my budget' })).toBeInTheDocument()
  expect(stored()).toMatchObject({ name: '', onboarded: true, budgets: {} })
})

test('an unusable budget explains what to do', async () => {
  render(<App />)
  await click('Get started')
  await click('Skip for now')
  await click('Start using Trace')
  expect(screen.getByText('Enter an amount above zero, or skip for now.')).toBeInTheDocument()
  expect(stored()).toMatchObject({ onboarded: false })
})

test('in Safari on iPhone, says to install before starting', () => {
  const agent = vi.spyOn(navigator, 'userAgent', 'get')
  const advice = /Add Trace to your home screen first/
  agent.mockReturnValue('Mozilla/5.0 (Linux; Android 16) Chrome/140')
  const { unmount } = render(<App />)
  expect(screen.queryByText(advice)).not.toBeInTheDocument()
  unmount()
  agent.mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari')
  const safari = render(<App />)
  expect(screen.getByText(advice)).toBeInTheDocument()
  safari.unmount()
  window.matchMedia = ((query: string) => ({
    matches: query === '(display-mode: standalone)',
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
  render(<App />)
  expect(screen.queryByText(advice)).not.toBeInTheDocument()
})
