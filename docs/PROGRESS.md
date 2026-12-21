# Progress

## Completed

- Workspace configuration and version-controlled PostgreSQL migration.
- Responsive landing, Explore, request creation, details, activities, profile and community impact.
- Verified-email authentication, private coordination and lifecycle transitions.
- Image validation and PostgreSQL storage. Optional completion images are participant-only.
- Report submission and restricted review.
- Isolated fictional browser demo and idempotent development seed.
- Docker Compose, Neon and Render setup instructions.

## Verification

- Clean lockfile install, TypeScript checking, linting and production build passed. Vite reports non-blocking annotation warnings from Zod during bundling.
- Vitest passed 24 tests against the shared rules and a disposable native PostgreSQL 17 database. Coverage includes input validation, domain and session checks, one-time verification, simultaneous claims, image validation and metadata removal, contact and image authorization, transitions, impact calculations, moderation and demo isolation.
- Playwright passed six end-to-end workflows on desktop Chrome at 1440 × 960 and a Pixel 7 viewport. Both ran verified sign-in against a loopback SMTP inbox, filtered discovery, posting and accepting a request, private coordination, proof image uploads, rework, confirmation, activity and impact pages, report review, and the demo. The demo tests observed zero calls to the campus API.
- The built migration command ran twice against local PostgreSQL 17 and the fictional seed ran twice. Docker Compose configuration validated. The workflow tests used the native PostgreSQL instance and test SMTP server because Docker Desktop was stopped.
- The production npm audit returned zero known vulnerabilities at verification time.

## Pending before campus launch

- Select an approved production sender and confirm the campus email domain and moderator email. The default domain is `ssn.edu.in`.
- Authorize publishing the repository and provisioning Neon and Render, then configure production secrets through the providers.
- Verify live campus delivery and run the deployment smoke checks from the README.

## Known limitations

The free Render plan can have cold starts. Moderation is a manual report queue and rate limits are maintained within the Express process. Demo content is fictional and demo uploads are omitted.
