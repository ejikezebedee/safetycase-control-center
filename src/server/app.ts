import express from "express";
import cookieParser from "cookie-parser";
import { nanoid } from "nanoid";
import { z } from "zod";
import { login, attachSession, logout, requireAuth, actor } from "./auth.js";
import { JsonStore, complianceProfiles } from "./storage.js";
import { evaluateTraceability, unresolvedBlockerSummary } from "./traceability.js";
import {
  complianceReadinessReport,
  executiveRiskReport,
  safetyCaseReport,
  traceabilityMatrixReport
} from "./reports.js";
import {
  approvalSchema,
  checklistUpdateSchema,
  evidenceSchema,
  hazardSchema,
  mitigationSchema,
  requirementSchema,
  riskSchema,
  systemCreateSchema
} from "../shared/schema.js";

const stamp = () => new Date().toISOString();
const stamped = <T extends object>(data: T) => {
  const now = stamp();
  return { id: nanoid(), createdAt: now, updatedAt: now, ...data };
};

export function createApp(store = new JsonStore()) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  const safe =
    (handler: express.RequestHandler): express.RequestHandler =>
    async (req, res, next) => {
      try {
        await Promise.resolve(handler(req, res, next));
      } catch {
        await store.audit({
          actor: actor(req),
          eventType: "system error",
          entityType: "system",
          entityId: "api",
          metadata: { route: req.path }
        });
        res.status(500).json({ error: "Request failed safely." });
      }
    };

  app.get("/api/health", (_req, res) =>
    res.json({ ok: true, service: "safetycase-control-center" })
  );

  app.post(
    "/api/auth/login",
    safe((req, res) => {
      const body = z.object({ username: z.string(), password: z.string() }).safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid login request." });
      const sessionId = login(body.data.username, body.data.password);
      if (!sessionId) return res.status(401).json({ error: "Invalid credentials." });
      attachSession(res, sessionId);
      return res.json({
        ok: true,
        demoCredential: "Demo-only local admin credential must be changed."
      });
    })
  );

  app.post("/api/auth/logout", (req, res) => {
    logout(req, res);
    res.json({ ok: true });
  });

  app.use("/api", requireAuth);

  app.get(
    "/api/dashboard",
    safe(async (_req, res) => {
      const state = await store.load();
      const system = state.systems[0];
      const verdict = system
        ? evaluateTraceability(state, system.id)
        : { status: "needs-review", blockerCount: 0, readinessScore: 0, issues: [] };
      res.json({
        totalRequirements: state.requirements.length,
        totalHazards: state.hazards.length,
        openHighRiskHazards: state.hazards.filter(
          (item) =>
            (item.severity === "critical" || item.severity === "high") && item.status !== "closed"
        ).length,
        mitigatedRisks: state.risks.filter(
          (item) => item.status === "mitigated" || item.status === "verified"
        ).length,
        missingTestEvidence: verdict.issues.filter((item) =>
          item.title.includes("no test evidence")
        ).length,
        unresolvedBlockers: verdict.blockerCount,
        approvalStatus: state.approvals[0]?.stage ?? "draft safety case",
        finalReleaseReadinessVerdict: verdict.status
      });
    })
  );

  app.get(
    "/api/systems",
    safe(async (_req, res) => res.json((await store.load()).systems))
  );
  app.post(
    "/api/systems",
    safe(async (req, res) => {
      const body = systemCreateSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid system." });
      const system = stamped(body.data);
      await store.mutate((state) => {
        state.systems.unshift(system);
        for (const profile of complianceProfiles) {
          for (const item of profile.items) {
            state.checklistItems.push(
              stamped({
                systemId: system.id,
                profileId: profile.id,
                title: item.title,
                description: item.description,
                completed: false,
                evidenceIds: []
              })
            );
          }
        }
      });
      await store.audit({
        actor: actor(req),
        eventType: "system created",
        entityType: "system",
        entityId: system.id,
        metadata: { name: system.name }
      });
      res.status(201).json(system);
    })
  );

  app.get(
    "/api/requirements",
    safe(async (_req, res) => res.json((await store.load()).requirements))
  );
  app.post(
    "/api/requirements",
    safe(async (req, res) => {
      const body = requirementSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid requirement." });
      const requirement = stamped(body.data);
      await store.mutate((state) => state.requirements.unshift(requirement));
      await store.audit({
        actor: actor(req),
        eventType: "requirement created/updated",
        entityType: "requirement",
        entityId: requirement.id,
        metadata: { title: requirement.title }
      });
      res.status(201).json(requirement);
    })
  );

  app.get(
    "/api/hazards",
    safe(async (_req, res) => res.json((await store.load()).hazards))
  );
  app.post(
    "/api/hazards",
    safe(async (req, res) => {
      const body = hazardSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid hazard." });
      const hazard = stamped(body.data);
      await store.mutate((state) => state.hazards.unshift(hazard));
      await store.audit({
        actor: actor(req),
        eventType: "hazard created/updated",
        entityType: "hazard",
        entityId: hazard.id,
        severity: hazard.severity,
        metadata: { title: hazard.title }
      });
      res.status(201).json(hazard);
    })
  );
  app.patch(
    "/api/hazards/:id",
    safe(async (req, res) => {
      const body = hazardSchema.partial().safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid hazard update." });
      const updates = Object.fromEntries(
        Object.entries(body.data).filter(([key]) => Object.hasOwn(req.body, key))
      );
      const hazard = await store.mutate((state) => {
        const found = state.hazards.find((item) => item.id === req.params.id);
        if (found) Object.assign(found, updates, { updatedAt: stamp() });
        return found;
      });
      if (!hazard) return res.status(404).json({ error: "Hazard not found." });
      await store.audit({
        actor: actor(req),
        eventType: "hazard created/updated",
        entityType: "hazard",
        entityId: hazard.id,
        severity: hazard.severity,
        metadata: { status: hazard.status }
      });
      res.json(hazard);
    })
  );

  app.get(
    "/api/risks",
    safe(async (_req, res) => res.json((await store.load()).risks))
  );
  app.post(
    "/api/risks",
    safe(async (req, res) => {
      const body = riskSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid risk." });
      const risk = stamped(body.data);
      await store.mutate((state) => state.risks.unshift(risk));
      await store.audit({
        actor: actor(req),
        eventType: "risk status changed",
        entityType: "risk",
        entityId: risk.id,
        severity: risk.level,
        metadata: { status: risk.status }
      });
      res.status(201).json(risk);
    })
  );
  app.patch(
    "/api/risks/:id",
    safe(async (req, res) => {
      const body = riskSchema.partial().safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid risk update." });
      const updates = Object.fromEntries(
        Object.entries(body.data).filter(([key]) => Object.hasOwn(req.body, key))
      );
      const risk = await store.mutate((state) => {
        const found = state.risks.find((item) => item.id === req.params.id);
        if (found) Object.assign(found, updates, { updatedAt: stamp() });
        return found;
      });
      if (!risk) return res.status(404).json({ error: "Risk not found." });
      await store.audit({
        actor: actor(req),
        eventType: "risk status changed",
        entityType: "risk",
        entityId: risk.id,
        severity: risk.level,
        metadata: { status: risk.status }
      });
      res.json(risk);
    })
  );

  app.get(
    "/api/mitigations",
    safe(async (_req, res) => res.json((await store.load()).mitigations))
  );
  app.post(
    "/api/mitigations",
    safe(async (req, res) => {
      const body = mitigationSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid mitigation." });
      const mitigation = stamped(body.data);
      await store.mutate((state) => state.mitigations.unshift(mitigation));
      await store.audit({
        actor: actor(req),
        eventType: "mitigation created/updated",
        entityType: "mitigation",
        entityId: mitigation.id,
        metadata: { title: mitigation.title }
      });
      res.status(201).json(mitigation);
    })
  );

  app.get(
    "/api/evidence",
    safe(async (_req, res) => res.json((await store.load()).evidence))
  );
  app.post(
    "/api/evidence",
    safe(async (req, res) => {
      const body = evidenceSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid evidence." });
      const evidence = stamped(body.data);
      await store.mutate((state) => state.evidence.unshift(evidence));
      await store.audit({
        actor: actor(req),
        eventType: "evidence added/updated",
        entityType: "evidence",
        entityId: evidence.id,
        metadata: { title: evidence.title, result: evidence.result }
      });
      res.status(201).json(evidence);
    })
  );

  app.get(
    "/api/compliance/profiles",
    safe(async (_req, res) => res.json((await store.load()).complianceProfiles))
  );
  app.get(
    "/api/compliance/checklist",
    safe(async (_req, res) => res.json((await store.load()).checklistItems))
  );
  app.patch(
    "/api/compliance/checklist/:id",
    safe(async (req, res) => {
      const body = checklistUpdateSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid checklist item." });
      const item = await store.mutate((state) => {
        const found = state.checklistItems.find((entry) => entry.id === req.params.id);
        if (found) Object.assign(found, body.data, { updatedAt: stamp() });
        return found;
      });
      if (!item) return res.status(404).json({ error: "Checklist item not found." });
      await store.audit({
        actor: actor(req),
        eventType: "compliance checklist updated",
        entityType: "checklist",
        entityId: item.id,
        metadata: { completed: item.completed }
      });
      res.json(item);
    })
  );

  app.get(
    "/api/approvals",
    safe(async (_req, res) => res.json((await store.load()).approvals))
  );
  app.post(
    "/api/approvals",
    safe(async (req, res) => {
      const body = approvalSchema.safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid approval." });
      const state = await store.load();
      const verdict = evaluateTraceability(state, body.data.systemId);
      if (body.data.stage === "release approved" && verdict.blockerCount > 0) {
        await store.audit({
          actor: actor(req),
          eventType: "approval rejected",
          entityType: "approval",
          entityId: body.data.systemId,
          severity: "high",
          metadata: { reason: "critical blockers remain" }
        });
        return res.status(409).json({
          error: "Release approval blocked while critical safety blockers remain.",
          blockers: unresolvedBlockerSummary(verdict)
        });
      }
      const approval = stamped({
        ...body.data,
        timestamp: stamp(),
        unresolvedBlockerSummary: unresolvedBlockerSummary(verdict)
      });
      await store.mutate((draft) => draft.approvals.unshift(approval));
      await store.audit({
        actor: actor(req),
        eventType:
          body.data.decision === "approved"
            ? "approval granted"
            : body.data.decision === "rejected"
              ? "approval rejected"
              : "approval requested",
        entityType: "approval",
        entityId: approval.id,
        metadata: { stage: approval.stage, decision: approval.decision }
      });
      res.status(201).json(approval);
    })
  );

  app.get(
    "/api/audit-log",
    safe(async (_req, res) => res.json((await store.load()).auditLog))
  );

  app.get(
    "/api/systems/:id/verdict",
    safe(async (req, res) => {
      const systemId = String(req.params.id);
      const verdict = evaluateTraceability(await store.load(), systemId);
      await store.audit({
        actor: actor(req),
        eventType: "release verdict generated",
        entityType: "system",
        entityId: systemId,
        metadata: { status: verdict.status }
      });
      res.json(verdict);
    })
  );

  app.post(
    "/api/systems/:id/reports/:kind",
    safe(async (req, res) => {
      const state = await store.load();
      const systemId = String(req.params.id);
      const kind = String(req.params.kind);
      const verdict = evaluateTraceability(state, systemId);
      const report =
        kind === "traceability"
          ? traceabilityMatrixReport(state, systemId)
          : kind === "executive"
            ? executiveRiskReport(state, systemId, verdict)
            : kind === "compliance"
              ? complianceReadinessReport(state, systemId, String(req.query.profileId ?? ""))
              : safetyCaseReport(state, systemId, verdict);
      await store.audit({
        actor: actor(req),
        eventType: "report generated",
        entityType: "system",
        entityId: systemId,
        metadata: { kind }
      });
      res.type("text/markdown").send(report);
    })
  );

  app.post(
    "/api/import",
    safe(async (req, res) => {
      const body = z.object({ state: z.unknown() }).safeParse(req.body);
      if (!body.success) return res.status(400).json({ error: "Invalid import payload." });
      res.status(202).json({
        ok: true,
        message: "Import endpoint accepts validated JSON envelopes only in MVP."
      });
    })
  );
  app.get(
    "/api/export",
    safe(async (_req, res) => res.json(await store.load()))
  );

  return app;
}
