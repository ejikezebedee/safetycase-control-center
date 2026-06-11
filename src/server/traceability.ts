import type {
  Approval,
  EvidenceItem,
  Hazard,
  ReleaseVerdict,
  Requirement,
  StoreState,
  TraceabilityIssue
} from "../shared/schema.js";

const blockingStatuses = new Set(["open", "needs-review"]);

function issue(input: Omit<TraceabilityIssue, "id">): TraceabilityIssue {
  return {
    id: `${input.entityType}:${input.entityId}:${input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    ...input
  };
}

function isStale(evidence: EvidenceItem, now = new Date()): boolean {
  if (!evidence.reviewDueDate) return false;
  const due = new Date(evidence.reviewDueDate);
  return Number.isFinite(due.getTime()) && due.getTime() < now.getTime();
}

export function evaluateTraceability(state: StoreState, systemId: string): ReleaseVerdict {
  const requirements = state.requirements.filter((item) => item.systemId === systemId);
  const hazards = state.hazards.filter((item) => item.systemId === systemId);
  const risks = state.risks.filter((item) => item.systemId === systemId);
  const mitigations = state.mitigations.filter((item) => item.systemId === systemId);
  const evidence = state.evidence.filter((item) => item.systemId === systemId);
  const approvals = state.approvals.filter((item) => item.systemId === systemId);
  const issues: TraceabilityIssue[] = [];

  const hazardsForRequirement = (requirement: Requirement) =>
    hazards.filter((hazard) => hazard.requirementIds.includes(requirement.id));
  const mitigationsForHazard = (hazard: Hazard) =>
    mitigations.filter((mitigation) => mitigation.hazardId === hazard.id);
  const evidenceForHazardOrRisk = (hazard: Hazard) => {
    const linkedRisks = risks.filter((risk) => risk.hazardId === hazard.id).map((risk) => risk.id);
    return evidence.filter(
      (item) => item.hazardId === hazard.id || (item.riskId && linkedRisks.includes(item.riskId))
    );
  };
  const approvalsByDecision = (decision: Approval["decision"]) =>
    approvals.filter((approval) => approval.decision === decision);

  for (const requirement of requirements) {
    if (!requirement.owner.trim()) {
      issues.push(
        issue({
          severity: "medium",
          title: "Missing responsible owner",
          entityType: "requirement",
          entityId: requirement.id,
          releaseBlocking: false
        })
      );
    }
    if (hazardsForRequirement(requirement).length === 0) {
      issues.push(
        issue({
          severity: "high",
          title: "Requirement has no hazard assessment",
          entityType: "requirement",
          entityId: requirement.id,
          releaseBlocking: true
        })
      );
    }
  }

  for (const hazard of hazards) {
    const linkedMitigations = mitigationsForHazard(hazard);
    const linkedEvidence = evidenceForHazardOrRisk(hazard);
    if (!hazard.owner.trim()) {
      issues.push(
        issue({
          severity: "medium",
          title: "Missing responsible owner",
          entityType: "hazard",
          entityId: hazard.id,
          releaseBlocking: false
        })
      );
    }
    if (linkedMitigations.length === 0) {
      issues.push(
        issue({
          severity: hazard.severity,
          title: "Hazard has no mitigation",
          entityType: "hazard",
          entityId: hazard.id,
          releaseBlocking: hazard.severity === "critical"
        })
      );
    }
    if (
      (hazard.severity === "critical" || hazard.severity === "high") &&
      linkedEvidence.length === 0
    ) {
      issues.push(
        issue({
          severity: hazard.severity,
          title: "High or critical hazard has no test evidence",
          entityType: "hazard",
          entityId: hazard.id,
          releaseBlocking: true
        })
      );
    }
    if (hazard.releaseBlocking && blockingStatuses.has(hazard.status)) {
      issues.push(
        issue({
          severity: hazard.severity,
          title: "Unresolved release-blocking safety issue",
          entityType: "hazard",
          entityId: hazard.id,
          releaseBlocking: true
        })
      );
    }
  }

  for (const risk of risks) {
    if (risk.status === "accepted-risk" && !risk.acceptedRiskJustification?.trim()) {
      issues.push(
        issue({
          severity: risk.level,
          title: "Accepted risk is missing justification",
          entityType: "risk",
          entityId: risk.id,
          releaseBlocking: risk.level === "critical" || risk.level === "high"
        })
      );
    }
    if ((risk.level === "critical" || risk.level === "high") && blockingStatuses.has(risk.status)) {
      issues.push(
        issue({
          severity: risk.level,
          title: "Unresolved high-risk issue",
          entityType: "risk",
          entityId: risk.id,
          releaseBlocking: true
        })
      );
    }
  }

  for (const mitigation of mitigations) {
    if (mitigation.requirementIds.length === 0) {
      issues.push(
        issue({
          severity: "medium",
          title: "Mitigation has no linked requirement",
          entityType: "mitigation",
          entityId: mitigation.id,
          releaseBlocking: false
        })
      );
    }
  }

  for (const item of evidence) {
    if (!item.hazardId && !item.riskId) {
      issues.push(
        issue({
          severity: "medium",
          title: "Test evidence has no linked hazard or risk",
          entityType: "evidence",
          entityId: item.id,
          releaseBlocking: false
        })
      );
    }
    if (item.result === "fail") {
      issues.push(
        issue({
          severity: "critical",
          title: "Failed safety test",
          entityType: "evidence",
          entityId: item.id,
          releaseBlocking: true
        })
      );
    }
    if (isStale(item)) {
      issues.push(
        issue({
          severity: "medium",
          title: "Evidence is older than configured review date",
          entityType: "evidence",
          entityId: item.id,
          releaseBlocking: false
        })
      );
    }
  }

  const approvedStages = new Set(approvalsByDecision("approved").map((approval) => approval.stage));
  for (const stage of [
    "engineering review",
    "safety review",
    "security review",
    "management approval"
  ] as const) {
    if (!approvedStages.has(stage)) {
      issues.push(
        issue({
          severity: "high",
          title: `Missing approval for ${stage}`,
          entityType: "approval",
          entityId: stage,
          releaseBlocking: true
        })
      );
    }
  }

  const blockers = issues.filter((item) => item.releaseBlocking);
  const totalChecks = Math.max(
    1,
    requirements.length + hazards.length + risks.length + mitigations.length + evidence.length + 4
  );
  const readinessScore = Math.max(
    0,
    Math.round(((totalChecks - blockers.length) / totalChecks) * 100)
  );

  return {
    status: blockers.length > 0 ? "blocked" : issues.length > 0 ? "needs-review" : "ready",
    blockerCount: blockers.length,
    readinessScore,
    issues
  };
}

export function unresolvedBlockerSummary(verdict: ReleaseVerdict): string[] {
  return verdict.issues
    .filter((item) => item.releaseBlocking)
    .map(
      (item) =>
        `${item.severity.toUpperCase()}: ${item.title} (${item.entityType}:${item.entityId})`
    );
}
