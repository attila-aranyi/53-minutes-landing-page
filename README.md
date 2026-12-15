# Fifty-Three Minutes landing page

The public site at https://fifty-three-minutes-landing.vercel.app.

- `index.html` and `media/` are the v7 page (garden scene, Process Studio film).
- The Sanity CMS and booking form are on the `cms` branch, in review, not switched on. See `docs/CMS.md` there.

## History

This repository was split out of `attila-aranyi/process` on 2026-12-15. The site never shared history with Process Studio: it lived on an orphan branch there (`claude/project-thread-u515po`, commit 7786bef) and the CMS on top of it (`claude/project-thread-vc7r16`, commit 86e357a, PR 21). Both commits are kept here unchanged.

## CI

`.github/workflows/ci.yml` runs one job of about a minute: the static files are present, then `npm test` and `npm run build` and the Studio type check once those files exist. It runs for free while the repository is public. If it is private, it only runs when the repository variable `CI_ON_PRIVATE` is `true`.

## Deploying

Vercel project `fifty-three-minutes-landing` (team sitc's projects). Pushes to `main` deploy to production once the project is connected to this repository; pull requests get preview deployments.
