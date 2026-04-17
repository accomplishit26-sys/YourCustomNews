import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { login } from '../lib/api.js'

export function LoginPage() {
  const navigate = useNavigate()
  const { setSession } = useAuth()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const updateField = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      const session = await login(form)
      setSession(session)
      navigate('/home')
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-layout">
      <section className="marketing-panel">
        <p className="eyebrow">AI News Prototype</p>
        <h1>Log in to your personal front page.</h1>
        <p className="supporting-copy">
          This is now a real auth screen with its own route. It talks to the
          backend instead of faking a sign-in inside the page.
        </p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <p className="auth-label">Login</p>
          <h2>Welcome back</h2>
          <p className="auth-copy">Sign in with the account stored in Postgres.</p>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>Email</span>
              <input
                autoComplete="email"
                name="email"
                onChange={updateField}
                required
                type="email"
                value={form.email}
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                autoComplete="current-password"
                name="password"
                onChange={updateField}
                required
                type="password"
                value={form.password}
              />
            </label>

            {error ? <p className="form-error">{error}</p> : null}

            <button className="primary-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Logging in...' : 'Log in'}
            </button>
          </form>

          <p className="switch-copy">
            Need an account? <Link to="/signup">Create one</Link>
          </p>
        </div>
      </section>
    </main>
  )
}
