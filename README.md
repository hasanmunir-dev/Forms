# Research Questionnaire & Analytics Platform

Data collection and analytics for the study **"The Impact of Generative AI Tools on the Quality of Technical Documentation: A Survey of Software Developers in Pakistan"**.

- **Participant survey** (`/`): name + email → one-question-at-a-time questionnaire → review → submit. 30 questions, configuration-driven, with skip logic. Drafts are kept in the browser per email and sent to Supabase only on submit; one submission per email.
- **Admin console** (`/admin`): KPIs, funnel, drop-off, question-level statistics, response browser with respondent name/email, CSV export, retention settings.
- **Behavioural analytics**: first-party event log with per-question active-time measurement; GA4, PostHog and GTM (answer-free, no personal data).

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind 4 · shadcn/ui-style components · React Hook Form + Zod · Supabase (Postgres, Auth, RLS) · Recharts · TanStack Table v9.

## Start here

1. [docs/SETUP.md](docs/SETUP.md) — environment variables, migrations, first admin, deployment, analytics definitions, limitations.
2. [docs/QUESTIONNAIRE.md](docs/QUESTIONNAIRE.md) — the 30 questions, their mapping to RQ1–RQ4, and why each added question exists.

## Layout

```
src/config/questionnaire.ts      the questionnaire (edit this, not components)
src/config/study.ts              title, intro, consent text and version
src/config/author.ts             footer details (name, links)
src/lib/questionnaire/           types, skip logic, Zod validation (shared client + server)
src/components/questionnaire/    config-driven renderer, step, review, runner
src/lib/tracking/                question timer, tracker, consent, GA4/PostHog forwarding
src/app/api/                     session, response lifecycle, events, admin CSV export
src/lib/analytics/compute.ts     every dashboard number (pure, unit-tested)
src/lib/admin/                   admin auth (data access layer) and data loading
supabase/migrations/             schema + RLS
tests/                           npm test
```

## Commands

```bash
npm run dev | build | start
npm test                    # unit tests
npm run typecheck && npm run lint
npm run docs:questionnaire  # regenerate docs/QUESTIONNAIRE.md from the config
```
