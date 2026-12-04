import { useState } from 'react'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import ThemeToggle from '../components/ThemeToggle.jsx'
import { useAuth } from '../context/useAuth.js'

function LoginPage() {
  const { signIn, signUp, authError } = useAuth()
  const [mode, setMode] = useState('signIn')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  const isSignUp = mode === 'signUp'

  const handleModeChange = (nextMode) => {
    setMode(nextMode)
    setMessage(null)
    setFieldErrors({})
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const errors = {}
    if (isSignUp && !fullName.trim()) errors.fullName = 'Enter your full name.'
    if (!email.trim()) errors.email = 'Enter your email address.'
    if (password.length < (isSignUp ? 6 : 1)) {
      errors.password = isSignUp
        ? 'Password must be at least 6 characters.'
        : 'Enter your password.'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setMessage(null)
      return
    }

    setFieldErrors({})
    setSubmitting(true)
    setMessage(null)

    try {
      if (isSignUp) {
        const data = await signUp(fullName.trim(), email.trim(), password)
        setMessage({
          type: 'success',
          text: data.session
            ? 'Your account is ready. You are now signed in.'
            : 'Your account was created. Check your email to confirm it before signing in.',
        })
      } else {
        await signIn(email.trim(), password)
      }
    } catch (error) {
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Unable to complete your request.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-indigo-100/70 px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4 sm:right-6 sm:top-6" />
      <section className="w-full max-w-md rounded-[2rem] border border-white/80 bg-white/95 p-6 shadow-2xl shadow-indigo-950/10 ring-1 ring-slate-200/70 backdrop-blur sm:p-9">
        <div className="mb-7 text-center">
          <div className="ystc-logo-frame mx-auto mb-5 flex h-16 w-[4.75rem] items-center justify-center overflow-hidden rounded-2xl border border-slate-200 p-1 shadow-md shadow-blue-950/10">
            <img src="/ystc-logo.png" alt="" aria-hidden="true" className="size-full object-contain" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            Young Scholars Tuition Center
          </h1>
          <p className="mt-2 text-sm font-medium text-slate-500">
            Attendance &amp; Fee Management Portal
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            {isSignUp ? 'Create a staff account to get started.' : 'Welcome back. Sign in to continue.'}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1">
          <button
            type="button"
            onClick={() => handleModeChange('signIn')}
            aria-pressed={!isSignUp}
            className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-indigo-600 ${
              !isSignUp ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('signUp')}
            aria-pressed={isSignUp}
            className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-indigo-600 ${
              isSignUp ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Create Staff Account
          </button>
        </div>

        {(authError || message) && (
          <div
            role={message?.type === 'error' || authError ? 'alert' : 'status'}
            className={`mb-5 rounded-xl border px-4 py-3 text-sm leading-5 ${
              message?.type === 'error' || authError
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {authError || message?.text}
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit}>
          {isSignUp && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">Full Name</span>
              <input
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value)
                  setFieldErrors((current) => ({ ...current, fullName: '' }))
                }}
                aria-invalid={Boolean(fieldErrors.fullName)}
                className={`w-full rounded-xl border bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:ring-4 ${
                  fieldErrors.fullName
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-100'
                }`}
                placeholder="Your full name"
              />
              {fieldErrors.fullName && (
                <span className="mt-1.5 block text-xs font-medium text-rose-600">
                  {fieldErrors.fullName}
                </span>
              )}
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setFieldErrors((current) => ({ ...current, email: '' }))
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              className={`w-full rounded-xl border bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:ring-4 ${
                fieldErrors.email
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                  : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-100'
              }`}
              placeholder="you@example.com"
            />
            {fieldErrors.email && (
              <span className="mt-1.5 block text-xs font-medium text-rose-600">
                {fieldErrors.email}
              </span>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Password</span>
            <span className="relative block">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                minLength={isSignUp ? 6 : undefined}
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setFieldErrors((current) => ({ ...current, password: '' }))
                }}
                aria-invalid={Boolean(fieldErrors.password)}
                className={`w-full rounded-xl border bg-white py-3 pl-3.5 pr-12 text-sm text-slate-900 outline-none transition focus:ring-4 ${
                  fieldErrors.password
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-100'
                }`}
                placeholder={isSignUp ? 'At least 6 characters' : 'Your password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-lg text-slate-400 transition hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </span>
            {fieldErrors.password && (
              <span className="mt-1.5 block text-xs font-medium text-rose-600">
                {fieldErrors.password}
              </span>
            )}
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200/70 transition hover:-translate-y-0.5 hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />}
            {submitting
              ? isSignUp
                ? 'Creating account…'
                : 'Signing in…'
              : isSignUp
                ? 'Create Staff Account'
                : 'Sign In'}
          </button>
        </form>
      </section>
    </main>
  )
}

export default LoginPage
