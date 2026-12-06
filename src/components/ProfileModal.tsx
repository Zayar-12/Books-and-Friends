import { useState, type FormEvent } from 'react'
import { LoaderCircle, X } from 'lucide-react'

type Props = {
  displayName: string
  onClose: () => void
  onSave: (name: string) => Promise<boolean>
}

export function ProfileModal({ displayName, onClose, onSave }: Props) {
  const [name, setName] = useState(displayName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) {
      setError('Add a display name to continue.')
      return
    }

    setBusy(true)
    setError('')
    try {
      if (await onSave(name.trim())) onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update your profile.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-labelledby="profile-title" aria-modal="true" className="modal-card profile-dialog" role="dialog">
        <div className="modal-heading">
          <div><span className="eyebrow">YOUR READER PROFILE</span><h2 id="profile-title">A name for your shelf.</h2><p>Your display name is visible to other members.</p></div>
          <button aria-label="Close dialog" className="icon-button" onClick={onClose} type="button"><X size={19} /></button>
        </div>
        <form className="create-form" onSubmit={submit}>
          <label className="field">
            <span>Display name</span>
            <input autoComplete="nickname" maxLength={60} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <div className="modal-actions profile-actions">
            <span className="modal-footnote">Email address stays private.</span>
            <button className="button button-primary" disabled={busy || !name.trim()} type="submit">
              {busy ? <LoaderCircle className="spin" size={17} /> : null} Save profile
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
