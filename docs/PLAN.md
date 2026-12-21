# MicroVolunteer implementation plan

The initial MVP is complete. The current phase is local refinement and YRC submission evidence. Render and Neon deployment work is suspended.

1. Establish the React/Vite and Express workspace, the Drizzle schema and migrations, verified-email sessions, and the responsive design system.
2. Build campus request discovery and creation, atomic claim and completion actions, bounded image processing, and private coordination.
3. Add activities, impact, report review, and a public interactive demo that uses fictional data in browser storage.
4. Run static checks, PostgreSQL integration tests, and desktop/mobile browser workflows. Document setup and package the single-service Render deployment.

## Architecture decisions

- One Node process serves the API and Vite build. Vite proxies the same API paths during local development.
- Campus state lives in PostgreSQL. The application uses a pooled connection and the migration runner uses a direct connection with an advisory lock to serialize deploys.
- Email verification exchanges a time-limited, single-use token from an email for an opaque session. Local email uses Mailpit and production uses an HTTPS transactional email API so deployment can use Render's free web service. The verified mailbox and optional phone are stored separately from profiles.
- Each lifecycle mutation is a conditional database update. Completion photos are written or cleared in the same transaction.
- The demo runs in browser storage with a fictional two-person workflow. The demo client does not call campus APIs. A separate authenticated development seed adds fictional evaluation requests only to loopback PostgreSQL.
- Impact counts confirmed requests. Completion rate uses completed divided by completed plus cancelled. Ongoing requests are excluded.
- Request photos, campus location and visible statuses follow the reporting patterns used by FixMyStreet. The Explore list and filters draw on Idealist's opportunity discovery. [FixMyStreet](https://www.fixmystreet.com/) · [Idealist](https://www.idealist.org/en/volunteer)
