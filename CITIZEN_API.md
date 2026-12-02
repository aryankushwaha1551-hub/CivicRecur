# Citizen and officer API for Gemini Hydrogen

Use Supabase Auth email/password. Read the dedicated project URL and **publishable** key from `GET /api/complaints?scope=config`, which responds with `{url, publishableKey}`. Enable email confirmation and configure the production site and local development callback URLs in Supabase. Handle the confirmation step before requesting complaint data. Use the signed-in session's access token as `Authorization: Bearer <access_token>` for each complaint request. Render all complaint fields as text. App UI may expose an officer view after the officer GET succeeds. The server and Postgres both check officer membership.

| Request | Body or query | Success |
| --- | --- | --- |
| `POST /api/complaints` | JSON `{"district":"Bhopal","category":"water","area":"Example Ward","description":"The public standpipe has stopped working."}` | 201 `{"complaint": {...}}` with a database-generated UUID `reference` |
| `GET /api/complaints` | Optional `offset` for 50-row pages | 200 `{"complaints":[...]}` with the citizen's own complaints, including when the account also has an officer role |
| `GET /api/complaints?scope=officer` | Optional `district`, `category`, `status`, `offset` | Same shape for the officer queue. Requires an active database membership. |
| `PATCH /api/complaints` | JSON `{"reference":"<uuid>","status":"under_review"}` | 200 with updated complaint. The database writes the status event in the same transaction. |

Rows contain `reference`, `district`, `category`, `area`, `description`, `status` and `created_at`. Districts are Bhopal, Indore and Sehore. Categories are water, electricity, roads and sanitation. Status moves from `submitted` to `under_review` to `in_progress` to `resolved`. Repeating the current status is idempotent. Enter area names of 2–100 characters and descriptions of 10–1,000 characters. Hindi and English are accepted. Ask users for a neighborhood or ward and avoid names, exact addresses or contact details.

Errors have a single `error` code. Handle 400 validation, 401 expired or missing token, 403 officer role required, 404 reference unavailable, 409 invalid transition, 413 size, 415 content type, 429 five submissions per account per rolling hour, and 503 service unavailable. A 503 provides no confirmation of a save. Refresh history before retrying if the original request timed out.

Keep the six-screen intelligence view on its existing synthetic dataset. Citizen complaints belong in authenticated history and the officer queue. Public analytics and Gemini continue to receive synthetic evidence. CivicRecur is an independent prototype.

Set server-side `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` on Vercel and in ignored `.env.local` for development. The dedicated CivicRecur project already has the complaint tables. The browser uses Supabase Auth for session refresh and sign-out. The queue and status routes verify the email confirmation and the current database membership for each request.

## First citizen and officer account

Google sign-in uses the same Supabase sessions and membership checks as email sign-in. The Google Cloud authorized redirect URI is `https://ejeqyaltaxzcsryitxts.supabase.co/auth/v1/callback`. Supabase redirects the browser back to `https://civicrecur.vercel.app/` or the allowlisted localhost origin used to start the flow. Complete the redirect in the same browser so the SDK can exchange the authorization code using its PKCE verifier. The selected workspace only controls navigation.

1. In the CivicRecur Supabase dashboard, enable email/password and keep email confirmation on. Set **Authentication → URL Configuration → Site URL** to the deployed app origin and allow the exact local or preview origin plus `/` for testing. For unrestricted citizen signup, configure custom SMTP. The default sender can only deliver to organization members. [Supabase SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp)
2. Run `pnpm.cmd dev --host localhost` and open `http://localhost:5173/` if testing locally. Allow that exact redirect URL in Supabase. Choose **Citizen → Create a citizen account**, enter your email and password, confirm the email, then use **Citizen → Sign in**. The account starts with citizen permissions.
3. As a Supabase project administrator, open **Authentication → Users**. Verify the email and confirmation timestamp against the intended officer. Copy the account's UUID. In the SQL Editor run the following with that UUID.

```sql
insert into public.civic_officers (user_id)
select id from auth.users
where id = 'REPLACE-WITH-VERIFIED-AUTH-USER-UUID'::uuid
  and email_confirmed_at is not null
on conflict (user_id) do nothing
returning user_id;
```

An inserted row returns the UUID. If there is no result, check the user's confirmation and whether the membership already exists. Open **Officer / Admin Dashboard** and sign in with that account. To revoke, an administrator removes that UUID from `public.civic_officers`. The next queue or status request checks the new permissions. The operation uses the project's SQL Editor and your dashboard session.
