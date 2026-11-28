# db

**Owner:** WS4 (Luca). The table definitions belong to the integrator: `packages/aguacate-shared/src/db/schema.ts`.

- `openDatabase(path)` opens SQLite with Drizzle (`drizzle-orm/bun-sqlite`), turns on WAL and foreign keys, and applies the migrations in `packages/aguacate-server/drizzle/`.
- Put the queries here. Other streams read and write through functions exported from this folder, never through raw SQL in their own folders.
- Validate input with the insert schemas from `@aguacate/shared` before you write it. Rows read back parse with the select schemas.
- `db.test.ts` is the round-trip test for the schema. Extend it when you add queries.

To change a table: ask the integrator to change `schema.ts`, then run `bun run script:db:generate` in `packages/aguacate-server` and commit the schema and the migration together.

The file path comes from `env.DATABASE_PATH`. Database files are ignored by git.
