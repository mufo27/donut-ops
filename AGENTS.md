# Repository Guidelines

## Project Structure

The Next.js 14 application lives in `donut-ops/`. Consult `donut-ops-spec-v3/` for requirements, the data model, wireframes, and the API contract.

- `src/app/` contains App Router pages grouped under `(auth)` and `(dashboard)`, plus route handlers in `api/`.
- `src/components/` holds shared React components. Look in `ui/` for reusable controls and `src/hooks/` for hooks.
- `src/lib/` contains business logic, including lot selection in `fefo.ts` and outlet access rules in `scope.ts`.
- `prisma/` holds the database schema and seed scripts. Put static assets in `public/`.

## Development and Build Commands

Run commands from `donut-ops/`. Choose one setup at a time. Both serve the app at `http://localhost:3000`.

- **Docker** — Run `docker compose up -d --build` to start the app, PostgreSQL, and pgAdmin. Startup syncs the schema and seeds an empty database.
- **Local development** — Run `npm ci`. Use `.env.example` to configure `.env` for a local PostgreSQL database and NextAuth. Run `npm run db:push` to sync the schema, then `npm run dev` for hot reload.

**Use `npm run db:seed` only on a disposable database.** It deletes existing records before loading sample data.

Run `npm run build` to regenerate Prisma Client and build Next.js. Use `npm start` to serve that build.

## Coding Style and Naming

Use strict TypeScript and the `@/` alias for imports from `src/`. Follow patterns such as `CrudTable.tsx` for components and `useOutlet.ts` for hooks. Prettier uses two spaces, double quotes, semicolons, trailing commas, and an 80-column target. Run `npm run format:check` to check formatting or `npm run format` to apply it.

## Testing Guidelines

No automated test runner or coverage threshold is configured. Run the build and repeat relevant smoke checks from `donut-ops/README.md`. Sign in and use `/api-docs` to exercise API changes. For dispatch changes, verify that the earliest-expiring eligible lot is picked first and that stock totals match lot balances.

## Commits and Pull Requests

Use short imperative subjects like `Fix user list footer overlap`. In pull requests, explain the behavior change, link related issues, and list checks performed. Include screenshots for visible changes and flag database setup steps.