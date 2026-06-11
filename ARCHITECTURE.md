# Architecture

SafetyCase Control Center is a local TypeScript monorepo-style app with:

- React/Vite frontend in `src/web`
- Express API in `src/server`
- Zod schemas and shared domain types in `src/shared`
- Local JSON storage with atomic writes
- Traceability engine in `src/server/traceability.ts`
- Markdown report generators in `src/server/reports.ts`

The backend never controls hardware and only stores evidence metadata/references.
