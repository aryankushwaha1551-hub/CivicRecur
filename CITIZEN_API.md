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

Set server-side `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` on Vercel and in ignored `.env.local` for development. Apply the dedicated project migration before enabling the UI. A project administrator grants an officer role by inserting the officer's Auth UUID into `public.civic_officers` through the SQL editor. Remove the row to revoke officer access. Keep all administrative keys in Supabase.
