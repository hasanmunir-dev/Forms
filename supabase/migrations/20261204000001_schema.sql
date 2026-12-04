-- Research platform schema.
-- Design notes
--  * Questionnaires are VERSIONED: editing the questionnaire config creates a new
--    `questionnaires` row (new config_hash). Questions/options/answers of older
--    versions are never mutated, so historical responses keep their original wording.
--  * Participants are pseudonymous: only a SHA-256 hash of a random cookie token is
--    stored. No name, email, IP address or precise location is stored anywhere.
--  * All participant writes go through server route handlers using the service-role
--    key (which bypasses RLS). RLS (see next migration) lets ONLY admins read.

-- ───────────── profiles / roles ─────────────
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text,
  role        text not null default 'viewer' check (role in ('admin', 'viewer')),
  created_at  timestamptz not null default now()
);

-- New auth users get a 'viewer' profile (no data access). Promote manually: see docs/SETUP.md.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ───────────── questionnaire definition (versioned) ─────────────
create table public.questionnaires (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null,
  version      integer not null,
  config_hash  text not null unique,
  title        text not null,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (slug, version)
);

create table public.questionnaire_sections (
  id                uuid primary key default gen_random_uuid(),
  questionnaire_id  uuid not null references public.questionnaires (id) on delete cascade,
  key               text not null,
  title             text not null,
  description       text,
  position          integer not null,
  unique (questionnaire_id, key)
);

create table public.questions (
  id                uuid primary key default gen_random_uuid(),
  questionnaire_id  uuid not null references public.questionnaires (id) on delete cascade,
  section_id        uuid not null references public.questionnaire_sections (id) on delete cascade,
  key               text not null,
  type              text not null,
  text              text not null,
  description       text,
  required          boolean not null,
  position          integer not null,
  variable          text,
  objectives        text[] not null default '{}',
  origin            text,
  config            jsonb not null,            -- full snapshot (scale, validation, showIf, ...)
  unique (questionnaire_id, key)
);

create table public.question_options (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions (id) on delete cascade,
  value        text not null,
  label        text not null,
  position     integer not null,
  unique (question_id, value)
);

-- ───────────── participants and responses ─────────────
create table public.participants (
  id             uuid primary key default gen_random_uuid(),
  token_hash     text not null unique,         -- sha256(cookie token); the token itself is never stored
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now()
);

create table public.questionnaire_responses (
  id                       uuid primary key default gen_random_uuid(),
  questionnaire_id         uuid not null references public.questionnaires (id),
  participant_id           uuid not null references public.participants (id) on delete cascade,
  status                   text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  started_at               timestamptz not null default now(),
  last_activity_at         timestamptz not null default now(),
  completed_at             timestamptz,
  consent_version          text not null,
  consented_at             timestamptz not null default now(),
  third_party_analytics    boolean not null default false,   -- opt-in for GA4 / PostHog
  active_ms                bigint,                           -- sum of validated active time, set on completion
  elapsed_ms               bigint,                           -- completed_at - started_at (server clock)
  device_category          text,
  browser                  text,
  os                       text,
  referrer_source          text,
  constraint one_response_per_participant unique (questionnaire_id, participant_id),
  constraint completed_has_timestamp check (status <> 'completed' or completed_at is not null)
);
create index responses_status_idx    on public.questionnaire_responses (status, started_at desc);
create index responses_started_idx   on public.questionnaire_responses (started_at desc);
create index responses_activity_idx  on public.questionnaire_responses (last_activity_at);

create table public.question_answers (
  id                 uuid primary key default gen_random_uuid(),
  response_id        uuid not null references public.questionnaire_responses (id) on delete cascade,
  question_id        uuid not null references public.questions (id),
  value              jsonb,                    -- string | number | string[] ; null when skipped
  skipped            boolean not null default false,
  first_answered_at  timestamptz,
  answered_at        timestamptz,
  change_count       integer not null default 0,
  unique (response_id, question_id)
);
create index answers_question_idx on public.question_answers (question_id);

-- ───────────── sessions and events ─────────────
create table public.questionnaire_sessions (
  id               uuid primary key default gen_random_uuid(),
  participant_id   uuid references public.participants (id) on delete cascade,
  response_id      uuid references public.questionnaire_responses (id) on delete cascade,
  started_at       timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  device_category  text,
  browser          text,
  os               text,
  referrer_source  text,
  referrer_host    text,
  utm_source       text,
  utm_medium       text,
  utm_campaign     text,
  viewport_width   integer,
  language         text
);
create index sessions_response_idx on public.questionnaire_sessions (response_id);
create index sessions_started_idx  on public.questionnaire_sessions (started_at desc);

create table public.analytics_events (
  id             bigint generated always as identity primary key,
  event_id       uuid not null unique,         -- client-generated; makes retries/duplicates idempotent
  session_id     uuid references public.questionnaire_sessions (id) on delete cascade,
  response_id    uuid references public.questionnaire_responses (id) on delete cascade,
  name           text not null,
  occurred_at    timestamptz not null,         -- client clock, clamped server-side
  received_at    timestamptz not null default now(),  -- server clock (authoritative)
  path           text,
  question_key   text,
  section_key    text,
  props          jsonb not null default '{}'   -- never contains answer values
);
create index events_name_time_idx     on public.analytics_events (name, received_at desc);
create index events_response_idx      on public.analytics_events (response_id, name);
create index events_question_idx      on public.analytics_events (question_key, name);
create index events_session_time_idx  on public.analytics_events (session_id, received_at);
create index events_received_idx      on public.analytics_events (received_at desc);

-- ───────────── settings and retention ─────────────
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('retention_days',        '730'),
  ('abandon_after_minutes', '30'),
  ('collection_open',       'true');

-- Deletes responses (and, via cascade, answers/sessions/events) older than the retention window.
-- Intended for a scheduled job (pg_cron) or the admin Settings page. Returns rows deleted.
create function public.purge_expired_data() returns integer
language plpgsql security definer set search_path = public as $$
declare
  days integer;
  deleted integer;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'not authorised';
  end if;
  select (value #>> '{}')::integer into days from public.app_settings where key = 'retention_days';
  delete from public.questionnaire_responses where started_at < now() - make_interval(days => days);
  get diagnostics deleted = row_count;
  delete from public.participants p
   where not exists (select 1 from public.questionnaire_responses r where r.participant_id = p.id);
  delete from public.analytics_events where received_at < now() - make_interval(days => days);
  return deleted;
end $$;
