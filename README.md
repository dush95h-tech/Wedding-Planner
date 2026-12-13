# Everly — Wedding Planner

A responsive wedding planning workspace with Supabase authentication and a calm, editorial dashboard.

## Run locally

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and add your Supabase project URL and anon key to enable real email/password authentication. Without those values, the app runs in preview mode: any email/password opens the dashboard so the interface can be reviewed before Supabase is configured.

## Supabase setup

In Supabase Authentication, create the admin user with the intended email and password. Never commit the password or the `.env.local` file. Add the deployed app URL to Authentication → URL Configuration if you deploy it.
