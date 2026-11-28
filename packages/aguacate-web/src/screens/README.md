# screens

One folder per screen. Each folder exports its screen from `index.ts`. `App.tsx` (integrator) routes to them.

| Folder | Owner | Content |
|---|---|---|
| `session/` | WS1 | `SessionFlow`: select, briefing, live session, report, then `navigate` to feedback |
| `select/` | WS1 | block, level and mode selection |
| `briefing/` | WS1 | briefing card, microphone permission, `POST /api/sessions` |
| `report/` | WS1 | report form (`StudentReport`) |
| `creator/` | WS3 | patient creator: edit cases and masks |
| `feedback/` | WS4 | radar chart, emotion timeline, missed facts, evidence |
| `history/` | WS4 | list of past sessions |
| `admin/` | WS4 | raw scores and traces behind the admin password |

Edit only the folders your stream owns.
