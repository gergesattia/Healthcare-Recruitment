# MedLink Egypt — Healthcare Recruitment Platform

Bilingual (Arabic RTL / English LTR) two-way healthcare recruitment platform built with static HTML/Tailwind CSS, modular ES JavaScript, Supabase (Auth, PostgreSQL, RLS, Storage), and Vercel Serverless Functions.

## Project Structure

```text
HealthcarePlatform/
├── api/
│   └── ats-review.js                 # Vercel Serverless Function (OpenRouter/Gemini/OpenAI ATS evaluator)
├── assets/                           # Static SVG icons & avatars
├── scripts/
│   ├── core/
│   │   └── ui.js                     # Shared UI feedback, formatting, and DOM helpers
│   ├── modules/
│   │   └── admin.js                  # Admin console module (stats, charts, users, specialties, verification)
│   ├── app.js                        # Global navigation & localStorage AR/EN language persistence
│   ├── ats-review.js                 # Background PDF/DOCX structure analyzer & ATS report UI
│   ├── supabase-auth.js              # Email/password & Google OAuth authentication
│   ├── supabase-client.js            # Supabase JS client initialization
│   ├── supabase-config.js            # Public Supabase URL & publishable key
│   └── supabase-screen-data.js       # Page router & public/seeker/employer/messaging workflows
├── styles/
│   └── app.css                       # Global RTL rules, mobile header polish, responsive overrides
├── supabase/
│   └── migrations/                   # Ordered PostgreSQL schema, RLS policies & feature migrations
├── vercel.json                       # Serverless function timeout & security headers
└── *.html                            # 14 application screens (root URLs preserved)
```

## Screens (14 HTML Pages)

- **Public**: `index.html`, `job-details.html`, `sign-in.html`, `gui.html`
- **Job Seeker Portal**: `profile.html`, `applications.html`, `ats-review.html`
- **Employer Portal**: `employer-dashboard.html`, `talent-search.html`
- **Shared Messaging**: `messages.html`
- **Admin Console**:
  - `admin-management.html` — KPIs, Supply vs Demand Charts (Chart.js), Actionable Insights & Reports
  - `admin-users.html` — Dedicated User Accounts & Role Control (search, filter, suspend/reactivate)
  - `admin-specialties.html` — Dedicated Medical Specialties Directory (full CRUD)
  - `admin-verification.html` — Organization Verification Queue & Audit Logs

## Supabase Migrations (run in order)

1. `20261217150000_initial_schema.sql`
2. `20261217150100_row_level_security.sql`
3. `20261218120000_complete_rls_and_workflows.sql`
4. `20261218223329_harden_trigger_functions_search_path.sql`
5. `20261218223547_fix_insert_returning_select_policies.sql`
6. `20261223173500_cv_reviews.sql` — Monthly ATS CV reviews (`UNIQUE (user_id, review_month)`)
7. `20261224103500_grant_specialties_delete.sql` — Admin `DELETE` grant on `specialties`

## Environment Variables (Vercel)

- `OPENROUTER_API_KEY` *(secret)* — AI key for `/api/ats-review`
- `OPENROUTER_MODEL` *(optional)* — defaults to `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`
- `SUPABASE_SERVICE_ROLE_KEY` *(optional)* — `/api/ats-review` works with user JWT + RLS if omitted
