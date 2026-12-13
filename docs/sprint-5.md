# ATLANTECH Front-end: Sprint 5 Summary

**Sprint:** 5 (Berthing requests, BAPLIE, tugs, terminal equipment and yard) · **Date:** 2026-12-13
**Repo:** [Atlantech-project/project-frontend](https://github.com/Atlantech-project/project-frontend) · **Owner:** Moustafa (front-end)
**Result:** all Sprint 5 front-end tasks are done and merged into `develop`. The API contract is at 1.30.0. Every page was previewed in EN and AR before its PR.

## Tasks

| Task | What was delivered | PR |
|---|---|---|
| FE-068 | P-45 Tugboat Fleet: list with status filter, add and edit, deactivate and activate through `status` (no delete). API contract 1.24.0 | #67 |
| Carry-over | P-23 Users terminal filter, done in the browser like the role filter. `AtlSelect` gets an opt-in `auto-dir` for Latin labels in Arabic | #68 |
| FE-033 | Live updates (CT-05): one `EventSource` on `GET /events` for the office roles, an event map from each event to the API paths it makes stale, reconnect with back-off, `useLiveEvent`. API contract 1.28.0 | #69 |
| FE-054 | P-34 Berthing Requests register: request, vessel, terminal, ETA, status and creator, with filters; reloads on live events | #70 |
| FE-056 | P-36 Berthing Request Details: status timeline, decisions by status for Port Staff (preliminary approval, return, reject, cancel, resubmit, customs approval with the Part 1 run followed on the live stream) | #71, #72 |
| FE-052 | P-31 BAPLIE Files: upload (drag and drop or chooser), request matched from the file header or chosen by hand, parse issues, withdrawal, live reload on `BAPLIE_PARSED` | #73 |
| FE-053 | P-33 Vessel & Cargo Data: vessel particulars (edit), container summary and read-only manifest with search and filters | #74 |
| FE-069 | P-46 Tug Master Management: tug masters (add, edit, link a tug, deactivate) and their shifts tab | #75 |
| FE-071 | P-48 Equipment & Cranes for the Terminal Admin: equipment by category with quantities, maintenance, blocked and capabilities | #76 |
| FE-073 | P-48 Productivity profiles tab: rate and fixed overhead per period, overlap check per vessel type. The vessel type picker followed once `GET /vessel-types` existed | #77, #80 |
| FE-072 | P-49 Container Yard Structure: yard, zones by type with their rules, blocks with a size panel, stack map with slot and stack blocking | #78 |
| FE-055 | P-35 Berthing Request Form: create (by IMO number, stored or new vessel, `?imo=` from P-33) and edit while Submitted or Needs revision. The form follows the vessel type (cargo lines for non-container ships, container count for container ships) and offers only the terminal's cargo types. API contract 1.30.0 | #79 |
| FE-056 | 409 refusals read from `message_key` instead of matching the English `detail` (P-31, P-35) | #81 |
| FE-056 | P-31 file name line "BAPLIE · vessel · voyage · date", built from the row | #82 |

## Decisions taken this sprint

- **API first, as before:** when Figma and the API differ, the page follows the API. P-35 asks for the whole call (voyage, ETA, drafts, block coefficient, tonnages, cargo) because `POST /berthing-requests` needs it, though Figma shows only the vessel and terminal.
- **Stacked PRs:** pages that depended on each other were opened as stacked PRs and retargeted to `develop` after the one below merged. #71 merged into its stacked base by mistake and was reopened as #72.
- **BAPLIE file name:** the backend keeps no original file name (backend reply, Sprint 5). P-31 builds a name from the vessel, the request's voyage and the upload time (#82).
- **Error texts:** every 409 now carries `message_key` (backend PR 126). The front-end translates the key and never matches `detail`.
- **Vessel and cargo type names** come from the API in English and are shown as they are in the Arabic interface.

## Backend on Moustafa's PC

The backend was updated to `develop` b865be2 (lookups #125, 409 message keys #126, demo berthing seed #127) and rebuilt with Docker. With Moustafa's OK the local database was wiped and reseeded with `SEED_DEMO_PORT=true php artisan migrate:fresh --seed`: 4 demo berthing requests (Submitted, Needs revision, Preliminary approved, Customs approved), one parsed BAPLIE file, 6 vessel types and 7 cargo types. Accounts now use the seed's demo password.

## Numbers

- 16 PRs merged this sprint (#67 to #82, with #71 replaced by #72)
- 676 automated tests in 52 files, all passing
- API contract moved from 1.21.0 to 1.30.0

## Clean-up

All Sprint 5 feature branches were deleted locally and on GitHub after their PRs merged, together with the old `fe-users-terminal` worktree.

## Open items for Sprint 6

- No endpoint writes a terminal's cargo types yet; only the demo seed sets them, so P-35 refuses cargo lines on a port set up from scratch until that backend task (P-27 terminal form) lands.
- P-36 shows a cargo line's type by id; it can use the names from `GET /cargo-types`.
- Port map on P-26 and P-27: removed for now (PR #57 closed, commit 0837947). It comes back only when Moustafa asks.
- "Today" and times on the pilot schedule and safety pages still use the browser time; switch to port local time (DEC-45) when a port-time helper exists.
