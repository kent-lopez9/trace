import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Logo } from '../components/Logo'
import { SAVE_FAILED } from '../copy'
import { useTrace } from '../data/DataProvider'
import { parsePesos } from '../domain/money'

export const NAME_LIMIT = 30

/** On iPhone and iPad the home screen app doesn't share data with Safari. */
function shouldInstallFirst(): boolean {
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // iPads present themselves as Macs, but Macs have no touch screen.
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  return apple && !window.matchMedia('(display-mode: standalone)').matches
}

export function Welcome() {
  const { setBudget, updateProfile } = useTrace()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [budget, setBudgetText] = useState('')
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)

  // Tells screen readers that the step changed.
  useEffect(() => {
    if (step > 0) heading.current?.focus()
  }, [step])

  const finish = (withBudget: boolean) => {
    if (withBudget) {
      const amount = parsePesos(budget)
      if (amount === null) return setError('Enter an amount above zero, or skip for now.')
      if (!setBudget(amount)) return setError(SAVE_FAILED)
    }
    if (!updateProfile({ name: name.trim(), onboarded: true })) setError(SAVE_FAILED)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (step < 2) setStep(step + 1)
    else finish(true)
  }

  const skip = () => {
    if (step === 1) {
      setName('')
      setStep(2)
    } else finish(false)
  }

  return (
    <main className="welcome">
      <form className="welcome-inner" onSubmit={submit} noValidate>
        <Logo size={56} />
        <h1 ref={heading} tabIndex={-1}>
          {['Yours and ours, traced', 'What should we call you?', 'Set your monthly budget'][step]}
        </h1>
        {step === 0 && (
          <>
            <p>
              Set a monthly budget, add what you spend, split bills with friends, and see where you
              stand.
            </p>
            {shouldInstallFirst() && (
              <p className="install-note">
                Add Trace to your home screen first: tap Share, then Add to Home Screen. The app
                there keeps its own data.
              </p>
            )}
            <svg className="ring" viewBox="0 0 220 220" aria-hidden="true">
              <circle cx="110" cy="110" r="82" stroke="#2a5c47" />
              <circle
                cx="110"
                cy="110"
                r="82"
                stroke="#bfddb5"
                strokeLinecap="round"
                strokeDasharray="299 516"
                transform="rotate(-90 110 110)"
              />
              <text x="110" y="132">
                ₱
              </text>
            </svg>
          </>
        )}
        {step === 1 && (
          <>
            <p>Trace uses your name in the greeting. It stays on this phone.</p>
            <input
              className="text-input"
              aria-label="Your name"
              autoComplete="given-name"
              maxLength={NAME_LIMIT}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </>
        )}
        {step === 2 && (
          <>
            <p>How much do you want to spend each month? You can change it any time.</p>
            <input
              className="text-input"
              aria-label="Monthly budget in pesos"
              aria-describedby="welcome-error"
              inputMode="decimal"
              autoComplete="off"
              placeholder="₱0"
              value={budget}
              onChange={(e) => {
                setBudgetText(e.target.value)
                setError('')
              }}
            />
          </>
        )}
        <p className="error" id="welcome-error" aria-live="polite">
          {error}
        </p>
        <div className="welcome-end">
          <button type="submit" className="button light">
            {['Get started', 'Continue', 'Start using Trace'][step]}
          </button>
          {step > 0 && (
            <button type="button" className="text-button" onClick={skip}>
              Skip for now
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
