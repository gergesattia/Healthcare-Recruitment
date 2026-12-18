# Supabase setup

## Database

Create a Supabase project, then apply all migrations in `supabase/migrations/` in chronological order:
1. `20261217150000_initial_schema.sql`
2. `20261217150100_row_level_security.sql`
3. `20261218120000_complete_rls_and_workflows.sql` (adds organization creation/verification RPCs, employer & candidate updates on applications/interviews/offers, skills/specialties inserts, notification triggers, and CV storage access for hiring employers)

With the Supabase CLI:

```powershell
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Or copy and run each migration file inside **Supabase Dashboard → SQL Editor** in order.

The schema uses Supabase Auth for credentials; `public.users` stores account
metadata only. Row-level security is enabled for every application table, and
uploaded CVs and verification files use a private Storage bucket.

## Browser client

Copy the Project URL and the publishable key from **Project Settings → API** to
`../scripts/supabase-config.js`. A publishable key (or legacy `anon` key) is designed for
browser use; never put a `service_role` or secret key in this file.

For email OTP registration, configure the Supabase email template to include
the six-digit `{{ .Token }}` value. Phone OTP also requires an SMS provider in
the Supabase dashboard. Configure the local and deployed app URLs in Supabase
Auth's URL settings.

## Email OTP rate limits

Supabase's built-in email service is limited to two Auth emails per hour per
project and is intended for testing. If Auth returns `email rate limit
exceeded`, wait for the quota to reset rather than repeatedly requesting codes.
For regular use, configure a custom SMTP provider under **Authentication →
SMTP Settings**, then review the email limits under **Authentication → Rate
Limits**. Keep SMTP credentials in the Supabase dashboard, never in browser
code. See the [Supabase rate-limit guide](https://supabase.com/docs/guides/auth/rate-limits)
and [custom SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp).

The administrator screens require assigning the `admin` role to a trusted
account manually in the Supabase SQL Editor. Do not expose admin role assignment
to the public browser client.
