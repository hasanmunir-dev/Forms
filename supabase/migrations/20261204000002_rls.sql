-- Row Level Security.
-- Strategy: deny by default. `anon` gets NOTHING. `authenticated` users can read
-- research data only if their profile role is 'admin'. Participants never touch
-- the database directly: the Next.js server writes with the service-role key.

alter table public.profiles                enable row level security;
alter table public.questionnaires          enable row level security;
alter table public.questionnaire_sections  enable row level security;
alter table public.questions               enable row level security;
alter table public.question_options        enable row level security;
alter table public.participants            enable row level security;
alter table public.questionnaire_responses enable row level security;
alter table public.question_answers        enable row level security;
alter table public.questionnaire_sessions  enable row level security;
alter table public.analytics_events        enable row level security;
alter table public.app_settings            enable row level security;

-- Remove default grants, then grant only what admins need (RLS still filters rows).
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on function public.purge_expired_data() from public, anon;
revoke execute on function public.is_admin() from public, anon;

grant select on public.profiles, public.questionnaires, public.questionnaire_sections,
  public.questions, public.question_options, public.participants,
  public.questionnaire_responses, public.question_answers,
  public.questionnaire_sessions, public.analytics_events, public.app_settings
  to authenticated;
grant update on public.app_settings to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.purge_expired_data() to authenticated;

-- A user can always read their own profile (needed to resolve their role).
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles: admins read all" on public.profiles
  for select to authenticated using (public.is_admin());

-- Everything else: admins only.
create policy "admin read" on public.questionnaires          for select to authenticated using (public.is_admin());
create policy "admin read" on public.questionnaire_sections  for select to authenticated using (public.is_admin());
create policy "admin read" on public.questions               for select to authenticated using (public.is_admin());
create policy "admin read" on public.question_options        for select to authenticated using (public.is_admin());
create policy "admin read" on public.participants            for select to authenticated using (public.is_admin());
create policy "admin read" on public.questionnaire_responses for select to authenticated using (public.is_admin());
create policy "admin read" on public.question_answers        for select to authenticated using (public.is_admin());
create policy "admin read" on public.questionnaire_sessions  for select to authenticated using (public.is_admin());
create policy "admin read" on public.analytics_events        for select to authenticated using (public.is_admin());
create policy "admin read" on public.app_settings            for select to authenticated using (public.is_admin());
create policy "admin update" on public.app_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Prevent privilege escalation: nobody can modify profiles through the API.
-- (No insert/update/delete policies and no grants exist for profiles; promote admins via SQL.)
