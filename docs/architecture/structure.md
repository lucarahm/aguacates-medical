# Folder structure

Every folder that a stream owns has a `README.md` with the owner, the content and the contract. Read it before you add a file. Each seam between streams already exists as a typed stub, so the code compiles from the start and each stream replaces its own stubs.

```text
.
├── AGENTS.md                 agent guide (integrator)
├── PLAN.md                   streams, ownership, milestones (integrator)
├── TODO.md                   open checks (integrator)
├── docs/
│   ├── architecture/         design and decisions (integrator)
│   └── streams/              one brief per stream; each owner fills in "Results"
├── resources/                challenge material from Avelios
├── data/                     WS3
│   ├── seed/                 JSON seed files: diagnoses.json, masks.json, cases/*.json (loaded at server start)
│   └── eval/scenarios/       evaluation harness scenarios
└── packages/
    ├── aguacate-shared/src/  contracts (integrator): db/schema.ts (Drizzle tables), db/zod.ts (drizzle-zod), json.ts, enums.ts, api.ts
    ├── aguacate-server/drizzle/  generated SQL migrations (never edit by hand)
    ├── aguacate-server/src/
    │   ├── index.ts          mounts all routes under /api (integrator)
    │   ├── env.ts            environment variables (integrator)
    │   ├── realtime/         WS2: mintEphemeralKey
    │   ├── students/         WS3: POST /api/students/identify
    │   ├── patient/          WS3: POST /api/sessions, seed loader, loader, picker, prompt builder
    │   ├── creator/          WS0: patient creator API
    │   ├── eval/             WS3: patient evaluation harness
    │   ├── grader/           WS4: finish, feedback, grading
    │   ├── db/               WS4: Drizzle connection, migrations at start, queries
    │   ├── history/          WS4: GET /api/history
    │   └── admin/            WS4: GET /api/admin/sessions
    └── aguacate-web/
        ├── PRODUCT.md        product context (integrator)
        ├── public/models/    WS1: GLB models
        ├── public/scene/     WS0: queue.webp (identify screen backdrop)
        └── src/
            ├── App.tsx       routes screens (integrator)
            ├── main.tsx      entry (integrator)
            ├── app/          router.ts, api.ts (integrator)
            ├── scene/        WS1: PatientScene (room, patient, eyes, camera, dev)
            ├── session/      WS2: useSession (voice connection, tools, latency, timer); no separate dev harness
            ├── screens/
            │   ├── identify/ WS0: sign-in with display name and birth date
            │   ├── session/  WS0: SessionFlow, live screen, demo mode
            │   ├── select/   WS0
            │   ├── briefing/ WS0
            │   ├── report/   WS0
            │   ├── creator/  WS0
            │   ├── feedback/ WS4
            │   ├── history/  WS4
            │   └── admin/    WS4
            ├── components/   WS0; ui/ holds shadcn/ui (any stream may add)
            ├── lib/          WS0: small helpers
            └── styles/       WS0: globals.css
```

## Seams

| Seam | Producer | Consumer | Location |
|---|---|---|---|
| `PatientScene` | WS1 | WS0 session screen | `packages/aguacate-web/src/scene/index.ts` |
| `useSession` | WS2 | WS0 session screen | `packages/aguacate-web/src/session/index.ts` |
| `mintEphemeralKey` | WS2 | WS3 `POST /api/sessions` | `packages/aguacate-server/src/realtime/index.ts` |
| `POST /api/students/identify` | WS3 | WS0 identify screen | `packages/aguacate-server/src/students/index.ts` |
| `POST /api/sessions` | WS3 | WS0 briefing screen | `packages/aguacate-server/src/patient/index.ts` |
| `seedDatabase` | WS3 | server start (`index.ts`) | `packages/aguacate-server/src/patient/seed.ts` |
| finish and feedback routes | WS4 | WS0 report screen, WS4 feedback screen | `packages/aguacate-server/src/grader/index.ts` |
| database functions | WS4 | WS3 (store the chosen case and mask), WS4 | `packages/aguacate-server/src/db/` |
| `getJson`, `postJson` | integrator | all screens | `packages/aguacate-web/src/app/api.ts` |
| `navigate` | integrator | all screens | `packages/aguacate-web/src/app/router.ts` |

## Rules

- A new file goes into the folder of your stream. If no folder fits, ask the integrator.
- Import from another stream only through its `index.ts`.
- Web code imports with the alias `@/` (points to `src/`). Shared types come from `@aguacate/shared`.
- Server code reads configuration only from `src/env.ts`.
- Every stub carries the comment `// TODO: remove stub`. When you replace a stub, delete the comment. `grep -rn "TODO: remove stub" packages` lists the stubs that remain.
