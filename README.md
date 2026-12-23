# MicroVolunteer

**Small acts. Real impact.**

[Try the public YRC demo](https://microvolunteer-yrc.vercel.app)

Students often need a hand with tasks such as sorting books for a campus drive or carrying supplies. The people nearby who could help may have only a few minutes between classes and no easy way to find those requests.

MicroVolunteer connects students at **SSN College of Engineering** through small, time-bounded requests. It was built for the December 2026 SSN Youth Red Cross challenge, **“Volunteers for a Better World – Spreading Kindness, Inspiring Change,”** to make everyday acts of kindness easier to offer and coordinate.

[Open the interactive demo](https://r-sundararajan.github.io/MicroVolunteer/) · [Watch the 69-second walkthrough](https://r-sundararajan.github.io/MicroVolunteer/demo/microvolunteer-walkthrough.webm)

![MicroVolunteer landing page](docs/screenshots/desktop-landing.webp)

## How it works

1. **Post** a request with a campus location, estimated duration, and optional photo.
2. **Find and accept** an open task that fits 5, 15, 30, or 60 minutes. The assigned volunteer and requester can then see each other’s contact method.
3. **Complete and confirm** the task. The volunteer can attach a completion photo, and the requester confirms the result or asks for more work.

The campus app also supports campus-email verification, activity history, request reports, and impact calculated from confirmed activity. The interactive demo mirrors the key workflows with fictional accounts and browser-local data.

## Walkthrough and screenshots

Follow the book-swap request from discovery to confirmation in three short clips from the running demo.

| Clip | What it shows |
| --- | --- |
| [Browse and filter · 0:04–0:15](https://r-sundararajan.github.io/MicroVolunteer/demo/microvolunteer-walkthrough.webm#t=4,15) | Find open tasks that fit a 15-minute break. |
| [Post and accept · 0:15–0:37](https://r-sundararajan.github.io/MicroVolunteer/demo/microvolunteer-walkthrough.webm#t=15,37) | Attach a photo, switch to the volunteer account, and see the assigned contact after accepting. |
| [Complete and review impact · 0:37–1:09](https://r-sundararajan.github.io/MicroVolunteer/demo/microvolunteer-walkthrough.webm#t=37,68.88) | Submit completion, confirm as the requester, and review activity and impact. |

[Recorded walkthrough in the repository](docs/demo/microvolunteer-walkthrough.webm) · [Submission checklist](docs/SUBMISSION.md)

The screenshots come from the running application. Demo accounts, requests and activity figures are fictional.

| Explore | Post a request |
| --- | --- |
| ![Desktop Explore request list and availability filters](docs/screenshots/desktop-explore.webp) | ![Desktop request creation form with an attached photo](docs/screenshots/desktop-create-request.webp) |

| Request details | My activities |
| --- | --- |
| ![Accepted request with fictional contact information](docs/screenshots/desktop-request-details.webp) | ![Desktop activity history](docs/screenshots/desktop-my-activities.webp) |

| Community impact | Profile |
| --- | --- |
| ![Desktop community impact dashboard with fictional activity](docs/screenshots/desktop-impact.webp) | ![Desktop fictional demo profile](docs/screenshots/desktop-profile.webp) |

| Mobile request feed | Mobile request creation |
| --- | --- |
| <img src="docs/screenshots/mobile-explore.webp" width="300" alt="Mobile Explore with the 15-minute filter selected"> | <img src="docs/screenshots/mobile-create-request.webp" width="300" alt="Mobile request creation with a fictional request and photo"> |

## Run locally

Use Node.js 24 and npm.

### Interactive demo

```sh
npm ci
npm run build:demo
npm run preview:demo -- --host 127.0.0.1
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Start as **Maya Nair**, post a request and attach a sample photo, then use **View as** to accept and complete it as **Arun Kumar**. Switch back to Maya to confirm and see the result in **My activities** and **Community impact**. **Reset** restores the sample data. The [static preview guide](docs/SUBMISSION.md#standalone-demo) explains the build output.

### Full local campus app

With Docker Compose running:

```sh
npm ci
cp .env.example .env
docker compose up -d --wait
npm run db:migrate
npm run dev
```

On PowerShell, use `Copy-Item .env.example .env` for the copy step. Open [the app](http://localhost:5173) and [the local Mailpit inbox](http://localhost:8025). To test with fictional accounts, set `CAMPUS_EMAIL_DOMAIN=example.test` in `.env`, run `npm run db:seed`, and verify `maya@example.test` or `arun@example.test` through Mailpit. [Local developer guide](docs/DEVELOPMENT.md)

## Stack

React, TypeScript, Vite, Tailwind CSS and Lucide on the client. Express, PostgreSQL, Drizzle, Zod and Sharp on the server. Docker Compose and Mailpit support local development. Vitest and Playwright cover validation, database behaviour and browser workflows.

## Known limitations

- The demo simulates accounts and contact sharing in one browser. It records reports locally and has a small storage limit for uploaded photos.
- The public site hosts the fictional demo. The campus app runs locally with PostgreSQL and Mailpit for email verification.
- Report review is manual. Each request supports one assigned volunteer, one request photo and one optional completion photo.
- Completion rate counts confirmed tasks among completed and cancelled requests. Contributed time uses request estimates.

[Verification record](docs/PROGRESS.md) · [Architecture plan](docs/PLAN.md)
