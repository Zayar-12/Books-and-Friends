create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  author text not null check (char_length(author) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.session_chapters (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  position integer not null check (position > 0),
  label text not null check (char_length(label) between 1 and 120),
  unique (session_id, position)
);

create table public.session_members (
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (session_id, user_id)
);

create table public.member_progress (
  session_id uuid not null,
  user_id uuid not null,
  completed_chapter_count integer not null default 0 check (completed_chapter_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id),
  foreign key (session_id, user_id)
    references public.session_members (session_id, user_id) on delete cascade
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.comment_reactions (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id, emoji)
);

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('session', 'comment')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 80),
  details text check (details is null or char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  moderator_outcome text
);

create index sessions_created_at_idx on public.sessions (created_at desc);
create index session_chapters_session_idx on public.session_chapters (session_id, position);
create index session_members_user_active_idx on public.session_members (user_id, session_id) where left_at is null;
create index comments_session_created_idx on public.comments (session_id, created_at);
create index comment_reactions_comment_idx on public.comment_reactions (comment_id);
create index content_reports_status_created_idx on public.content_reports (status, created_at desc);
create unique index content_reports_one_open_per_member_idx
  on public.content_reports (reporter_id, target_type, target_id)
  where status = 'open';

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger comments_set_updated_at
before update on public.comments
for each row execute function public.set_updated_at();

