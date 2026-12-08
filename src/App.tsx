import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  BookMarked,
  Check,
  ChevronRight,
  Clock3,
  Flag,
  Heart,
  LoaderCircle,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { AuthScreen } from './components/AuthScreen'
import { CreateSessionModal } from './components/CreateSessionModal'
import { PasswordRecoveryModal } from './components/PasswordRecoveryModal'
import { ProfileModal } from './components/ProfileModal'
import {
  createComment,
  deleteComment,
  getSessionDetail,
  getSessionSummaries,
  joinSession,
  leaveSession,
  reportContent,
  toggleReaction,
  updateComment,
  updateProfile,
  updateProgress,
  type SessionComment,
  type SessionDetail,
  type SessionSummary,
} from './lib/data'
import { getErrorMessage } from './lib/errors'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import './App.css'

type View = 'discover' | 'my-reading'

function messageFrom(error: unknown, fallback = 'Something went wrong. Please try again.') {
  const message = getErrorMessage(error, fallback)
  if (message.includes('Could not find the table') || message.includes('does not exist') || message.includes('Could not find the function')) {
    return 'The Books & Friends database may not be set up yet. Apply the migration in web/supabase/migrations, then refresh.'
  }
  return message
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'R'
}

function Avatar({ name, url, className = '' }: { name: string; url: string | null; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  return (
    <span aria-hidden="true" className={`avatar ${className}`}>
      {url && failedUrl !== url
        ? <img alt="" onError={() => setFailedUrl(url)} src={url} />
        : initials(name)}
    </span>
  )
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? 'brand-compact' : ''}`} href="/" aria-label="Books and Friends">
      <span className="brand-mark"><BookOpen size={19} strokeWidth={2.2} /></span>
      <span>books<span className="brand-amp">&</span>friends</span>
    </a>
  )
}

function SetupScreen() {
  return (
    <main className="setup-page">
      <div className="setup-card">
        <Brand />
        <span className="eyebrow">ONE QUICK SETUP STEP</span>
        <h1>Connect your reading corner.</h1>
        <p>Add your Supabase project URL and publishable key to <code>web/.env.local</code>, then restart the Vite server.</p>
        <pre>{'VITE_SUPABASE_URL=https://your-project.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key'}</pre>
        <p className="setup-footnote">Then apply <code>web/supabase/migrations/202612060001_initial_schema.sql</code> in your Supabase SQL Editor.</p>
      </div>
    </main>
  )
}

function SessionCard({ session, onOpen, index }: {
  session: SessionSummary
  onOpen: () => void
  index: number
}) {
  return (
    <article className="session-card">
      <button className={`session-cover cover-${index % 4}`} onClick={onOpen} type="button" aria-label={`Open ${session.title}`}>
        <span className="cover-topline"><span>BOOKS & FRIENDS</span><BookOpen size={15} /></span>
        <span className="cover-title">{session.title}</span>
        <span className="cover-author">{session.author}</span>
        <span className="cover-decoration" aria-hidden="true">✳</span>
      </button>
      <div className="session-card-body">
        <div className="session-card-heading">
          <div>
            <p className="session-author">by {session.author}</p>
            <h3>{session.title}</h3>
          </div>
          {session.is_member && <span className="member-pill"><Check size={12} /> Joined</span>}
        </div>
        <div className="session-card-meta">
          <span><Users size={15} /> {session.participant_count} {session.participant_count === 1 ? 'reader' : 'readers'}</span>
          <span><BookOpenCheck size={15} /> {session.chapter_count} chapters</span>
        </div>
        <div className="session-card-footer">
          <span className="creator-label"><Avatar className="avatar-small" name={session.creator_name} url={session.creator_avatar_url} /> Started by {session.creator_name}</span>
          <button className="card-open-button" onClick={onOpen} type="button" aria-label={`View ${session.title}`}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </article>
  )
}

function EmptyState({ onCreate, isMyReading }: { onCreate: () => void; isMyReading: boolean }) {
  return (
    <div className="empty-state">
      <div className="empty-illustration"><BookOpen size={31} /></div>
      <h3>{isMyReading ? 'Your shelf is waiting.' : 'The first page is yours.'}</h3>
      <p>{isMyReading ? 'Join a reading session and it will find a home here.' : 'Start a reading session and invite the community into a good book.'}</p>
      {!isMyReading && <button className="button button-secondary" onClick={onCreate} type="button"><Plus size={17} /> Start a session</button>}
    </div>
  )
}

function ReportDialog({ onClose, onSubmit }: {
  onClose: () => void
  onSubmit: (reason: string, details: string) => Promise<void>
}) {
  const [reason, setReason] = useState('spoiler')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSubmit(reason, details)
    } catch (caught) {
      setError(messageFrom(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-labelledby="report-title" aria-modal="true" className="modal-card report-dialog" role="dialog">
        <div className="modal-heading">
          <div><span className="eyebrow">HELP KEEP THIS SPACE KIND</span><h2 id="report-title">Report this content</h2></div>
          <button aria-label="Close dialog" className="icon-button" onClick={onClose} type="button"><X size={19} /></button>
        </div>
        <form className="create-form" onSubmit={submit}>
          <label className="field">
            <span>What’s the concern?</span>
            <select onChange={(event) => setReason(event.target.value)} value={reason}>
              <option value="spoiler">Unmarked spoiler</option>
              <option value="harassment">Harassment or harmful language</option>
              <option value="spam">Spam or promotional content</option>
              <option value="other">Something else</option>
            </select>
          </label>
          <label className="field">
            <span>Anything else? <small>optional</small></span>
            <textarea maxLength={1000} onChange={(event) => setDetails(event.target.value)} rows={3} value={details} />
          </label>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <span className="modal-footnote">Reports are reviewed by the Books & Friends team.</span>
            <button className="button button-primary" disabled={busy} type="submit">
              {busy ? <LoaderCircle className="spin" size={17} /> : null} Send report
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

const REACTION_EMOJI = ['❤️', '👏', '😂', '📚', '✨', '🔥', '👍', '🥹']

function CommentItem({ comment, userId, onReact, onEdit, onDelete, onReport }: {
  comment: SessionComment
  userId: string
  onReact: (emoji: string) => Promise<boolean>
  onEdit: (body: string) => Promise<boolean>
  onDelete: () => Promise<boolean>
  onReport: () => void
}) {
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(comment.body)
  const [busy, setBusy] = useState(false)
  const isAuthor = comment.author_id === userId
  const counts = useMemo(() => {
    const grouped = new Map<string, { count: number; selected: boolean }>()
    for (const reaction of comment.reactions) {
      const current = grouped.get(reaction.emoji) ?? { count: 0, selected: false }
      current.count += 1
      current.selected ||= reaction.user_id === userId
      grouped.set(reaction.emoji, current)
    }
    return grouped
  }, [comment.reactions, userId])

  async function perform(action: () => Promise<boolean>) {
    setBusy(true)
    try {
      return await action()
    } catch {
      return false
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft.trim()) return
    if (await perform(() => onEdit(draft.trim()))) setEditing(false)
  }

  async function removeComment() {
    if (window.confirm('Delete your comment?')) {
      await perform(onDelete)
    }
  }

  return (
    <article className="comment-item">
      <Avatar name={comment.author_name} url={comment.author_avatar_url} />
      <div className="comment-content">
        <div className="comment-heading">
          <div className="comment-byline"><strong>{comment.author_name}</strong><time dateTime={comment.created_at}>{formatDate(comment.created_at)}</time></div>
          <div className="comment-actions">
            {isAuthor && !comment.deleted_at ? (
              <>
                <button aria-label="Edit comment" className="quiet-icon-button" disabled={busy} onClick={() => setEditing(true)} type="button"><Pencil size={15} /></button>
                <button aria-label="Delete comment" className="quiet-icon-button" disabled={busy} onClick={removeComment} type="button"><Trash2 size={15} /></button>
              </>
            ) : !comment.deleted_at ? (
              <button aria-label="Report comment" className="quiet-icon-button" onClick={onReport} type="button"><Flag size={15} /></button>
            ) : null}
          </div>
        </div>
        {editing ? (
          <form className="edit-comment-form" onSubmit={saveEdit}>
            <textarea maxLength={2000} onChange={(event) => setDraft(event.target.value)} rows={3} value={draft} />
            <div className="inline-form-actions">
              <button className="text-button" onClick={() => { setEditing(false); setDraft(comment.body) }} type="button">Cancel</button>
              <button className="button button-primary button-small" disabled={busy || !draft.trim()} type="submit">Save edit</button>
            </div>
          </form>
        ) : (
          <p className={`comment-body ${comment.deleted_at ? 'comment-deleted' : ''}`}>
            {comment.deleted_at ? 'This comment was removed.' : comment.body}
          </p>
        )}
        {!comment.deleted_at && (
          <div className="reaction-row">
            {Array.from(counts.entries()).map(([emoji, value]) => (
              <button
                className={`reaction-chip ${value.selected ? 'reaction-selected' : ''}`}
                disabled={busy || isAuthor}
                key={emoji}
                onClick={() => void perform(() => onReact(emoji))}
                type="button"
                aria-label={`${emoji} reaction, ${value.count} ${value.count === 1 ? 'person' : 'people'}`}
              >
                <span>{emoji}</span><span>{value.count}</span>
              </button>
            ))}
            {!isAuthor && (
              <div className="emoji-picker-wrap">
                <button
                  aria-expanded={emojiPickerOpen}
                  aria-label="Add a reaction"
                  className="add-reaction-button"
                  onClick={() => setEmojiPickerOpen(!emojiPickerOpen)}
                  type="button"
                >+</button>
                {emojiPickerOpen && (
                  <div className="emoji-picker" role="group" aria-label="Choose an emoji reaction">
                    {REACTION_EMOJI.map((emoji) => (
                      <button key={emoji} onClick={() => { setEmojiPickerOpen(false); void perform(() => onReact(emoji)) }} type="button">{emoji}</button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

function SessionDetailView({ detail, user, displayName, profileAvatarUrl, busy, onBack, onJoin, onLeave, onProgress, onPost, onReact, onEdit, onDelete, onReport }: {
  detail: SessionDetail
  user: User
  displayName: string
  profileAvatarUrl: string | null
  busy: boolean
  onBack: () => void
  onJoin: () => Promise<boolean>
  onLeave: () => Promise<boolean>
  onProgress: (count: number) => Promise<boolean>
  onPost: (body: string) => Promise<boolean>
  onReact: (commentId: string, emoji: string) => Promise<boolean>
  onEdit: (commentId: string, body: string) => Promise<boolean>
  onDelete: (commentId: string) => Promise<boolean>
  onReport: (type: 'session' | 'comment', id: string, reason: string, details: string) => Promise<boolean>
}) {
  const [commentBody, setCommentBody] = useState('')
  const [sending, setSending] = useState(false)
  const [reportTarget, setReportTarget] = useState<{ type: 'session' | 'comment'; id: string } | null>(null)

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!commentBody.trim()) return
    setSending(true)
    try {
      if (await onPost(commentBody.trim())) setCommentBody('')
    } finally {
      setSending(false)
    }
  }

  const currentProgress = detail.my_progress
  const percent = detail.session.chapter_count
    ? Math.round((currentProgress / detail.session.chapter_count) * 100)
    : 0

  return (
    <div className="detail-page">
      <button className="back-button" onClick={onBack} type="button"><ArrowLeft size={17} /> Back to sessions</button>
      <section className="detail-hero">
        <div className="detail-cover cover-2">
          <span className="cover-topline"><span>BOOKS & FRIENDS</span><BookOpen size={15} /></span>
          <span className="cover-title">{detail.session.title}</span>
          <span className="cover-author">{detail.session.author}</span>
          <span className="cover-decoration" aria-hidden="true">✳</span>
        </div>
        <div className="detail-hero-copy">
          <span className="eyebrow"><BookMarked size={14} /> PUBLIC READING SESSION</span>
          <h1>{detail.session.title}</h1>
          <p className="detail-author">by {detail.session.author}</p>
          {detail.session.description && <p className="detail-description">{detail.session.description}</p>}
          <div className="detail-created">Started by <Avatar className="avatar-tiny" name={detail.session.creator_name} url={detail.session.creator_avatar_url} /> <strong>{detail.session.creator_name}</strong><span className="detail-dot">·</span><time dateTime={detail.session.created_at}>{formatDate(detail.session.created_at)}</time></div>
          <div className="detail-actions">
            {detail.session.is_member ? (
              <button className="button button-secondary" disabled={busy} onClick={() => {
                if (window.confirm('Leave this reading session? Your progress will be saved if you rejoin.')) void onLeave()
              }} type="button">
                <Users size={16} /> Leave session
              </button>
            ) : (
              <button className="button button-primary" disabled={busy} onClick={() => void onJoin()} type="button">
                {busy ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />} Join this session
              </button>
            )}
            <button className="button button-quiet" onClick={() => setReportTarget({ type: 'session', id: detail.session.id })} type="button"><Flag size={15} /> Report</button>
          </div>
        </div>
      </section>

      <div className="detail-grid">
        <div className="detail-main-column">
          <section className="content-panel progress-panel">
            <div className="section-title-row">
              <div>
                <span className="eyebrow">READING TOGETHER</span>
                <h2>Chapter check-in</h2>
              </div>
              <span className="reader-count"><Users size={15} /> {detail.session.participant_count}</span>
            </div>
            {detail.session.is_member ? (
              <>
                <div className="my-progress-card">
                  <div className="my-progress-top">
                    <div className="participant-identity"><Avatar name={displayName} url={profileAvatarUrl} /><div><strong>Your progress</strong><small>{currentProgress} of {detail.chapters.length} chapters</small></div></div>
                    <label className="progress-select">
                      <span className="sr-only">Chapters completed</span>
                      <select disabled={busy} onChange={(event) => void onProgress(Number(event.target.value))} value={currentProgress}>
                        {Array.from({ length: detail.chapters.length + 1 }, (_, index) => (
                          <option key={index} value={index}>{index === 0 ? 'Not started' : `Through chapter ${index}`}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div aria-label={`${percent}% complete`} className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                    <span className="progress-fill" style={{ width: `${percent}%` }} />
                  </div>
                  <div className="progress-foot"><span>{percent}% complete</span><span>{detail.chapters.length} chapters total</span></div>
                </div>
                <div className="participants-list">
                  <h3>Everyone’s progress <span>{detail.participants.length}</span></h3>
                  {detail.participants.map((participant) => {
                    const participantPercent = detail.chapters.length
                      ? Math.round((participant.completed_chapter_count / detail.chapters.length) * 100)
                      : 0
                    return (
                      <div className="participant-row" key={participant.user_id}>
                        <div className="participant-row-name"><Avatar className="avatar-small" name={participant.display_name} url={participant.avatar_url} /><strong>{participant.is_current_user ? 'You' : participant.display_name}</strong></div>
                        <div className="participant-progress">
                          <div className="progress-track progress-track-small"><span className="progress-fill" style={{ width: `${participantPercent}%` }} /></div>
                          <small>{participant.completed_chapter_count}/{detail.chapters.length}</small>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            ) : (
              <div className="join-first-card">
                <div className="join-first-icon"><BookOpenCheck size={20} /></div>
                <div><strong>Join the circle to check in.</strong><p>Members share their chapter progress and conversation here.</p></div>
              </div>
            )}
          </section>

          <section className="content-panel chapters-panel">
            <div className="section-title-row">
              <div><span className="eyebrow">THE READING PLAN</span><h2>Chapters</h2></div>
              <span className="chapter-count">{detail.chapters.length} total</span>
            </div>
            <ol className="chapter-list">
              {detail.chapters.map((chapter) => (
                <li key={chapter.id}><span className="chapter-number">{chapter.position.toString().padStart(2, '0')}</span><span>{chapter.label}</span><span className="chapter-line" /></li>
              ))}
            </ol>
          </section>
        </div>

        <section className="content-panel discussion-panel">
          <div className="section-title-row discussion-title">
            <div><span className="eyebrow">SAY HELLO, SHARE A THOUGHT</span><h2>Discussion</h2></div>
            <span className="discussion-count"><MessageCircle size={15} /> {detail.comments.length}</span>
          </div>
          {!detail.session.is_member ? (
            <div className="discussion-locked">
              <div className="empty-illustration"><MessageCircle size={27} /></div>
              <h3>Good conversations start together.</h3>
              <p>Join this session to read and share thoughts about the book.</p>
              <button className="button button-primary" disabled={busy} onClick={() => void onJoin()} type="button"><Plus size={16} /> Join the session</button>
            </div>
          ) : (
            <>
              <form className="comment-composer" onSubmit={submitComment}>
                <span className="avatar">{initials(displayName)}</span>
                <div className="composer-field">
                  <textarea maxLength={2000} onChange={(event) => setCommentBody(event.target.value)} placeholder="What are you thinking about this book?" rows={3} value={commentBody} />
                  <div className="composer-footer"><span>{commentBody.length}/2000</span><button aria-label="Post comment" className="send-button" disabled={sending || !commentBody.trim()} type="submit">{sending ? <LoaderCircle className="spin" size={17} /> : <Send size={17} />}</button></div>
                </div>
              </form>
              <div className="comment-list">
                {detail.comments.length === 0 ? (
                  <div className="discussion-empty"><Sparkles size={20} /><p>A fresh page. Be the first to share a thought.</p></div>
                ) : detail.comments.map((comment) => (
                  <CommentItem
                    comment={comment}
                    key={comment.id}
                    onDelete={() => onDelete(comment.id)}
                    onEdit={(body) => onEdit(comment.id, body)}
                    onReact={(emoji) => onReact(comment.id, emoji)}
                    onReport={() => setReportTarget({ type: 'comment', id: comment.id })}
                    userId={user.id}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {reportTarget && (
        <ReportDialog
          onClose={() => setReportTarget(null)}
          onSubmit={async (reason, details) => {
            const success = await onReport(reportTarget.type, reportTarget.id, reason, details)
            if (success) {
              setReportTarget(null)
            } else {
              throw new Error('The report was not submitted. Please try again.')
            }
          }}
        />
      )}
    </div>
  )
}

function App() {
  const [authChecking, setAuthChecking] = useState(isSupabaseConfigured)
  const [user, setUser] = useState<User | null>(null)
  const [profileName, setProfileName] = useState('')
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null)
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [hasMoreSessions, setHasMoreSessions] = useState(false)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [view, setView] = useState<View>('discover')
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [passwordRecovery, setPasswordRecovery] = useState(false)

  useEffect(() => {
    if (!supabase) {
      return
    }

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      setError('')
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if (!session?.user) {
        setProfileName('')
        setProfileAvatarUrl(null)
        setSessions([])
        setHasMoreSessions(false)
        setLoadingSessions(false)
        setActiveSessionId(null)
        setDetail(null)
      }
    })

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      setUser(data.session?.user ?? null)
      setAuthChecking(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const refreshSessions = useCallback(async (myReading = view === 'my-reading') => {
    const client = supabase
    if (!user || !client) return
    try {
      const [sessionPage, profileResult] = await Promise.all([
        getSessionSummaries(0, myReading),
        client.from('profiles').select('display_name, avatar_url').eq('id', user.id).single(),
      ])
      if (profileResult.error) throw profileResult.error
      setProfileName(profileResult.data.display_name)
      setProfileAvatarUrl(profileResult.data.avatar_url)
      setSessions(sessionPage.sessions)
      setHasMoreSessions(sessionPage.hasMore)
    } finally {
      setLoadingSessions(false)
    }
  }, [user, view])

  const refreshDetail = useCallback(async (sessionId: string) => {
    if (!user) return
    try {
      setDetail(await getSessionDetail(sessionId, user))
    } finally {
      setLoadingDetail(false)
    }
  }, [user])

  const loadSessionsEffect = useCallback(async () => {
    try {
      await refreshSessions()
    } catch (caught) {
      setError(messageFrom(caught))
    }
  }, [refreshSessions])

  const loadDetailEffect = useCallback(async (sessionId: string) => {
    try {
      await refreshDetail(sessionId)
    } catch (caught) {
      setError(messageFrom(caught))
    }
  }, [refreshDetail])

  useEffect(() => {
    if (!user) return
    // The effect synchronizes dashboard state with the newly authenticated account.
    // eslint-disable-next-line react/set-state-in-effect
    void loadSessionsEffect()
  }, [loadSessionsEffect, user])

  useEffect(() => {
    if (!user || !activeSessionId) return
    // The effect synchronizes detail state with the selected session.
    // eslint-disable-next-line react/set-state-in-effect
    void loadDetailEffect(activeSessionId)
  }, [activeSessionId, loadDetailEffect, user])

  useEffect(() => {
    const client = supabase
    if (!client || !user || !activeSessionId || !detail?.session.is_member) return
    const channel = client
      .channel(`session-${activeSessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: `session_id=eq.${activeSessionId}` }, () => {
        void refreshDetail(activeSessionId).catch((caught: unknown) => setError(messageFrom(caught)))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comment_reactions' }, () => {
        void refreshDetail(activeSessionId).catch((caught: unknown) => setError(messageFrom(caught)))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_progress', filter: `session_id=eq.${activeSessionId}` }, () => {
        void refreshDetail(activeSessionId).catch((caught: unknown) => setError(messageFrom(caught)))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_members', filter: `session_id=eq.${activeSessionId}` }, () => {
        void refreshDetail(activeSessionId).catch((caught: unknown) => setError(messageFrom(caught)))
      })
      .subscribe()

    return () => { void client.removeChannel(channel) }
  }, [activeSessionId, detail?.session.is_member, refreshDetail, user])

  const shownSessions = sessions
  const displayName = profileName || String(user?.user_metadata.display_name ?? user?.email?.split('@')[0] ?? 'Reader')

  function navigateToView(nextView: View) {
    if (nextView === view) return
    setSessions([])
    setHasMoreSessions(false)
    setLoadingSessions(true)
    setView(nextView)
  }

  async function loadMoreSessions() {
    setLoadingMore(true)
    setError('')
    try {
      const nextPage = await getSessionSummaries(sessions.length, view === 'my-reading')
      setSessions((current) => [...current, ...nextPage.sessions])
      setHasMoreSessions(nextPage.hasMore)
    } catch (caught) {
      setError(messageFrom(caught))
    } finally {
      setLoadingMore(false)
    }
  }

  async function runMutation(action: () => Promise<void>): Promise<boolean> {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(messageFrom(caught))
      return false
    } finally {
      setBusy(false)
    }
    const refreshTasks: Promise<unknown>[] = [refreshSessions()]
    if (activeSessionId) refreshTasks.push(refreshDetail(activeSessionId))
    const results = await Promise.allSettled(refreshTasks)
    const refreshError = results.find((result) => result.status === 'rejected')
    if (refreshError?.status === 'rejected') setError(messageFrom(refreshError.reason))
    return true
  }

  async function handleCreated(sessionId: string) {
    setCreateOpen(false)
    setView('my-reading')
    setActiveSessionId(sessionId)
    if (view !== 'my-reading') return
    try {
      await refreshSessions(true)
    } catch (caught) {
      setError(messageFrom(caught))
    }
  }

  async function handleSignOut() {
    if (!supabase) return
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
  }

  if (!isSupabaseConfigured) return <SetupScreen />
  if (authChecking) {
    return <main className="loading-screen"><LoaderCircle className="spin" size={28} /><span>Opening your reading corner…</span></main>
  }
  if (!user) {
    return (
      <>
        <AuthScreen />
        {passwordRecovery && <PasswordRecoveryModal onClose={() => setPasswordRecovery(false)} />}
      </>
    )
  }

  if (activeSessionId) {
    return (
      <div className="app-shell detail-shell">
        <header className="mobile-header">
          <Brand compact />
          <button aria-label="Sign out" className="icon-button" onClick={() => void handleSignOut()} type="button"><LogOut size={18} /></button>
        </header>
        <main className="detail-shell-main">
          {error && <div className="alert-banner" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')} type="button"><X size={16} /></button></div>}
          {loadingDetail || !detail ? (
            <div className="loading-inline"><LoaderCircle className="spin" size={22} /> Loading this reading circle…</div>
          ) : (
            <SessionDetailView
              busy={busy}
              detail={detail}
              displayName={displayName}
              profileAvatarUrl={profileAvatarUrl}
              onBack={() => { setActiveSessionId(null); setDetail(null); setError('') }}
              onDelete={(commentId) => runMutation(() => deleteComment(commentId))}
              onEdit={(commentId, body) => runMutation(() => updateComment(commentId, body))}
              onJoin={() => runMutation(() => joinSession(detail.session.id))}
              onLeave={() => runMutation(async () => {
                await leaveSession(detail.session.id)
                setActiveSessionId(null)
                setDetail(null)
              })}
              onPost={(body) => runMutation(() => createComment(detail.session.id, user.id, body))}
              onProgress={(count) => runMutation(() => updateProgress(detail.session.id, user.id, count))}
              onReact={(commentId, emoji) => runMutation(() => toggleReaction(commentId, user.id, emoji))}
              onReport={(type, id, reason, details) => runMutation(() => reportContent({
                reporterId: user.id,
                targetType: type,
                targetId: id,
                reason,
                details,
              }))}
              user={user}
            />
          )}
        </main>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="sidebar-label">YOUR READING ROOM</div>
        <nav aria-label="Main navigation" className="side-nav">
          <button className={`side-nav-item ${view === 'discover' ? 'side-nav-active' : ''}`} onClick={() => navigateToView('discover')} type="button">
            <BookOpen size={18} /> Discover
          </button>
          <button className={`side-nav-item ${view === 'my-reading' ? 'side-nav-active' : ''}`} onClick={() => navigateToView('my-reading')} type="button">
            <BookMarked size={18} /> My reading
          </button>
        </nav>
        <div className="sidebar-note">
          <div className="sidebar-note-icon"><Heart size={16} /></div>
          <strong>Good things take a chapter at a time.</strong>
          <span>Keep reading at your own pace.</span>
        </div>
        <div className="sidebar-profile">
          <Avatar name={displayName} url={profileAvatarUrl} />
          <div className="profile-info"><strong>{displayName}</strong><small>Reader</small></div>
          <button aria-label="Edit profile" className="quiet-icon-button edit-profile-button" onClick={() => setProfileOpen(true)} type="button"><Pencil size={15} /></button>
          <button aria-label="Sign out" className="quiet-icon-button sign-out-button" onClick={() => void handleSignOut()} type="button"><LogOut size={17} /></button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-greeting">
            <span className="eyebrow">YOUR LITTLE CORNER OF THE BOOK WORLD</span>
            <span className="greeting-name">Hi, {displayName.split(' ')[0]} <span aria-hidden="true">✦</span></span>
          </div>
          <div className="topbar-actions">
            <span className="topbar-date"><Clock3 size={15} /> A good day to read</span>
            <button className="button button-primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={17} /> Start a session</button>
          </div>
        </header>

        <main className="main-content">
          {error && <div className="alert-banner" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')} type="button"><X size={16} /></button></div>}
          <section className="welcome-banner">
            <div className="welcome-copy">
              <span className="eyebrow"><Sparkles size={14} /> OPEN A BOOK, FIND YOUR PEOPLE</span>
              <h1>{view === 'my-reading' ? 'Your reading shelf.' : 'A good book is even better together.'}</h1>
              <p>{view === 'my-reading' ? 'All your reading circles, gathered in one place.' : 'Find a circle that feels like you, or invite readers into a book you love.'}</p>
              <button className="button button-warm" onClick={() => setCreateOpen(true)} type="button"><Plus size={17} /> Start a reading session</button>
            </div>
            <div aria-hidden="true" className="welcome-art">
              <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
              <div className="art-book art-book-left"><span>READ</span></div>
              <div className="art-book art-book-right"><span>TOGETHER</span></div>
              <span className="art-star art-star-one">✳</span><span className="art-star art-star-two">✦</span>
              <span className="art-doodle">a story<br />we share</span>
            </div>
          </section>

          <section className="browse-section">
            <div className="browse-heading">
              <div>
                <span className="eyebrow">{view === 'my-reading' ? 'YOUR CURRENT CIRCLES' : 'PICK UP SOMETHING GOOD'}</span>
                <h2>{view === 'my-reading' ? 'My reading' : 'Find your next chapter'}</h2>
              </div>
              <span className="browse-count">{loadingSessions ? 'Loading…' : `${shownSessions.length} ${shownSessions.length === 1 ? 'session' : 'sessions'}`}</span>
            </div>

            {loadingSessions && sessions.length === 0 ? (
              <div className="loading-inline"><LoaderCircle className="spin" size={21} /> Gathering the reading circles…</div>
            ) : shownSessions.length === 0 ? (
              <EmptyState isMyReading={view === 'my-reading'} onCreate={() => setCreateOpen(true)} />
            ) : (
              <div className="session-grid">
                {shownSessions.map((session, index) => (
                  <SessionCard index={index} key={session.id} onOpen={() => { setError(''); setActiveSessionId(session.id) }} session={session} />
                ))}
              </div>
            )}
            {hasMoreSessions && !loadingSessions && (
              <div className="load-more-row">
                <button className="button button-secondary" disabled={loadingMore} onClick={() => void loadMoreSessions()} type="button">
                  {loadingMore ? <LoaderCircle className="spin" size={16} /> : null}
                  {loadingMore ? 'Loading more…' : 'Show more sessions'}
                </button>
              </div>
            )}
            {!loadingSessions && sessions.length > 0 && view === 'discover' && (
              <div className="browse-footnote"><span className="footnote-flower">✳</span> Small steps, good stories, great company.</div>
            )}
          </section>

          <footer className="app-footer"><span>Books & Friends</span><span>Made for readers who love to share.</span></footer>
        </main>
      </div>

      {createOpen && (
        <CreateSessionModal
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      )}
      {profileOpen && (
        <ProfileModal
          avatarUrl={profileAvatarUrl}
          displayName={displayName}
          onClose={() => setProfileOpen(false)}
          onSave={async (name, avatarFile, removeAvatar) => {
            let saveError: unknown = null
            const success = await runMutation(async () => {
              try {
                const savedProfile = await updateProfile({
                  userId: user.id,
                  displayName: name,
                  avatarFile,
                  currentAvatarUrl: profileAvatarUrl,
                  removeAvatar,
                })
                setProfileName(name)
                setProfileAvatarUrl(savedProfile.avatarUrl)
                if (savedProfile.warning) setError(savedProfile.warning)
              } catch (caught) {
                saveError = caught
                throw caught
              }
            })
            if (!success) throw new Error(messageFrom(saveError, 'Your profile could not be saved. Please try again.'))
          }}
        />
      )}
      {passwordRecovery && <PasswordRecoveryModal onClose={() => setPasswordRecovery(false)} />}
    </div>
  )
}

export default App
