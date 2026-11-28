# @aguacate/shared

**Owner:** integrator only. No stream edits this package.

| File | Content |
|---|---|
| `src/db/schema.ts` | Drizzle tables: the single source of the data model |
| `src/db/zod.ts` | select and insert Zod schemas derived from the tables with drizzle-zod |
| `src/json.ts` | Zod for JSON columns and value formats (UUID, birth date, country code) |
| `src/enums.ts` | value lists used by the tables and by Zod |
| `src/rules.ts` | `levelFor`, `bandForScore`, `activeVagueAnswerCount` |
| `src/session.ts` | client-side session phase and the `SessionRecord` sent at the end |
| `src/api.ts` | HTTP request and response schemas |

Import from `@aguacate/shared`; the tables come from `@aguacate/shared/db`. If a contract does not fit your work, describe the change you need to the integrator. See `PLAN.md`, section "Contract changes".
