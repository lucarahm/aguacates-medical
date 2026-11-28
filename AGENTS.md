# CATE AI: agent guide

Monorepo for CATE AI (Clinical Anamnesis Training Environment), the virtual standardized patient built by team Aguacate: a voice-driven OSCE history-taking trainer for the hackaTUM 2026 Avelios challenge "VIP: Virtual Interview Patient". The design and every architectural decision live in this repo. Read them before you change anything structural.

## Where the truth lives

| Question | Read |
|---|---|
| Product, modes, session flow, stack, repo layout | `docs/architecture/overview.md` |
| Diagnosis catalogue, case, mask, disclosure tiers, vague answers, emotional state, difficulty, role rules | `docs/architecture/patient-model.md` |
| Grader, rubric, scores, charts, admin view | `docs/architecture/feedback.md` |
| 3D room, mannequin, RoboEyes visor, camera | `docs/architecture/scene.md` |
| Bun, Turborepo, oxfmt, oxlint, hooks, CI | `docs/architecture/tooling.md` |
| VPS, Caddy, Docker Compose, demo checklist | `docs/architecture/deployment.md` |
| Users, purpose, brand commitments, binding scene constraints | `packages/aguacate-web/PRODUCT.md` |
| Open risks and checks (for example `set_state` latency) | `TODO.md` |
| Work streams, file ownership, contracts, milestones, git workflow | `PLAN.md` |
| Folder structure, owners per folder, seams between streams | `docs/architecture/structure.md` |
| Objects, relations, storage, who touches what | `docs/architecture/data-model.md` |

## Parallel work

Four people and their agents work in parallel. Before you edit anything, read `PLAN.md` and find your stream. Edit only the paths your stream owns. Before you add a file to a folder, read the `README.md` in that folder. Do not edit `packages/aguacate-shared`; ask the integrator for contract changes.

Each architecture page ends in a `## Decisions` table (Decision | Why | Rejected). If a change contradicts a decision, stop and say so. Do not work around it. When the design changes, change the page in the same commit.

## Commands

```sh
bun install                 # also installs the husky pre-commit hook
bun run dev                 # web on http://localhost:5173, server on http://localhost:8787
bun run script:verify       # format check, lint, typecheck: run before every commit
bun run script:format       # oxfmt write
```

## Hard rules

- The patient never lies. A vague answer is a bounded imprecision that the case file states explicitly (`Fact.vagueAnswer`). See `docs/architecture/patient-model.md`.
- The OpenAI API key and the ElevenLabs API key stay on the server. The browser gets single-use session tickets only.
- The student sees everything that helps them learn, as feedback after a real OSCE would show and more in practice: the 0 to 10 scores with their bands, the skill profile, the findings with quotes, the hints and the teacher feedback. The scoreboard shows period averages. Only internals stay in the admin view and the debug logs: prompts, raw model output, token usage and state traces.
- The database schema lives in `packages/aguacate-shared/src/db/schema.ts` (Drizzle). Zod schemas come from it through drizzle-zod; never write a parallel Zod schema for a table. A schema change needs a migration from `bun run script:db:generate` in the same commit.
- Seed files and creator input are validated with the insert schemas before they reach the database.
- Do not hand-edit generated shadcn/ui components in `packages/aguacate-web/src/components/ui/` unless the change is deliberate.
