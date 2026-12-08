import { useState, type FormEvent } from 'react'
import { BookOpen, LoaderCircle, X } from 'lucide-react'
import { createSession } from '../lib/data'
import { getErrorMessage } from '../lib/errors'

type Props = {
  onClose: () => void
  onCreated: (sessionId: string) => Promise<void>
}

export function CreateSessionModal({ onClose, onCreated }: Props) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [description, setDescription] = useState('')
  const [chapterText, setChapterText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const chapters = chapterText.split(/\r?\n/).map((chapter) => chapter.trim()).filter(Boolean)
    if (chapters.length === 0) {
      setError('Add at least one chapter, with each chapter on its own line.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const sessionId = await createSession({ title: title.trim(), author: author.trim(), description, chapters })
      if (!sessionId) throw new Error('The session was created, but its ID was not returned.')
      await onCreated(sessionId)
    } catch (caught) {
      const message = getErrorMessage(caught, 'Could not create the reading session.')
      if (message.includes('create_reading_session') && message.toLowerCase().includes('schema cache')) {
        setError(
          "Supabase cannot find the session-creation function. Apply the initial database migration if needed, then run `NOTIFY pgrst, 'reload schema';` in the SQL Editor.",
        )
      } else {
        setError(message)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-labelledby="create-session-title" aria-modal="true" className="modal-card" role="dialog">
        <div className="modal-heading">
          <div>
            <span className="eyebrow">START A READING CIRCLE</span>
            <h2 id="create-session-title">A book is better together.</h2>
            <p>One book, one shared list of chapters, and plenty to talk about.</p>
          </div>
          <button aria-label="Close dialog" className="icon-button" onClick={onClose} type="button">
            <X size={19} />
          </button>
        </div>
        <form className="create-form" onSubmit={submit}>
          <div className="form-two-columns">
            <label className="field">
              <span>Book title</span>
              <input maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="The book you can’t stop thinking about" required value={title} />
            </label>
            <label className="field">
              <span>Author</span>
              <input maxLength={120} onChange={(event) => setAuthor(event.target.value)} placeholder="Who wrote it?" required value={author} />
            </label>
          </div>
          <label className="field">
            <span>Chapters <small>one per line, in reading order</small></span>
            <textarea
              onChange={(event) => setChapterText(event.target.value)}
              placeholder={'Chapter 1\nChapter 2\nChapter 3'}
              required
              rows={5}
              value={chapterText}
            />
          </label>
          <label className="field">
            <span>Note for your readers <small>optional</small></span>
            <textarea
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What made you choose this book?"
              rows={3}
              value={description}
            />
          </label>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <span className="modal-footnote"><BookOpen size={15} /> Your session will be public.</span>
            <button className="button button-primary" disabled={busy} type="submit">
              {busy ? <LoaderCircle className="spin" size={17} /> : null}
              Create session
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
