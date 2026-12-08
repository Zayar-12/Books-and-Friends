# Books & Friends — Web

Responsive React + Vite web app for public, chapter-based reading sessions.
The app is installable as a PWA and caches its static app shell; it does not cache Supabase data or queue offline writes.

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. In the Supabase SQL Editor, run the migration files in `supabase/migrations` in filename order. For an existing project that has already run the initial migration, run only the newer migration files.
4. In Supabase Storage, create a public `avatars` bucket with a 2 MB file-size limit and allowed MIME types `image/jpeg`, `image/png`, and `image/webp`. Then run these policies in the SQL Editor:

   ```sql
   create policy "Users can read their own avatar objects"
   on storage.objects for select to authenticated
   using (
     bucket_id = 'avatars'
     and (storage.foldername(name))[1] = auth.uid()::text
   );

   create policy "Users can upload their own avatar objects"
   on storage.objects for insert to authenticated
   with check (
     bucket_id = 'avatars'
     and (storage.foldername(name))[1] = auth.uid()::text
   );

   create policy "Users can replace their own avatar objects"
   on storage.objects for update to authenticated
   using (
     bucket_id = 'avatars'
     and (storage.foldername(name))[1] = auth.uid()::text
   )
   with check (
     bucket_id = 'avatars'
     and (storage.foldername(name))[1] = auth.uid()::text
   );

   create policy "Users can delete their own avatar objects"
   on storage.objects for delete to authenticated
   using (
     bucket_id = 'avatars'
     and (storage.foldername(name))[1] = auth.uid()::text
   );
   ```

   Public bucket images can be viewed by anyone with their URL. These policies limit authenticated users' storage operations to their own user-ID folder.
5. Start the development server:

   ```sh
   npm run dev
   ```

The migration creates the tables, row-level security policies, and RPC functions required by the app. It does not use a service-role key. Email confirmation behavior is configured in Supabase Auth.

If session creation reports that `create_reading_session` is missing from the schema cache, verify the migration created the function, then run this in the Supabase SQL Editor:

```sql
NOTIFY pgrst, 'reload schema';
```

## Available scripts

- `npm run dev` — start Vite locally
- `npm run build` — type-check and create a production build
- `npm run lint` — run Oxlint
- `npm run preview` — preview the production build

The Supabase publishable key is intended for use in the browser. Keep privileged keys, such as a service-role key, out of all client files and environment variables prefixed with `VITE_`.

## Deploy to Vercel

1. Import this GitHub repository into Vercel. Leave the project root at the repository root; Vercel detects Vite automatically.
2. Set the build command to `npm run build` and the output directory to `dist`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as Vercel environment variables for the environments you use.
4. Deploy the project. In Supabase Auth URL Configuration, set the deployed site as the Site URL and add its URL to the allowed redirect URLs.

Use the Supabase publishable key only. Never add a service-role or secret key to Vercel client-side environment variables.
