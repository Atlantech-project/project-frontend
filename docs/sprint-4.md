# ATLANTECH Front-end: Sprint 4 Summary

**Sprint:** 4 (Port setup, pilots and safety constraints) · **Date:** 2026-12-04
**Repo:** [Atlantech-project/project-frontend](https://github.com/Atlantech-project/project-frontend) · **Owner:** Moustafa (front-end)
**Result:** all Sprint 4 front-end tasks are done and merged into `develop`, with the API contract at 1.21.0. The pages were checked by Moustafa against the real backend (`develop`, Docker).

## Tasks

| Task | What was delivered | PR |
|---|---|---|
| FE-047 | P-26 Port Profile and Navigation Channel: port details, the port boundary and the channel waypoints edited as a points table (shared `AtlPointsTable`) | #50 |
| FE-048 | P-27 Terminal Management: list, create and edit a terminal with its boundary points, activate and deactivate | #51 |
| FE-049 | P-28 Berth Management: list and edit berths with name, depth and depth datum, shared berths picked by terminal checkboxes, Activate, Deactivate and Maintenance actions | #52 |
| FE-051 | P-62 Operational Settings: the port settings tab (built over `GET /port-settings`) and the Port Shifts tab (list, add, edit, activate, deactivate) | #53 |
| FE-066 | P-43 Pilot Roster with three tabs: Pilots, Schedule (by port shift) and Rank Limits. Read-only for the Marine Safety Officer | #54 |
| FE-076 | P-59 Safety Constraints: list with state and type filters, create and edit (only the end time while active), Close, the hard-limit warning, and Tide Sets (list and activate). API contract updated to 1.21.0 | #56 |
| Carry-over | P-23 Users role filter, done in the browser (loads every user page, then filters) | #55 |

## Decisions taken this sprint

- **API first:** when Figma and the API differ, the page follows the API. Figma parts with no API were left out: the licence bar on P-27 and P-28, cargo types on P-27, the confirmed-plan count on P-28, deviation thresholds and the plan-notice schedule on P-62, availability and summary cards on P-43, the notes field and vessel-type picker on P-59.
- **Pilot ranks** are the API's three: FIRST, SECOND and THIRD.
- **Safety constraint states** (Active, Upcoming, Expired) come from the server. There is no delete: an active constraint is closed instead.
- **Map:** P-26 and P-27 show the points as tables for now. A Leaflet map was built and then held back (branch `feature/port-map`, PR #57 closed) until the backend seeds realistic Damietta coordinates. The backend team has a report with the corrections and their sources.
- **Correction to the Sprint 3 summary:** the licence bar is future work, and the Users role filter did not need the backend (done in #55). Only the Users terminal filter still needs a backend filter.

## Backend on Moustafa's PC

The backend was updated to the latest `develop` (d9ed1bf, with safety constraints and tide sets, project-backend PR #91) and runs with Docker: `docker compose --profile server up -d --build`, API at `http://localhost:8000`. The tide set seeder was run locally.

## Numbers

- 7 PRs merged this sprint (#50 to #56), 6 tasks and one carry-over done
- 513 automated tests, all passing; CI green on every PR

## Open items for Sprint 5

- Port map: reopen `feature/port-map` once the backend fixes the seed coordinates.
- Users terminal filter: waits for a backend filter.
- P-19 Notifications (the header bell is not active yet) and the SSE live updates (CT-05).
- "Today" on the pilot schedule and safety times use the browser time; switch to port local time (DEC-45) when a port-time helper exists.
