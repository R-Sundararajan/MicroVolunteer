# SSN Youth Red Cross submission

MicroVolunteer · **Small acts. Real impact.**

December 2026 theme **Volunteers for a Better World – Spreading Kindness, Inspiring Change**

| Brochure item | Status |
| --- | --- |
| Main submission · public website URL | Pending publication approval. The static demo is prepared for evaluation. |
| Required evidence · public GitHub repository URL | [MicroVolunteer repository](https://github.com/R-Sundararajan/MicroVolunteer). The submission revision needs publication approval. |
| Optional evidence · BTS or demo video URL | [Local 69-second walkthrough](demo/microvolunteer-walkthrough.webm). A public video URL is pending publication approval. |
| Backup | A source ZIP accompanies the local handoff. |

The walkthrough and [screenshot gallery](../README.md#walkthrough-and-screenshots) use fictional data from the running app. The demo begins in the Explore feed, filters by available time, posts a photo-backed request, switches to a volunteer to accept and complete it, then switches back to confirm and review activity and impact.

## Standalone demo

```sh
npm ci
npm run build:demo
npm run preview:demo -- --host 127.0.0.1
```

Open `http://127.0.0.1:4173`. The output in `client/dist-demo/` has relative asset URLs and hash routes for project-site subpaths such as `/MicroVolunteer/#/demo/explore`. The bundle uses the existing demo data source and needs no API, PostgreSQL, Mailpit or external credentials.

After publication approval, the contents of `client/dist-demo/` can be supplied as the GitHub Pages site artifact. This site demonstrates fictional participation. The campus application’s verified accounts and database-backed moderation remain available through the full local setup.

## Backup archive

The source ZIP is built from the final Git revision. It contains source, migrations, lockfiles, documentation and deliberate submission evidence. Dependency folders, Git metadata, environment files, caches and database files are excluded.
