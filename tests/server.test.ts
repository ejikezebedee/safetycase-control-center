import { mkdtemp } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.js";
import { evaluateTraceability } from "../src/server/traceability.js";
import { JsonStore } from "../src/server/storage.js";

async function authed() {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "safetycase-data-"));
  const app = createApp(new JsonStore(tmp));
  const agent = request.agent(app);
  await agent
    .post("/api/auth/login")
    .send({ username: "admin", password: "change-this-demo-only-password" })
    .expect(200);
  return { agent, store: new JsonStore(tmp) };
}

async function seed() {
  const { agent } = await authed();
  const system = (
    await agent
      .post("/api/systems")
      .send({
        name: "Inspection AI",
        description: "AI-assisted safety inspection workflow.",
        scope: "Evidence management only.",
        owner: "Safety Lead",
        domain: "AI product"
      })
      .expect(201)
  ).body;
  const requirement = (
    await agent
      .post("/api/requirements")
      .send({
        systemId: system.id,
        title: "Detect unsafe output",
        description: "The system must flag unsafe inspection recommendations.",
        owner: "Req Owner"
      })
      .expect(201)
  ).body;
  const hazard = (
    await agent
      .post("/api/hazards")
      .send({
        systemId: system.id,
        requirementIds: [requirement.id],
        title: "Unsafe recommendation released",
        description: "A wrong recommendation reaches release review.",
        severity: "critical",
        owner: "Hazard Owner",
        releaseBlocking: true
      })
      .expect(201)
  ).body;
  const risk = (
    await agent
      .post("/api/risks")
      .send({
        systemId: system.id,
        hazardId: hazard.id,
        title: "Bad inspection outcome",
        level: "critical",
        status: "accepted-risk",
        owner: "Risk Owner"
      })
      .expect(201)
  ).body;
  return { agent, system, requirement, hazard, risk };
}

describe("SafetyCase API and traceability engine", () => {
  it("rejects protected routes before authentication", async () => {
    const app = createApp(new JsonStore(await mkdtemp(path.join(os.tmpdir(), "safetycase-auth-"))));
    await request(app).get("/api/systems").expect(401);
  });

  it("creates systems, requirements, hazards, risks, mitigations, and evidence metadata", async () => {
    const { agent, system, requirement, hazard, risk } = await seed();
    const mitigation = (
      await agent
        .post("/api/mitigations")
        .send({
          systemId: system.id,
          requirementIds: [requirement.id],
          hazardId: hazard.id,
          riskId: risk.id,
          title: "Human release review",
          description: "Qualified safety reviewer must approve release evidence.",
          owner: "Safety Lead",
          status: "mitigated"
        })
        .expect(201)
    ).body;
    const evidence = (
      await agent
        .post("/api/evidence")
        .send({
          systemId: system.id,
          requirementId: requirement.id,
          hazardId: hazard.id,
          riskId: risk.id,
          title: "Scenario test evidence",
          evidenceType: "test record",
          reference: "EV-001",
          result: "pass",
          date: "2026-06-11",
          owner: "Test Lead",
          reviewStatus: "approved"
        })
        .expect(201)
    ).body;
    expect(mitigation.title).toContain("Human");
    expect(evidence.reference).toBe("EV-001");
  });

  it("detects missing evidence and blocks release approval with critical blockers", async () => {
    const { agent, system } = await seed();
    const blocked = await agent
      .post("/api/approvals")
      .send({
        systemId: system.id,
        stage: "release approved",
        approver: "Manager",
        decision: "approved",
        notes: "Attempt release"
      })
      .expect(409);
    expect(blocked.body.error).toContain("Release approval blocked");
  });

  it("requires accepted-risk justification", async () => {
    const { agent, system } = await seed();
    const verdict = (await agent.get(`/api/systems/${system.id}/verdict`).expect(200)).body;
    expect(JSON.stringify(verdict)).toContain("Accepted risk is missing justification");
  });

  it("allows release readiness after mitigation, evidence, justification, and approvals", async () => {
    const { agent, system, requirement, hazard, risk } = await seed();
    await agent.patch(`/api/hazards/${hazard.id}`).send({ status: "mitigated" }).expect(200);
    await agent
      .patch(`/api/risks/${risk.id}`)
      .send({
        acceptedRiskJustification:
          "Residual risk accepted for internal review after mitigation and evidence.",
        status: "accepted-risk"
      })
      .expect(200);
    await agent
      .post("/api/mitigations")
      .send({
        systemId: system.id,
        requirementIds: [requirement.id],
        hazardId: hazard.id,
        riskId: risk.id,
        title: "Release review gate",
        description: "Release requires safety and management signoff.",
        owner: "Safety Lead",
        status: "mitigated"
      })
      .expect(201);
    await agent
      .post("/api/evidence")
      .send({
        systemId: system.id,
        requirementId: requirement.id,
        hazardId: hazard.id,
        riskId: risk.id,
        title: "Critical hazard test",
        evidenceType: "test",
        reference: "TEST-001",
        result: "pass",
        date: "2026-06-11",
        owner: "QA",
        reviewStatus: "approved"
      })
      .expect(201);
    for (const stage of [
      "engineering review",
      "safety review",
      "security review",
      "management approval"
    ]) {
      await agent
        .post("/api/approvals")
        .send({ systemId: system.id, stage, approver: "Lead", decision: "approved" })
        .expect(201);
    }
    await agent
      .post("/api/approvals")
      .send({
        systemId: system.id,
        stage: "release approved",
        approver: "Manager",
        decision: "approved"
      })
      .expect(201);
    const verdict = (await agent.get(`/api/systems/${system.id}/verdict`).expect(200)).body;
    expect(verdict.status).toBe("ready");
    const report = await agent.post(`/api/systems/${system.id}/reports/safety-case`).expect(200);
    expect(report.text).toContain("Safety Case Report");
  });

  it("creates audit logs and report outputs", async () => {
    const { agent, system } = await seed();
    await agent.post(`/api/systems/${system.id}/reports/traceability`).expect(200);
    const audit = (await agent.get("/api/audit-log").expect(200)).body;
    expect(audit.some((event: any) => event.eventType === "report generated")).toBe(true);
  });

  it("returns safe errors without stack traces or private paths", async () => {
    const { agent } = await authed();
    const response = await agent.post("/api/requirements").send({ bad: true }).expect(400);
    expect(JSON.stringify(response.body)).not.toContain("at ");
    expect(JSON.stringify(response.body)).not.toContain("/tmp/");
  });

  it("exposes compliance profiles", async () => {
    const { agent } = await authed();
    const profiles = (await agent.get("/api/compliance/profiles").expect(200)).body;
    expect(profiles.length).toBeGreaterThanOrEqual(5);
  });

  it("evaluates isolated traceability state directly", () => {
    const verdict = evaluateTraceability(
      {
        systems: [],
        requirements: [],
        hazards: [],
        risks: [],
        mitigations: [],
        evidence: [],
        checklistItems: [],
        approvals: [],
        auditLog: [],
        complianceProfiles: []
      },
      "missing"
    );
    expect(verdict.status).toBe("blocked");
  });
});
