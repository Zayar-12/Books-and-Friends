import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Database } from './database.types'

type ChapterRow = Database['public']['Tables']['session_chapters']['Row']
type MemberRow = Database['public']['Tables']['session_members']['Row']
type ProgressRow = Database['public']['Tables']['member_progress']['Row']
type CommentRow = Database['public']['Tables']['comments']['Row']
type ReactionRow = Database['public']['Tables']['comment_reactions']['Row']

export type SessionSummary = {
  id: string
  creator_id: string
  title: string
  author: string
  description: string | null
  created_at: string
  creator_name: string
  creator_avatar_url: string | null
  chapter_count: number
  participant_count: number
  is_member: boolean
}

export const SESSION_PAGE_SIZE = 12

export type SessionPage = {
  sessions: SessionSummary[]
  hasMore: boolean
}

export type SessionParticipant = {
  user_id: string
  display_name: string
  avatar_url: string | null
  completed_chapter_count: number
  is_current_user: boolean
}

export type SessionComment = CommentRow & {
  author_name: string
  author_avatar_url: string | null
  reactions: ReactionRow[]
}

export type SessionDetail = {
  session: SessionSummary
  chapters: ChapterRow[]
  participants: SessionParticipant[]
  comments: SessionComment[]
  my_progress: number
}

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add the project URL and publishable key to web/.env.local.')
  }
  return supabase
}

export async function getSessionSummaries(offset = 0, myReading = false): Promise<SessionPage> {
  const client = requireSupabase()
  const summaryResult = await client.rpc('get_session_summaries', {
    p_offset: offset,
    p_limit: SESSION_PAGE_SIZE,
    p_my_reading: myReading,
    p_session_id: null,
  })
  if (summaryResult.error) throw summaryResult.error
  const rows = summaryResult.data
  if (rows.length === 0) return { sessions: [], hasMore: false }

  const creatorIds = [...new Set(rows.map((session) => session.creator_id))]
  const profilesResult = await client.from('profiles').select('id, display_name, avatar_url').in('id', creatorIds)
  if (profilesResult.error) throw profilesResult.error

  const profileNames = new Map(profilesResult.data.map((profile) => [profile.id, profile.display_name]))
  const profileAvatars = new Map(profilesResult.data.map((profile) => [profile.id, profile.avatar_url]))
  return {
    sessions: rows.map((row) => ({
      id: row.session_id,
      creator_id: row.creator_id,
      title: row.title,
      author: row.author,
      description: row.description,
      created_at: row.created_at,
      creator_name: profileNames.get(row.creator_id) ?? 'Reader',
      creator_avatar_url: profileAvatars.get(row.creator_id) ?? null,
      chapter_count: row.chapter_count,
      participant_count: row.participant_count,
      is_member: row.is_member,
    })),
    hasMore: rows.length === SESSION_PAGE_SIZE,
  }
}

