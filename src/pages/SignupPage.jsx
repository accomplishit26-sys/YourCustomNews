import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { signup } from '../lib/api.js'

export function SignupPage() {
  const navigate = useNavigate()
  const { setSession } = useAuth()
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
  })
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
      const session = await signup(form)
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
        <h1>Create your account.</h1>
        <p className="supporting-copy">
          New users are saved in Postgres with hashed passwords, then sent to
          their own home screen.
        </p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <p className="auth-label">Sign Up</p>
          <h2>Start your account</h2>
          <p className="auth-copy">
            This is the first step toward a real personalized onboarding flow.
          </p>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>Name</span>
              <input
                autoComplete="name"
                name="name"
                onChange={updateField}
                required
                type="text"
                value={form.name}
              />
            </label>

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
                autoComplete="new-password"
                minLength="8"
                name="password"
                onChange={updateField}
                required
                type="password"
                value={form.password}
              />
            </label>

            {error ? <p className="form-error">{error}</p> : null}

            <button className="primary-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <p className="switch-copy">
            Already have an account? <Link to="/login">Log in</Link>
          </p>
        </div>
      </section>
    </main>
  )
}
