# MedLink Egypt

Static, bilingual healthcare recruitment screens connected to Supabase. The
HTML files remain at the project root so existing page URLs and navigation
continue to work without a build step.

## Project layout

```text
HealthcarePlatform/
├── index.html, sign-in.html, ...     Screen entry points
├── scripts/
│   ├── app.js                        Shared navigation
│   ├── supabase-config.js            Browser-safe project settings
│   ├── supabase-client.js            Supabase client
│   ├── supabase-auth.js              Sign-in and registration
│   └── supabase-screen-data.js       Screen data and actions
├── styles/
│   └── app.css                       Shared screen navigation styling
├── assets/                           Local images and illustrations
└── supabase/
    ├── config.toml
    ├── migrations/                   Database schema and RLS
    └── README.md
```

## Run locally

Serve the project over HTTP so browser modules and Supabase requests work:

```powershell
# Run from the project root
python -m http.server 8000
```

Then open `http://localhost:8000`. Configure the project URL and publishable
key in `scripts/supabase-config.js`; never put a `service_role` or secret key
in browser code.

See [Supabase setup](./supabase/README.md) for database and authentication
configuration.
