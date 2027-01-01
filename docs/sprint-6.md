# ATLANTECH Front-end: Sprint 6 Summary

**Sprint:** 6 (Entry window to confirmed plan, quality and the production build) · **Date:** 2027-01-01
**Repo:** [Atlantech-project/project-frontend](https://github.com/Atlantech-project/project-frontend) · **Owner:** Moustafa (front-end)
**Result:** all Sprint 6 front-end tasks are done and merged into `develop`. The API contract is at 1.43.0. Every page was previewed in EN and AR before its PR.

## Tasks

| Task | What was delivered | PR |
|---|---|---|
| FE-057 | P-37 Entry window review at `/berthing/requests/:id/entry-window`: the Part 1 result, the proposed windows with confirm and reject, recompute and reopen. API contract 1.42.0 with every new `message_key` translated | #86 |
| FE-059, FE-061 | P-38 Recommendation review at `/berthing/requests/:id/recommendation`: berth, time and tug/pilot plan, version picker, Regenerate, and Confirm plan. The recommendation is never prefetched (each GET records a review) | #87 |
| P-36 | "Vessel departed" on a request with a confirmed plan (`POST /departure`, no reason), in its own panel | #88 |
| FE-101, FE-102, FE-103 | Quality tests: every mock route and every contract `errors.*` key checked against the contract; the role matrix (every role × every signed-in route, menu links never point to a refused page); error states for 401, 403, 409, 422, 426, network and proxy bodies in EN and AR | #89 |
| FE-115 | Production build: `Dockerfile` (Node build with checksums, then nginx), `deploy/nginx.conf.template` (API and SSE proxy, long cache for assets, SPA fallback), CI job that builds and runs the image | #90 |
| FE-062 | P-39 Operational Plans at `/plans`: search, status, terminal and date filters; Port Staff opens the request from a plan; terminal roles see only their terminal. API contract 1.43.0 | #95 |
| Carry-over | P-23 Users: role and terminal filters now sent to the server (`GET /users?role=&terminal_id=`) instead of filtering in the browser | #96 |

## UI fixes

| Fix | PR |
|---|---|
| Back links get an arrow | #91 |
| Long dialogs fit the screen and scroll inside; Change Tug marks the tug linked now | #92 |
| Checkboxes and radio buttons in the app's own style | #93 |
| Front-end audit (about 35 screens in EN and AR): yard grid row tint, productivity dates | #94 |
| Sidebar labels stay on one line at the same 232px width | #97 |
| Dates and times use the app's own picker (`AtlDateInput`) instead of the browser's, on all 15 fields | #98 |
| Toast icon and close button centred on the message | #99 |

## Decisions taken this sprint

- **API first, as before:** when Figma and the API differ, the page follows the API.
- **No browser controls:** selects, checkboxes, radios and date/time fields all use the app's own components. `AtlInput` with `type="date"`, `"datetime-local"` or `"time"` opens `AtlDateInput`; values keep the native string formats.
- **Every PR to `develop`:** pages that built on each other said so in their PR and were merged in order.
- **Sidebar width stays 232px** (a wider sidebar was rejected); the padding was tightened instead.

## Backend on Moustafa's PC

The backend was updated to `develop` 1bf48dd (contract 1.43.0: plans list, users role and terminal filters, a departure-ready demo request). No new migrations. The demo reseed for that request waits for Moustafa's OK, since it wipes the local database.

## Numbers

- 14 PRs merged this sprint (#86 to #99)
- 1315 automated tests in 58 files, all passing
- API contract moved from 1.30.0 to 1.43.0

## Open items for Sprint 7

- Regenerate on the real AI service is in backend review (project-ai #109); it works on the mocks.
- Reseed the local database for the departure demo when Moustafa asks.
- The backend asked for our OK on CT-05 v1.2 and CT-20 v1.3.
- Sprint 7 pages wait on backend Sprint 6 tasks (P-18, P-19 notifications, P-21, P-40, P-41, P-42, P-44, P-47, P-50, P-51).
- Times on the pilot schedule and safety pages still use the browser time; switch to port local time (DEC-45) when a port-time helper exists.
