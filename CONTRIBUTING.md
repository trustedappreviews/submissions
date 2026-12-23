# Contributing an App Submission

Thank you for submitting an app to Trusted App Reviews.

## Checklist before opening a PR

- [ ] Add **one** file per app at `apps/<lowercase-slug>.json` (for example, `apps/my-app.json`).
- [ ] Provide a real, publicly accessible `appleUrl` and/or `playUrl`.
- [ ] Pick one valid `category` slug from `schema/app-submission.schema.json`.
- [ ] Write a factual, plain-text `useCase` (10–160 characters, no promotional hype or HTML).
- [ ] Do not include `website`, `badge`, `iconUrl`, or `screenshots` fields — store media is fetched live, and websites/badges are verified on the site after publication.
- [ ] Run `node scripts/validate.mjs` locally and ensure all checks pass.

## After merge

- Merged PRs trigger the `Sync Merged Submissions` workflow, which sends a signed batch request to the Trusted App Reviews intake API.
- Depending on current directory moderation settings, your listing is either queued for moderator review or published immediately with store-verified facts.
- To add your official website, claim ownership, and optionally enable the dofollow `"Featured on Trusted App Reviews"` badge, sign in on the Trusted App Reviews website once your listing is live.
