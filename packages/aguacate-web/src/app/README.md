# app

**Owner:** integrator.

- `router.ts`: hash routes `#/`, `#/feedback/:id`, `#/history`, `#/admin`, `#/creator`. Use `navigate()` to change screens.
- `api.ts`: `getJson` and `postJson`. Every call to the server goes through these helpers and validates the response with a schema from `@aguacate/shared`.

Ask the integrator for a new route.
