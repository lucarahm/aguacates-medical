# screens

One folder per screen. Each folder exports its screen from `index.ts`. `App.tsx` (integrator) routes to them.

| Folder | Owner | Content |
|---|---|---|
| `identify/` | WS0 | sign-in with display name and birth date (`dd-mm-yyyy`) |
| `session/` | WS0 | `SessionFlow`: select, briefing, live session, report, then `navigate` to feedback |
| `select/` | WS0 | block, level and mode selection |
| `briefing/` | WS0 | briefing card, microphone permission, `POST /api/sessions` |
| `report/` | WS0 | report form (`StudentReport`) |
| `creator/` | WS0 | patient creator: edit cases and masks |
| `feedback/` | WS4 | radar chart, emotion timeline, missed facts, evidence |
| `history/` | WS4 | list of past sessions |
| `admin/` | WS4 | raw scores and traces behind the admin password |

Edit only the folders your stream owns.