export async function getSessionDetail(sessionId: string, user: User): Promise<SessionDetail> {
  const client = requireSupabase()
  const { data: session, error: sessionError } = await client
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .single()
  if (sessionError) throw sessionError

  const [chaptersResult, memberResult, summaryResult] = await Promise.all([
    client.from('session_chapters').select('*').eq('session_id', sessionId).order('position'),
    client.from('session_members').select('*').eq('session_id', sessionId),
    client.rpc('get_session_summaries', {
      p_offset: 0,
      p_limit: 1,
      p_my_reading: false,
      p_session_id: sessionId,
    }),
  ])
  if (chaptersResult.error) throw chaptersResult.error
  if (memberResult.error) throw memberResult.error
  if (summaryResult.error) throw summaryResult.error

  const activeMemberships = memberResult.data.filter((member) => member.left_at === null)
  const isMember = activeMemberships.some((member) => member.user_id === user.id)
  const summary = summaryResult.data.find((item) => item.session_id === sessionId)
  const members: MemberRow[] = isMember ? activeMemberships : []
  let progressRows: ProgressRow[] = []
  let commentRows: CommentRow[] = []
  let reactionRows: ReactionRow[] = []

  if (isMember) {
    const [progressResult, commentsResult] = await Promise.all([
      client.from('member_progress').select('*').eq('session_id', sessionId),
      client.from('comments').select('*').eq('session_id', sessionId).order('created_at'),
    ])
    if (progressResult.error) throw progressResult.error
    if (commentsResult.error) throw commentsResult.error
    progressRows = progressResult.data
    commentRows = commentsResult.data

    if (commentRows.length > 0) {
      const reactionsResult = await client
        .from('comment_reactions')
        .select('*')
        .in('comment_id', commentRows.map((comment) => comment.id))
      if (reactionsResult.error) throw reactionsResult.error
      reactionRows = reactionsResult.data
    }
  }

  const profileIds = [
    session.creator_id,
    ...members.map((member) => member.user_id),
    ...commentRows.map((comment) => comment.author_id),
  ]
  const uniqueProfileIds = [...new Set(profileIds)]
  const { data: profiles, error: profilesError } = await client
    .from('profiles')
    .select('id, display_name, avatar_url')
    .in('id', uniqueProfileIds)
  if (profilesError) throw profilesError

  const profileNames = new Map(profiles.map((profile) => [profile.id, profile.display_name]))
  const profileAvatars = new Map(profiles.map((profile) => [profile.id, profile.avatar_url]))
  const chapterCount = chaptersResult.data.length
  const participants = members.map((member) => ({
    user_id: member.user_id,
    display_name: profileNames.get(member.user_id) ?? 'Reader',
    avatar_url: profileAvatars.get(member.user_id) ?? null,
    completed_chapter_count:
      progressRows.find((progress) => progress.user_id === member.user_id)?.completed_chapter_count ?? 0,
    is_current_user: member.user_id === user.id,
  }))
  const comments: SessionComment[] = commentRows.map((comment) => ({
    ...comment,
    author_name: profileNames.get(comment.author_id) ?? 'Reader',
    author_avatar_url: profileAvatars.get(comment.author_id) ?? null,
    reactions: reactionRows.filter((reaction) => reaction.comment_id === comment.id),
  }))

  return {
    session: {
      id: session.id,
      creator_id: session.creator_id,
      title: session.title,
      author: session.author,
      description: session.description,
      created_at: session.created_at,
      creator_name: profileNames.get(session.creator_id) ?? 'Reader',
      creator_avatar_url: profileAvatars.get(session.creator_id) ?? null,
      chapter_count: summary?.chapter_count ?? chapterCount,
      participant_count: summary?.participant_count ?? activeMemberships.length,
      is_member: isMember,
    },
    chapters: chaptersResult.data,
    participants,
    comments,
    my_progress:
      progressRows.find((progress) => progress.user_id === user.id)?.completed_chapter_count ?? 0,
  }
}

export async function createSession(input: {
  title: string
  author: string
  description: string
  chapters: string[]
}) {
  const client = requireSupabase()
  const { data, error } = await client.rpc('create_reading_session', {
    p_title: input.title,
    p_author: input.author,
    p_description: input.description || null,
    p_chapters: input.chapters,
  })
  if (error) throw error
  return data
}

export async function joinSession(sessionId: string) {
  const { error } = await requireSupabase().rpc('join_reading_session', { p_session_id: sessionId })
  if (error) throw error
}

export async function leaveSession(sessionId: string) {
  const { error } = await requireSupabase().rpc('leave_reading_session', { p_session_id: sessionId })
  if (error) throw error
}

export async function updateProgress(sessionId: string, userId: string, chapterCount: number) {
  const { error } = await requireSupabase()
    .from('member_progress')
    .update({ completed_chapter_count: chapterCount })
    .eq('session_id', sessionId)
    .eq('user_id', userId)
    .select('session_id')
    .single()
  if (error) throw error
}

export async function createComment(sessionId: string, userId: string, body: string) {
  const { error } = await requireSupabase()
    .from('comments')
    .insert({ session_id: sessionId, author_id: userId, body })
  if (error) throw error
}

export async function updateComment(commentId: string, body: string) {
  const { error } = await requireSupabase()
    .from('comments')
    .update({ body })
    .eq('id', commentId)
    .select('id')
    .single()
  if (error) throw error
}

export async function deleteComment(commentId: string) {
  const { error } = await requireSupabase()
    .from('comments')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', commentId)
    .select('id')
    .single()
  if (error) throw error
}

