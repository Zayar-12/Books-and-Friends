import { useState, type FormEvent } from 'react'
import { LoaderCircle, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

export function PasswordRecoveryModal({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmPassword) {
      setError('Those passwords do not match.')
      return
    }
    if (!supabase) {
      setError('Supabase is not configured.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update your password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <section aria-labelledby="password-recovery-title" aria-modal="true" className="modal-card profile-dialog" role="dialog">
        <div className="modal-heading">
          <div><span className="eyebrow">ACCOUNT RECOVERY</span><h2 id="password-recovery-title">Choose a new password.</h2><p>Use at least eight characters.</p></div>
          <button aria-label="Close dialog" className="icon-button" onClick={onClose} type="button"><X size={19} /></button>
        </div>
        <form className="create-form" onSubmit={submit}>
          <label className="field">
            <span>New password</span>
            <input autoComplete="new-password" minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
          </label>
          <label className="field">
            <span>Confirm password</span>
            <input autoComplete="new-password" minLength={8} onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} />
          </label>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <div className="modal-actions profile-actions">
            <span />
            <button className="button button-primary" disabled={busy} type="submit">{busy ? <LoaderCircle className="spin" size={17} /> : null} Save password</button>
          </div>
        </form>
      </section>
    </div>
  )
}
