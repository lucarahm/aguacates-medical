# db

**Owner:** WS4 (Luca). The table definitions belong to the integrator: `packages/aguacate-shared/src/db/schema.ts`.

- `openDatabase(path)` opens SQLite with Drizzle (`drizzle-orm/bun-sqlite`), turns on WAL and foreign keys, and applies the migrations in `packages/aguacate-server/drizzle/`. If `env.MIGRATIONS_DIR` is set, it reads the migrations from that folder instead. Set it when the server runs from the bundle in `dist/`.
- Put the queries here. Other streams read and write through functions exported from this folder, never through raw SQL in their own folders.
- Validate input with the insert schemas from `@aguacate/shared` before you write it. Rows read back parse with the select schemas.
- `db.test.ts` is the round-trip test for the schema. `queries.test.ts` covers the queries. Extend them when you add queries.

| Function | Used by | Purpose |
|---|---|---|
| `getDb()` (`instance.ts`) | routes | the one handle of the server process, opened from `env.DATABASE_PATH` |
| `identifyStudent` | `POST /api/students/identify` | find or create a student by name and birth date |
| `insertSession` | WS3, at session start | store the row with case, mask and diagnosis snapshots |
| `getSession` | grader, routes | read one session |
| `finishSession` | `POST /api/sessions/:id/finish` | store transcript, state log and report; only a `started` session can finish |
| `markSessionFailed` | grader | set status `failed` when grading breaks |
| `saveGradeReport` | grader | store the payload, set `overallBand` from the `global` domain, mark the session `graded` |
| `getGradeReport` | feedback route | read the stored grade |
| `listHistory` | `GET /api/history` | finished sessions of one student with their band |
| `listAdminSessions` | `GET /api/admin/sessions` | every session with its grade |

To change a table: ask the integrator to change `schema.ts`, then run `bun run script:db:generate` in `packages/aguacate-server` and commit the schema and the migration together.

The file path comes from `env.DATABASE_PATH`. Database files are ignored by git.
