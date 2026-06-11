# SafetyCase Control Center

![SafetyCase Control Center product cover](assets/safetycase-product-cover.png)

![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178c6)
![React](https://img.shields.io/badge/Frontend-React-149eca)
![Express](https://img.shields.io/badge/Backend-Express-111827)
![License](https://img.shields.io/badge/License-MIT-16a34a)

SafetyCase Control Center is a local-first safety assurance, compliance evidence, hazard tracking, requirements traceability, and release-readiness platform for AI-enabled and autonomous-system engineering teams.

It helps teams register a system, define requirements, log hazards, classify risks, link mitigations, track evidence metadata, capture approval decisions, and generate Markdown safety case reports.

## Built With

- Programming language: TypeScript
- Frontend: React, Vite, lucide-react
- Backend: Node.js, Express, Zod
- Testing: Vitest, Testing Library, Supertest
- Quality gates: ESLint, Prettier, TypeScript compiler, local secret scan
- Storage: Local JSON files with atomic writes

## Who It Is For

- Automotive engineering teams
- Drone/UAS and robotics teams
- AI product teams
- Aerospace suppliers
- Defense contractors working on safety-critical evidence workflows

## What It Does

- System registry
- Requirements management
- Hazard log
- Risk register
- Mitigation tracking
- Test evidence metadata tracking
- Compliance checklist mapping
- Approval workflow
- Audit logging
- Safety case, traceability, executive risk, and compliance readiness reports
- JSON import/export endpoints

## What It Does Not Do

SafetyCase does not control vehicles, drones, robots, weapons, sensors, or real hardware. It does not include targeting logic, surveillance operations, exploit code, destructive commands, external scanning of real targets, hidden automation, or real-world operational decision execution.

## Safety Disclaimer

This tool supports internal readiness and evidence organization. It does not replace certification, legal review, regulator approval, or qualified safety engineering judgment.

## Run Locally

```bash
npm install
npm run dev
```

Backend: `http://127.0.0.1:4327`  
Frontend: `http://127.0.0.1:5173`

Demo-only local admin:

- Username: `admin`
- Password: `change-this-demo-only-password`

Change the credential for real internal use.

## Run Tests

```bash
npm audit --audit-level=moderate
npm run typecheck
npm run lint
npm run format
npm test
npm run build
npm run scan:secrets
```

## Generate Reports

1. Log in locally.
2. Register a system.
3. Add requirements, hazards, risks, mitigations, evidence metadata, and approvals.
4. Open the Reports page.
5. Generate safety case, traceability matrix, executive risk, or compliance readiness reports.

## Storage

The MVP uses local JSON with atomic writes in `./safetycase-data`. It is suitable for local demos and internal evidence workflow prototyping. Upgrade path: replace `JsonStore` with SQLite, PostgreSQL, or a Supabase-compatible schema while preserving the shared schema in `src/shared/schema.ts`.

## Public GitHub Readiness Process

Before public push, confirm no `.env`, API keys, private keys, real tokens, private absolute paths, `node_modules`, build output, logs, runtime data, or real customer evidence are committed. Run all verification commands and review `SAFETYCASE_FINAL_AUDIT_REPORT.md`.
