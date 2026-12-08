import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { LoaderCircle, Trash2, Upload, UserRound, X } from 'lucide-react'
import { getErrorMessage } from '../lib/errors'

type Props = {
  avatarUrl: string | null
  displayName: string
  onClose: () => void
  onSave: (name: string, avatarFile: File | null, removeAvatar: boolean) => Promise<void>
}

export function ProfileModal({ avatarUrl, displayName, onClose, onSave }: Props) {
  const [name, setName] = useState(displayName)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [removeAvatar, setRemoveAvatar] = useState(false)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function chooseAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Choose an image smaller than 2 MB.')
      return
    }

    setError('')
    setPreviewFailed(false)
    setPreviewUrl(URL.createObjectURL(file))
    setAvatarFile(file)
    setRemoveAvatar(false)
  }

  function discardSelection() {
    setAvatarFile(null)
    setPreviewUrl(null)
    setPreviewFailed(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) {
      setError('Add a display name to continue.')
      return
    }

    setBusy(true)
    setError('')
    try {
      await onSave(name.trim(), avatarFile, removeAvatar)
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught, 'Could not update your profile.'))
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
          <div className="profile-avatar-control">
            <span className="avatar profile-avatar-preview">
              {(previewUrl || (!removeAvatar && avatarUrl)) && !previewFailed
                ? <img alt="Avatar preview" onError={() => setPreviewFailed(true)} src={previewUrl ?? avatarUrl ?? ''} />
                : <UserRound aria-hidden="true" size={25} />}
            </span>
            <div className="profile-avatar-buttons">
              <input
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                id="profile-avatar-input"
                onChange={chooseAvatar}
                type="file"
              />
              <label className="button button-secondary profile-upload-button" htmlFor="profile-avatar-input">
                <Upload size={15} /> {avatarFile ? 'Choose another image' : 'Upload an avatar'}
              </label>
              {avatarFile ? (
                <button className="text-button" onClick={discardSelection} type="button">Discard selection</button>
              ) : removeAvatar ? (
                <button className="text-button" onClick={() => setRemoveAvatar(false)} type="button">Undo remove</button>
              ) : avatarUrl ? (
                <button className="text-button profile-remove-avatar" onClick={() => setRemoveAvatar(true)} type="button">
                  <Trash2 size={13} /> Remove avatar
                </button>
              ) : null}
              <small>JPEG, PNG, or WebP · up to 2 MB</small>
            </div>
          </div>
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
