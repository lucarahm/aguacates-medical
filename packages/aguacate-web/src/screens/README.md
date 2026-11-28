# screens

One folder per screen. Each folder exports its screen from `index.ts`. `App.tsx` (integrator) routes to them.

| Folder | Owner | Content |
|---|---|---|
| `identify/` | WS0 | sign-in with display name and birth date (`dd-mm-yyyy`) |
| `session/` | WS0 | `SessionFlow`: select, briefing, live session, report, then `navigate` to feedback. Calls `POST /api/sessions` and `POST /api/sessions/:id/finish`. If the voice service is not available, it runs demo mode with a scripted patient (`demo.ts`, `useDemoSession.ts`). `useLiveSource.ts` gives `LiveSession` one shape for both modes |
| `select/` | WS0 | block, level and mode selection |
| `briefing/` | WS0 | briefing card, microphone permission, demo mode notice |
| `report/` | WS0 | report form (`StudentReport`). Differentials use `DifferentialPicker`, which suggests catalogue names from `GET /api/diagnoses/names` after two letters and also takes free text. The notes from the live session show to the right of the form |
| `creator/` | WS0 | patient creator (creator role only): a sortable, filterable table of patients with search, edit and share links, above a React Flow editor that links one demographic, case and personality into a patient with an 8-digit code; modal forms for new demographics and personalities; AI-drafted cases that the creator reviews before saving |
| `feedback/` | WS4 | radar chart, emotion timeline, missed facts, evidence. The demo session (`#/feedback/demo`) shows fixed sample data with a "not graded" note |
| `history/` | WS4 | list of past sessions |
| `admin/` | WS4 | raw scores and traces behind the admin password |

Edit only the folders your stream owns.
