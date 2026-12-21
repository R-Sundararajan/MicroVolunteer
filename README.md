# MicroVolunteer

**Small acts. Real impact.**

MicroVolunteer is a peer-to-peer volunteering platform for SSN College of Engineering. A student can post a small task, find help that fits a volunteer’s available time, and confirm the work when it is done. Every verified account can ask for help and volunteer.

Built for the December 2026 SSN Youth Red Cross challenge, “Volunteers for a Better World – Spreading Kindness, Inspiring Change.”

## Run locally

Use Node.js 24, npm and Docker Compose. Node.js 22.16 or newer in the 22 line is also supported.

```sh
npm ci
cp .env.example .env
docker compose up -d --wait
npm run db:migrate
npm run dev
```

On PowerShell, use `Copy-Item .env.example .env` for the copy step.

- Open [the application](http://localhost:5173). Use this exact origin when testing login.
- Open [Mailpit](http://localhost:8025) to read the verification link. Mailpit captures messages locally. It does not send them to the campus email system.
- Open [the interactive demo](http://localhost:5173/demo) without an account. It starts with fictional requests. Switch between Maya and Arun to accept a task, send completion, and confirm it. The Reset button restores the fictional fixtures in that browser.
- To try the campus workflow with fictional accounts, set `CAMPUS_EMAIL_DOMAIN=example.test` in the local `.env`, run `npm run db:seed`, and verify as `maya@example.test` or `arun@example.test` through Mailpit. The seed can be run repeatedly. Use this mode with a local evaluation database.

For a real local sign-in, use a campus address and an approved delivery provider. `EMAIL_TRANSPORT=disabled` keeps public browsing and the demo available while sign-in requests return an email-unavailable response.

## Architecture

React, TypeScript, Vite, Tailwind CSS and Lucide provide the responsive client. Express serves the JSON API, processed media, and the built client on one origin. PostgreSQL stores application data via Drizzle. Zod validates shared inputs. The public demo keeps its fictional state in browser storage and never calls the campus API.

Availability filters show open requests whose duration fits the selected time, excluding passed deadlines. PostgreSQL enforces the state and participant conditions for mutations, including simultaneous claims. The requester can confirm completion or return it to the assigned volunteer for more work. An assigned volunteer can release a claimed request. A requester can cancel it while open.

Request and completion images accept still JPEG, PNG and WebP up to 5 MB. Sharp decodes and re-encodes them as WebP with a maximum edge of 1,200 pixels. The database caps each processed image at 512 KiB. Public feeds use image URLs, and completion images require a participant’s session. Request and completion uploads are optional.

Verification links expire after 15 minutes and are consumed once. Server sessions expire after seven days. The requester's selected contact and the volunteer's profile preference are available only to the two participants while a request is claimed or awaiting confirmation. Verified users can report requests. An account whose verified email matches `ADMIN_EMAIL` can review reports at `/reports` and dismiss or hide the reported request. The Profile page links to report review for that account.

See [the implementation plan](docs/PLAN.md) and [the verification record](docs/PROGRESS.md).

## Environment

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Required. PostgreSQL connection string. Use the Neon pooled endpoint on Render. |
| `DATABASE_DIRECT_URL` | Required for migrations. Direct connection to the same database. |
| `APP_ORIGIN` | Browser origin, including scheme and port where applicable. The local default is `http://localhost:5173`. Production requires HTTPS. |
| `CAMPUS_EMAIL_DOMAIN` | Permitted domain, default `ssn.edu.in`. |
| `EMAIL_TRANSPORT` | `smtp`, `resend`, or `disabled`. |
| `EMAIL_FROM` | Required for SMTP or Resend. Use a provider-authorized sender in production. |
| `RESEND_API_KEY` | Required when `EMAIL_TRANSPORT=resend`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | SMTP configuration. Mailpit uses port `1025` without implicit TLS on loopback. |
| `SMTP_USER`, `SMTP_PASSWORD` | Optional matching pair for authenticated SMTP. |
| `ADMIN_EMAIL` | Optional verified campus address for report review. |
| `NODE_ENV`, `PORT`, `TRUST_PROXY_HOPS` | Render sets production mode and injects the port. The Blueprint sets one trusted proxy hop. Local defaults are development, `3000` and zero hops. |
| `TEST_DATABASE_URL`, `BROWSER_DATABASE_URL` | Dedicated loopback test databases ending in `_test`. The respective suite clears its tables before running. |
| `BROWSER_EXECUTABLE_PATH` | Optional path to a locally installed Chrome for the browser suite. Omit it to use Playwright’s Chromium. |

Keep live values in local environment files or provider environment settings.

## Neon and Render deployment

1. After launch authorization, push the reviewed branch to GitHub. Create a Neon database and copy the pooled and direct connection strings for the same branch and database. Keep the SSL settings Neon provides. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)
2. Configure an approved email provider. The supplied Blueprint uses Resend’s HTTPS API, so configure a verified sending domain and API key, and use an address on that domain for `EMAIL_FROM`. The sender domain and the permitted campus recipient domain are separate settings. [Resend sender setup](https://resend.com/docs/send-with-nodejs)
3. In Render, create a Blueprint from the GitHub repository and set `DATABASE_URL`, `DATABASE_DIRECT_URL`, `APP_ORIGIN`, `EMAIL_FROM`, `RESEND_API_KEY` and, if applicable, `ADMIN_EMAIL`. Use the actual Render HTTPS URL for `APP_ORIGIN`. The Blueprint uses a single free Node web service with automatic deploys disabled. [Render Blueprint reference](https://render.com/docs/blueprint-spec)
4. The build runs `npm ci --include=dev && npm run build`. Startup runs `node server/dist/migrate.mjs && npm start`. The migration uses the direct endpoint and a PostgreSQL advisory lock. The server starts only after migration succeeds. Render checks `GET /api/health` for database-backed readiness. [Render health checks](https://render.com/docs/health-checks)
5. On the deployed URL, try `/demo`, then send a verification link to an authorized campus mailbox and complete a campus request with two verified accounts. Check that both participants can coordinate and confirm completion. Keep development seed data outside the live database.

To verify a built release locally, run `npm run build`, set `APP_ORIGIN=http://localhost:3000` in local configuration, then run `node server/dist/migrate.mjs` and `npm start`. Open [the built application](http://localhost:3000).

Drizzle migrations are checked in. Generate new migrations with `npm run db:generate -- --name=describe_change` and review the SQL before applying it. For the MVP, apply additive schema changes ahead of code that depends on them.

## Checks

```sh
docker compose exec postgres createdb -U microvolunteer microvolunteer_test
docker compose exec postgres createdb -U microvolunteer microvolunteer_browser_test
```

In `.env`, set the two test URLs to point at those databases using the local Compose credentials. Then run:

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Use `npm test -- tests/unit` to run validation and transition unit tests without PostgreSQL. The browser suite starts the built app and an isolated SMTP inbox on loopback. It runs the request lifecycle and demo on desktop and mobile viewports.

## MVP limitations

- Render’s free instances can sleep after idle time, causing a slow first request. [Render free instance limits](https://render.com/docs/free)
- Campus contact takes place by email or phone. Personal information and unsafe activity checks combine simple text rules, posting guidance and human report review.
- The rate limiter is in process. The public demo uses fictional profiles and uses supplied sample photographs. Uploads can be exercised in the verified campus workflow.
- Completion rate is confirmed completions divided by completed plus cancelled requests. Requests still open, including past-deadline requests awaiting cancellation, and hidden requests are excluded. Time contributed uses the original request estimates.
