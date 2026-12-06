# Books & Friends — Web

Responsive React + Vite web app for public, chapter-based reading sessions.
The app is installable as a PWA and caches its static app shell; it does not cache Supabase data or queue offline writes.

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. In the Supabase SQL Editor, run `supabase/migrations/202612060001_initial_schema.sql`.
4. Start the development server:

   ```sh
   npm run dev
   ```

The migration creates the tables, row-level security policies, and RPC functions required by the app. It does not use a service-role key. Email confirmation behavior is configured in Supabase Auth.

## Available scripts

- `npm run dev` — start Vite locally
- `npm run build` — type-check and create a production build
- `npm run lint` — run Oxlint
- `npm run preview` — preview the production build

The Supabase publishable key is intended for use in the browser. Keep privileged keys, such as a service-role key, out of all client files and environment variables prefixed with `VITE_`.