create trigger member_progress_set_updated_at
before update on public.member_progress
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Reader'
  );

  insert into public.profiles (id, display_name)
  values (new.id, left(chosen_name, 60))
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.create_reading_session(
  p_title text,
  p_author text,
  p_description text,
  p_chapters text[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  new_session_id uuid;
begin
  if current_user_id is null then
    raise exception 'Sign in to create a reading session.';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 120 then
    raise exception 'Book title must be between 1 and 120 characters.';
  end if;
  if char_length(trim(coalesce(p_author, ''))) not between 1 and 120 then
    raise exception 'Author must be between 1 and 120 characters.';
  end if;
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'Description must be 500 characters or fewer.';
  end if;
  if p_chapters is null or coalesce(array_length(p_chapters, 1), 0) not between 1 and 100 then
    raise exception 'Add between 1 and 100 chapters.';
  end if;
  if exists (
    select 1
    from unnest(p_chapters) as chapter(label)
    where char_length(trim(coalesce(chapter.label, ''))) not between 1 and 120
  ) then
    raise exception 'Each chapter label must be between 1 and 120 characters.';
  end if;

  insert into public.sessions (creator_id, title, author, description)
  values (
    current_user_id,
    trim(p_title),
    trim(p_author),
    nullif(trim(coalesce(p_description, '')), '')
  )
  returning id into new_session_id;

  insert into public.session_chapters (session_id, position, label)
  select new_session_id, chapter.ordinality::integer, trim(chapter.label)
  from unnest(p_chapters) with ordinality as chapter(label, ordinality);

  insert into public.session_members (session_id, user_id)
  values (new_session_id, current_user_id);

  insert into public.member_progress (session_id, user_id, completed_chapter_count)
  values (new_session_id, current_user_id, 0);

  return new_session_id;
end;
$$;

create or replace function public.join_reading_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  chapter_count integer;
begin
  if current_user_id is null then
    raise exception 'Sign in to join a reading session.';
  end if;

  select count(*) into chapter_count
  from public.session_chapters as chapter
  join public.sessions as session on session.id = chapter.session_id
  where chapter.session_id = p_session_id
    and session.hidden_at is null;

  if chapter_count = 0 then
    raise exception 'Reading session was not found.';
  end if;

  insert into public.session_members (session_id, user_id, left_at)
  values (p_session_id, current_user_id, null)
  on conflict (session_id, user_id)
  do update set left_at = null, joined_at = now();

  insert into public.member_progress (session_id, user_id, completed_chapter_count)
  values (p_session_id, current_user_id, 0)
  on conflict (session_id, user_id) do nothing;
end;
$$;

create or replace function public.leave_reading_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to leave a reading session.';
  end if;

  update public.session_members
  set left_at = now()
  where session_id = p_session_id
    and user_id = auth.uid()
    and left_at is null;

  if not found then
    raise exception 'You are not an active member of this session.';
  end if;
end;
$$;

drop function if exists public.get_session_summaries();

create function public.get_session_summaries(
  p_offset integer default 0,
  p_limit integer default 12,
  p_my_reading boolean default false,
  p_session_id uuid default null
)
returns table (
  session_id uuid,
  creator_id uuid,
  title text,
  author text,
  description text,
  created_at timestamptz,
  chapter_count integer,
  participant_count integer,
  is_member boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with selected_sessions as (
    select s.id, s.creator_id, s.title, s.author, s.description, s.created_at
    from public.sessions as s
    where auth.uid() is not null
      and (
        s.hidden_at is null
        or (auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator'
      )
      and (p_session_id is null or s.id = p_session_id)
      and (
        p_session_id is not null
        or not coalesce(p_my_reading, false)
        or exists (
          select 1
          from public.session_members as mine
          where mine.session_id = s.id
            and mine.user_id = auth.uid()
            and mine.left_at is null
        )
      )
    order by s.created_at desc
    limit case
      when p_session_id is not null then 1
      else greatest(1, least(coalesce(p_limit, 12), 50))
    end
    offset case
      when p_session_id is not null then 0
      else greatest(coalesce(p_offset, 0), 0)
    end
  )
  select
    s.id,
    s.creator_id,
    s.title,
    s.author,
    s.description,
    s.created_at,
    count(distinct chapter.id)::integer,
    count(distinct member.user_id)::integer,
    coalesce(bool_or(member.user_id = auth.uid()), false)
  from selected_sessions as s
  left join public.session_chapters as chapter on chapter.session_id = s.id
  left join public.session_members as member
    on member.session_id = s.id and member.left_at is null
  group by s.id, s.creator_id, s.title, s.author, s.description, s.created_at
  order by s.created_at desc;
$$;

create or replace function public.is_active_session_member(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.session_members
    where session_id = p_session_id
      and user_id = auth.uid()
      and left_at is null
  );
$$;

create or replace function public.can_read_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.sessions
    where id = p_session_id
      and (
        hidden_at is null
        or (auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator'
      )
  );
$$;

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.session_chapters enable row level security;
alter table public.session_members enable row level security;
alter table public.member_progress enable row level security;
alter table public.comments enable row level security;
alter table public.comment_reactions enable row level security;
alter table public.content_reports enable row level security;

create policy "Signed-in members can read profiles"
on public.profiles for select to authenticated
using (true);

create policy "Members can update their own profile"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "Signed-in members can read public sessions"
on public.sessions for select to authenticated
using (
  hidden_at is null
  or (auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator'
);

create policy "Moderators can hide or restore sessions"
on public.sessions for update to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator');

create policy "Signed-in members can read chapters"
on public.session_chapters for select to authenticated
using (public.can_read_session(session_id));

create policy "Members can read their own membership or members of their sessions"
on public.session_members for select to authenticated
using (
  public.can_read_session(session_id)
  and (
    user_id = auth.uid()
    or public.is_active_session_member(session_id)
  )
);

create policy "Members can read progress in their sessions"
on public.member_progress for select to authenticated
using (
  public.can_read_session(session_id)
  and (
    user_id = auth.uid()
    or public.is_active_session_member(session_id)
  )
);

create policy "Members can update their own active progress"
on public.member_progress for update to authenticated
using (
  user_id = auth.uid()
  and public.can_read_session(session_id)
  and public.is_active_session_member(session_id)
)
with check (
  user_id = auth.uid()
  and public.can_read_session(session_id)
  and public.is_active_session_member(session_id)
  and completed_chapter_count <= (
    select count(*) from public.session_chapters
    where session_id = member_progress.session_id
  )
);

create policy "Participants can read session comments"
on public.comments for select to authenticated
using (
  public.can_read_session(session_id)
  and (
    public.is_active_session_member(session_id)
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator'
  )
);

create policy "Participants can post their own comments"
on public.comments for insert to authenticated
with check (
  author_id = auth.uid()
  and public.can_read_session(session_id)
  and public.is_active_session_member(session_id)
);

create policy "Moderators can hide or restore comments"
on public.comments for update to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator');

create policy "Members can edit their own comments"
on public.comments for update to authenticated
using (
  author_id = auth.uid()
  and public.can_read_session(session_id)
  and public.is_active_session_member(session_id)
)
with check (
  author_id = auth.uid()
  and public.is_active_session_member(session_id)
);

create policy "Members can delete their own comments"
on public.comments for delete to authenticated
using (
  author_id = auth.uid()
  or (auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator'
);

create policy "Participants can read comment reactions"
on public.comment_reactions for select to authenticated
using (
  exists (
    select 1
    from public.comments as c
    where c.id = comment_reactions.comment_id
      and public.can_read_session(c.session_id)
      and public.is_active_session_member(c.session_id)
  )
);

create policy "Participants can react to other members' comments"
on public.comment_reactions for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.comments as c
    where c.id = comment_reactions.comment_id
      and public.can_read_session(c.session_id)
      and public.is_active_session_member(c.session_id)
      and c.author_id <> auth.uid()
  )
);

create policy "Members can remove their own reactions"
on public.comment_reactions for delete to authenticated
using (user_id = auth.uid());

create policy "Participants can report session or comment content"
on public.content_reports for insert to authenticated
with check (
  reporter_id = auth.uid()
  and (
    (
      target_type = 'session'
      and exists (
        select 1 from public.sessions as s
        where s.id = target_id
      )
    )
    or (
      target_type = 'comment'
      and exists (
        select 1 from public.comments as c
        where c.id = target_id
          and public.is_active_session_member(c.session_id)
      )
    )
  )
);

create policy "Reporters and moderators can read reports"
on public.content_reports for select to authenticated
using (
  reporter_id = auth.uid()
  or (auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator'
);

create policy "Moderators can update reports"
on public.content_reports for update to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'moderator');

grant select, update on public.profiles to authenticated;
grant select on public.sessions, public.session_chapters to authenticated;
grant update (hidden_at) on public.sessions to authenticated;
grant select on public.session_members, public.member_progress to authenticated;
grant update (completed_chapter_count) on public.member_progress to authenticated;
grant select, insert, delete on public.comments to authenticated;
grant update (body, deleted_at) on public.comments to authenticated;
grant select, insert, delete on public.comment_reactions to authenticated;
grant select, insert, update on public.content_reports to authenticated;

revoke all on function public.create_reading_session(text, text, text, text[]) from public;
revoke all on function public.join_reading_session(uuid) from public;
revoke all on function public.leave_reading_session(uuid) from public;
revoke all on function public.get_session_summaries(integer, integer, boolean, uuid) from public;
revoke all on function public.is_active_session_member(uuid) from public;
revoke all on function public.can_read_session(uuid) from public;
grant execute on function public.create_reading_session(text, text, text, text[]) to authenticated;
grant execute on function public.join_reading_session(uuid) to authenticated;
grant execute on function public.leave_reading_session(uuid) to authenticated;
grant execute on function public.get_session_summaries(integer, integer, boolean, uuid) to authenticated;
grant execute on function public.is_active_session_member(uuid) to authenticated;
grant execute on function public.can_read_session(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comments'
    ) then
      alter publication supabase_realtime add table public.comments;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comment_reactions'
    ) then
      alter publication supabase_realtime add table public.comment_reactions;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'member_progress'
    ) then
      alter publication supabase_realtime add table public.member_progress;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'session_members'
    ) then
      alter publication supabase_realtime add table public.session_members;
    end if;
  end if;
end;
$$;
