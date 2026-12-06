export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string
          display_name: string
          avatar_url: string | null
          created_at: string
          updated_at: string
        },
        {
          id: string
          display_name: string
          avatar_url?: string | null
        },
        {
          display_name?: string
          avatar_url?: string | null
          updated_at?: string
        }
      >
      sessions: Table<
        {
          id: string
          creator_id: string
          title: string
          author: string
          description: string | null
          hidden_at: string | null
          created_at: string
        },
        {
          id?: string
          creator_id: string
          title: string
          author: string
          description?: string | null
          hidden_at?: string | null
          created_at?: string
        }
      >
      session_chapters: Table<
        {
          id: string
          session_id: string
          position: number
          label: string
        },
        {
          id?: string
          session_id: string
          position: number
          label: string
        }
      >
      session_members: Table<
        {
          session_id: string
          user_id: string
          joined_at: string
          left_at: string | null
        },
        {
          session_id: string
          user_id: string
          joined_at?: string
          left_at?: string | null
        }
      >
      member_progress: Table<
        {
          session_id: string
          user_id: string
          completed_chapter_count: number
          updated_at: string
        },
        {
          session_id: string
          user_id: string
          completed_chapter_count?: number
          updated_at?: string
        },
        {
          completed_chapter_count?: number
          updated_at?: string
        }
      >
      comments: Table<
        {
          id: string
          session_id: string
          author_id: string
          body: string
          created_at: string
          updated_at: string
          deleted_at: string | null
        },
        {
          id?: string
          session_id: string
          author_id: string
          body: string
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        },
        {
          body?: string
          updated_at?: string
          deleted_at?: string | null
        }
      >
      comment_reactions: Table<
        {
          comment_id: string
          user_id: string
          emoji: string
          created_at: string
        },
        {
          comment_id: string
          user_id: string
          emoji: string
          created_at?: string
        }
      >
      content_reports: Table<
        {
          id: string
          reporter_id: string
          target_type: 'session' | 'comment'
          target_id: string
          reason: string
          details: string | null
          status: 'open' | 'reviewed' | 'actioned' | 'dismissed'
          created_at: string
          moderator_outcome: string | null
        },
        {
          id?: string
          reporter_id: string
          target_type: 'session' | 'comment'
          target_id: string
          reason: string
          details?: string | null
          status?: 'open' | 'reviewed' | 'actioned' | 'dismissed'
          created_at?: string
          moderator_outcome?: string | null
        },
        {
          status?: 'open' | 'reviewed' | 'actioned' | 'dismissed'
          moderator_outcome?: string | null
        }
      >
    }
    Views: Record<string, never>
    Functions: {
      create_reading_session: {
        Args: {
          p_title: string
          p_author: string
          p_description: string | null
          p_chapters: string[]
        }
        Returns: string
      }
      join_reading_session: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      leave_reading_session: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      get_session_summaries: {
        Args: {
          p_offset?: number
          p_limit?: number
          p_my_reading?: boolean
          p_session_id?: string | null
        }
        Returns: {
          session_id: string
          creator_id: string
          title: string
          author: string
          description: string | null
          created_at: string
          chapter_count: number
          participant_count: number
          is_member: boolean
        }[]
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
