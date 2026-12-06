# Gérer Build Studio Website

Public one-page landing site for **Gérer Build Studio**, built with Vite, React, TypeScript, and Supabase (`gerer-build-studio`).

## Local development

```bash
npm install
cp .env.example .env.local
# Fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

## Supabase setup

The SQL migration in `supabase/migrations/20261206000000_website_forms.sql` creates:
- `public.demo_requests`
- `public.waitlist_signups`

Both tables enforce Row Level Security with public `INSERT`-only policies for `anon` and `authenticated` roles (no public `SELECT`, `UPDATE`, or `DELETE` on visitor submissions).

## Netlify deployment

Connected to GitHub for continuous deployment (`netlify.toml` builds with `npm run build` and publishes `dist`). Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Netlify environment variables.
