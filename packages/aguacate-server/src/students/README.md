# students

**Owner:** WS3 (Manuel, Rodri).

**Contract:** `index.ts` exports `studentRoutes` with `POST /api/students/identify` (`IdentifyRequest` to `Student`). Invalid input returns 400. The same name and birth date always return the same student. `GET /api/students/:id` returns `StudentProfile` (id, display name, role; no birth date), so the browser can refresh the role.

| File | Content |
|---|---|
| `index.ts` | the route; `createStudentRoutes` takes the database so tests run in memory |
