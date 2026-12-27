import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { App } from './App'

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
