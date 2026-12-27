import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { App } from './App'
import { saveData } from './data/storage'
import { appData } from './test-data'

beforeEach(() => void saveData(appData()))

test('the bottom bar offers every screen and starts on Home', () => {
  render(<App />)
  for (const name of ['Home', 'History', 'Add expense', 'Insights', 'Settings']) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument()
  }
  expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
})

test('a tab opens its screen, and Back returns to the previous one', async () => {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'History' }))
  expect(location.hash).toBe('#/history')
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'History' })).toHaveAttribute('aria-current', 'page'),
  )
  history.back()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page'),
  )
})

test.each(['home', 'history', 'insights', 'settings'])('the logo sits in the header of %s', (route) => {
  history.replaceState(null, '', `#/${route}`)
  render(<App />)
  expect(screen.getByRole('banner').querySelector('.logo')).toBeInTheDocument()
})
