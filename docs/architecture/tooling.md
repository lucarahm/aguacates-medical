# Tooling

The tooling follows the `blanxai/platform` monorepo. This repo uses Bun instead of Yarn 4 and Node.

## Tools

| Tool | Purpose |
|---|---|
| Bun | runtime, package manager, workspaces, server bundler, test runner |
| Drizzle | SQLite schema (`drizzle-orm`), migrations (`drizzle-kit`), Zod from tables (`drizzle-zod`) |
| Turborepo | runs `build`, `dev`, `typecheck`, `check` and `test` across the packages |
| TypeScript | strict settings from `tsconfig.base.json` |
| oxfmt | formatter for TS, JS, JSON, YAML and CSS |
| oxlint | linter; `script:lint` runs it with `--deny-warnings` |
| husky and lint-staged | pre-commit hook: oxfmt and oxlint on staged files |
| GitHub Actions | CI: format check, lint, typecheck, build |

## Commands

```sh
bun install                 # also installs the husky pre-commit hook
bun run dev                 # web on http://localhost:5173, server on http://localhost:8787
bun run script:verify       # format check, lint, typecheck: run before every commit
bun run script:format       # oxfmt write
bunx turbo run typecheck build
bun run test                                  # in packages/aguacate-server: database round-trip tests
bun run script:db:generate                    # in packages/aguacate-server: SQL migration after a schema change
```

## Conventions

- Indentation is 2 spaces and quotes are single (oxfmt config).
- Script names are `build`, `dev`, `test`, `typecheck`, `check`, or start with `build:`, `dev:`, `test:` or `script:`.
- In `@aguacate/web`, the alias `@/*` points to `src/*`. shadcn/ui uses the same alias.
- Generated shadcn/ui components in `src/components/ui/` are excluded from lint.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| Bun instead of Yarn 4 and Node 26 | team choice | the platform toolchain |
| oxc only (oxfmt, oxlint) | one fast toolchain, as in the platform repo | ESLint and Prettier |
| No custom lint plugin | the platform rules ban arbitrary Tailwind values and Radix imports in apps; shadcn/ui needs both | copying `@blanxai/lint-rules` |
| No stylelint, changesets or devenv | no design tokens package, nothing to publish, no local services | copying them |
| No Yarn constraints | they need Yarn; Bun has no equivalent | a custom script |
| `@/*` points to `src/*` | shadcn/ui expects this alias | the platform split `~/*` and `@/*` |
