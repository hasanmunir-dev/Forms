-- Respondent identity. Participants now give a name and email at the start.
--  * email_key is the NORMALISED email (lower-case, +tag stripped, gmail dots removed);
--    its unique index guarantees one participant, and so one response, per email.
--  * Answers are no longer autosaved to the database: drafts live in the browser and the
--    whole questionnaire is sent once, on submit.
alter table public.participants add column if not exists full_name text;
alter table public.participants add column if not exists email text;
alter table public.participants add column if not exists email_key text;

create unique index if not exists participants_email_key_uidx
  on public.participants (email_key) where email_key is not null;
