import { useState, type FormEvent } from 'react'
import { BookOpen, LoaderCircle, Sparkles } from 'lucide-react'
import { supabase } from '../lib/supabase'

export function AuthScreen() {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError('')
    setMessage('')

    try {
      if (mode === 'sign-up') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        })
        if (signUpError) throw signUpError
        if (!data.session) {
          setMessage('Check your email to confirm your account, then come back to sign in.')
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (signInError) throw signInError
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function sendPasswordReset() {
    if (!supabase || !email.trim()) {
      setError('Enter your email address first.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim())
      if (resetError) throw resetError
      setMessage('If an account exists for that email, a password reset link is on its way.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send the reset email.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <a className="brand brand-light" href="/" aria-label="Books & Friends home">
          <span className="brand-mark"><BookOpen size={20} strokeWidth={2.2} /></span>
          <span>books<span className="brand-amp">&</span>friends</span>
        </a>
        <div className="auth-story-copy">
          <span className="eyebrow eyebrow-light"><Sparkles size={14} /> A little more together</span>
          <h1>Good books make<br />great company.</h1>
          <p>Find your people, turn the page together, and make room for a really good conversation.</p>
        </div>
        <div className="auth-book-stack" aria-hidden="true">
          <div className="auth-book auth-book-one"><span>THE ART OF<br />SLOW READING</span></div>
          <div className="auth-book auth-book-two"><span>GROWING<br />TOGETHER</span></div>
          <div className="auth-book auth-book-three"><BookOpen size={30} /></div>
          <div className="auth-spark auth-spark-one">✳</div>
          <div className="auth-spark auth-spark-two">✦</div>
        </div>
        <p className="auth-story-note">Your next favorite chapter starts here.</p>
      </section>

      <section className="auth-form-side">
        <div className="auth-form-wrap">
          <div className="auth-form-heading">
            <span className="eyebrow">{mode === 'sign-in' ? 'WELCOME BACK' : 'YOUR READING CIRCLE'}</span>
            <h2>{mode === 'sign-in' ? 'Pick up where you left off.' : 'Let’s get you started.'}</h2>
            <p>{mode === 'sign-in' ? 'Sign in to find your next reading session.' : 'Create an account and find your people.'}</p>
          </div>

          <form className="auth-form" onSubmit={submit}>
            {mode === 'sign-up' && (
              <label className="field">
                <span>Your name</span>
                <input
                  autoComplete="name"
                  maxLength={60}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="What should we call you?"
                  required
                  value={displayName}
                />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input
                autoComplete="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                minLength={8}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                required
                type="password"
                value={password}
              />
            </label>
            {mode === 'sign-in' && (
              <button className="text-button forgot-link" onClick={sendPasswordReset} type="button">
                Forgot password?
              </button>
            )}
            {error && <p className="form-message form-message-error" role="alert">{error}</p>}
            {message && <p className="form-message form-message-success" role="status">{message}</p>}
            <button className="button button-primary auth-submit" disabled={busy} type="submit">
              {busy ? <LoaderCircle className="spin" size={18} /> : null}
              {mode === 'sign-in' ? 'Sign in' : 'Create my account'}
            </button>
          </form>

          <p className="auth-switch">
            {mode === 'sign-in' ? 'New around here?' : 'Already part of the club?'}
            {' '}
            <button
              className="text-button"
              onClick={() => {
                setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
                setError('')
                setMessage('')
              }}
              type="button"
            >
              {mode === 'sign-in' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
          <p className="auth-terms">By continuing, you agree to keep this a kind and thoughtful place for readers.</p>
        </div>
      </section>
    </main>
  )
}
