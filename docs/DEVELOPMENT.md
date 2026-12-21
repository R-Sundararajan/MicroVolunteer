# Local development

Use Node.js 24, npm and Docker Compose. Node.js 22.16 or newer in the 22 line is also supported.

## Campus app

Copy `.env.example` to `.env` and run `docker compose up -d --wait`, `npm run db:migrate`, and `npm run dev`. Use `http://localhost:5173` as the browser origin. Mailpit captures verification messages at `http://localhost:8025`.

Set `CAMPUS_EMAIL_DOMAIN=example.test` and run `npm run db:seed` to create fictional requests on your loopback database. Sign in through Mailpit as `maya@example.test` and `arun@example.test` in separate browser profiles to try both sides. The seed is repeatable. `EMAIL_TRANSPORT=disabled` keeps browsing and the demo available when email capture is disabled.

| Local setting | Purpose |
| --- | --- |
| `DATABASE_URL` | App connection to the local PostgreSQL instance. |
| `DATABASE_DIRECT_URL` | Direct connection to the same database for migrations. |
| `APP_ORIGIN` | Browser origin. Default `http://localhost:5173`. |
| `CAMPUS_EMAIL_DOMAIN` | Allowed email domain. Default `ssn.edu.in`. Use `example.test` for fictional evaluation accounts. |
| `EMAIL_TRANSPORT`, `EMAIL_FROM` | The sample config points at local SMTP capture. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Mailpit uses loopback and port `1025`. |
| `ADMIN_EMAIL` | Optional verified account for report review. Set a fictional address under `example.test` for local evaluation. |
| `TEST_DATABASE_URL`, `BROWSER_DATABASE_URL` | Separate loopback databases ending in `_test`. Their application tables are cleared before their respective suites. |
| `BROWSER_EXECUTABLE_PATH` | Optional local Chrome executable. Otherwise install Playwright Chromium. |

Run `npm run build` to compile the client and server together. To run the built version, set `APP_ORIGIN=http://localhost:3000`, run `node server/dist/migrate.mjs`, and start with `npm start`.

## Verification commands

```sh
docker compose exec postgres createdb -U microvolunteer microvolunteer_test
docker compose exec postgres createdb -U microvolunteer microvolunteer_browser_test
```

Set the two test URLs in `.env` using the local Compose credentials and those database names.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run build:demo
```

`npm test -- tests/unit` runs the shared rules without PostgreSQL. Playwright runs the built application and an isolated SMTP inbox to verify both the backend and fictional demo workflows. The standalone front end builds separately into `client/dist-demo/`.