export async function toggleReaction(commentId: string, userId: string, emoji: string) {
  const client = requireSupabase()
  const { data: existing, error: lookupError } = await client
    .from('comment_reactions')
    .select('comment_id')
    .eq('comment_id', commentId)
    .eq('user_id', userId)
    .eq('emoji', emoji)
    .maybeSingle()
  if (lookupError) throw lookupError

  if (existing) {
    const { error } = await client
      .from('comment_reactions')
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', userId)
      .eq('emoji', emoji)
    if (error) throw error
  } else {
    const { error } = await client
      .from('comment_reactions')
      .insert({ comment_id: commentId, user_id: userId, emoji })
    if (error) throw error
  }
}

export async function reportContent(input: {
  reporterId: string
  targetType: 'session' | 'comment'
  targetId: string
  reason: string
  details: string
}) {
  const { error } = await requireSupabase().from('content_reports').insert({
    reporter_id: input.reporterId,
    target_type: input.targetType,
    target_id: input.targetId,
    reason: input.reason,
    details: input.details || null,
  })
  if (error) throw error
}

function getOwnAvatarObjectPath(client: NonNullable<typeof supabase>, avatarUrl: string | null, userId: string) {
  if (!avatarUrl) return null
  try {
    const bucketUrl = new URL(client.storage.from('avatars').getPublicUrl('').data.publicUrl)
    const imageUrl = new URL(avatarUrl)
    const prefix = bucketUrl.pathname.endsWith('/') ? bucketUrl.pathname : `${bucketUrl.pathname}/`
    if (!imageUrl.pathname.startsWith(prefix)) return null
    const path = decodeURIComponent(imageUrl.pathname.slice(prefix.length))
    return path.startsWith(`${userId}/`) ? path : null
  } catch {
    return null
  }
}

export async function updateProfile(input: {
  userId: string
  displayName: string
  avatarFile: File | null
  currentAvatarUrl: string | null
  removeAvatar: boolean
}): Promise<{ avatarUrl: string | null; warning?: string }> {
  const client = requireSupabase()
  const storage = client.storage.from('avatars')
  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }
  let uploadedPath: string | null = null
  let avatarUrl = input.currentAvatarUrl

  if (input.avatarFile) {
    const extension = extensions[input.avatarFile.type]
    if (!extension) throw new Error('Choose a JPEG, PNG, or WebP image.')
    if (input.avatarFile.size > 2 * 1024 * 1024) throw new Error('Choose an image smaller than 2 MB.')

    uploadedPath = `${input.userId}/${crypto.randomUUID()}.${extension}`
    const { error: uploadError } = await storage.upload(uploadedPath, input.avatarFile, {
      cacheControl: '3600',
      contentType: input.avatarFile.type,
      upsert: false,
    })
    if (uploadError) throw uploadError

    const publicUrl = new URL(storage.getPublicUrl(uploadedPath).data.publicUrl)
    publicUrl.searchParams.set('v', Date.now().toString())
    avatarUrl = publicUrl.toString()
  } else if (input.removeAvatar) {
    avatarUrl = null
  }

  const update = client
    .from('profiles')
    .update({
      display_name: input.displayName.trim(),
      ...((input.avatarFile || input.removeAvatar) ? { avatar_url: avatarUrl } : {}),
    })
    .eq('id', input.userId)
    .select('id, avatar_url')
    .single()
  const { data, error } = await update
  if (error) {
    if (uploadedPath) {
      const { error: cleanupError } = await storage.remove([uploadedPath])
      if (cleanupError) {
        throw new Error(`${error.message} The uploaded avatar could not be cleaned up: ${cleanupError.message}`)
      }
    }
    throw error
  }
  if (!data) throw new Error('Your profile was not updated.')

  const oldPath = getOwnAvatarObjectPath(client, input.currentAvatarUrl, input.userId)
  if ((uploadedPath || input.removeAvatar) && oldPath && oldPath !== uploadedPath) {
    const { error: cleanupError } = await storage.remove([oldPath])
    if (cleanupError) {
      return {
        avatarUrl: data.avatar_url,
        warning: `Your profile was saved, but the previous avatar could not be deleted: ${cleanupError.message}`,
      }
    }
  }

  return { avatarUrl: data.avatar_url }
}
