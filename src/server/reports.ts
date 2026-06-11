import type { ReleaseVerdict, StoreState } from "../shared/schema.js";
import { readinessDisclaimer } from "./storage.js";

const table = (headers: string[], rows: string[][]) => {
  const header = `| ${headers.join(" |")} |`;
  const separator = `| ${headers.map(() => " --- ").join("|")} |`;
  return [header, separator, ...rows.map((row) => `| ${row.join(" |")} |`)].join("\n");
};

const safe = (value: unknown) =>
  String(value ?? "")
    .replace(/\n/g, " ")
    .replace(/\|/g, "/");

export function safetyCaseReport(
  state: StoreState,
  systemId: string,
  verdict: ReleaseVerdict
): string {
  const system = state.systems.find((item) => item.id === systemId);
  if (!system) return "# Safety Case Report\n\nSystem not found.\n";
  const requirements = state.requirements.filter((item) => item.systemId === systemId);
  const hazards = state.hazards.filter((item) => item.systemId === systemId);
  const risks = state.risks.filter((item) => item.systemId === systemId);
  const mitigations = state.mitigations.filter((item) => item.systemId === systemId);
  const evidence = state.evidence.filter((item) => item.systemId === systemId);
  const approvals = state.approvals.filter((item) => item.systemId === systemId);

  return `# Safety Case Report: ${system.name}

${readinessDisclaimer}

## System

- Description: ${system.description}
- Scope: ${system.scope}
- Domain: ${system.domain}
- Owner: ${system.owner}
- Assumptions: ${system.assumptions || "None recorded"}

## Requirements Summary

${table(
  ["Requirement", "Owner", "Status"],
  requirements.map((item) => [safe(item.title), safe(item.owner), item.status])
)}

## Hazard Summary

${table(
  ["Hazard", "Severity", "Status", "Owner"],
  hazards.map((item) => [safe(item.title), item.severity, item.status, safe(item.owner)])
)}

## Risk Register

${table(
  ["Risk", "Level", "Status", "Business impact"],
  risks.map((item) => [safe(item.title), item.level, item.status, safe(item.businessImpact)])
)}

## Mitigations

${table(
  ["Mitigation", "Status", "Owner"],
  mitigations.map((item) => [safe(item.title), item.status, safe(item.owner)])
)}

## Evidence Coverage

${table(
  ["Evidence", "Type", "Result", "Review"],
  evidence.map((item) => [
    safe(item.title),
    safe(item.evidenceType),
    item.result,
    item.reviewStatus
  ])
)}

## Unresolved Blockers

${
  verdict.issues
    .filter((item) => item.releaseBlocking)
    .map((item) => `- ${item.severity.toUpperCase()}: ${item.title}`)
    .join("\n") || "None."
}

## Approvals

${table(
  ["Stage", "Decision", "Approver", "Timestamp"],
  approvals.map((item) => [item.stage, item.decision, safe(item.approver), item.timestamp])
)}

## Final Release Verdict

- Status: ${verdict.status}
- Readiness score: ${verdict.readinessScore}
- Release blockers: ${verdict.blockerCount}
`;
}

export function traceabilityMatrixReport(state: StoreState, systemId: string): string {
  const requirements = state.requirements.filter((item) => item.systemId === systemId);
  const hazards = state.hazards.filter((item) => item.systemId === systemId);
  const risks = state.risks.filter((item) => item.systemId === systemId);
  const mitigations = state.mitigations.filter((item) => item.systemId === systemId);
  const evidence = state.evidence.filter((item) => item.systemId === systemId);
  const rows = requirements.flatMap((requirement) => {
    const linkedHazards = hazards.filter((hazard) =>
      hazard.requirementIds.includes(requirement.id)
    );
    if (linkedHazards.length === 0) {
      return [
        [safe(requirement.title), "Missing", "Missing", "Missing", "Missing", requirement.status]
      ];
    }
    return linkedHazards.flatMap((hazard) => {
      const linkedRisks = risks.filter((risk) => risk.hazardId === hazard.id);
      const linkedMitigations = mitigations.filter(
        (mitigation) =>
          mitigation.hazardId === hazard.id || mitigation.requirementIds.includes(requirement.id)
      );
      const linkedEvidence = evidence.filter(
        (item) =>
          item.requirementId === requirement.id ||
          item.hazardId === hazard.id ||
          (item.riskId && linkedRisks.some((risk) => risk.id === item.riskId))
      );
      return [
        [
          safe(requirement.title),
          safe(hazard.title),
          linkedRisks.map((risk) => risk.title).join(", ") || "Missing",
          linkedMitigations.map((mitigation) => mitigation.title).join(", ") || "Missing",
          linkedEvidence.map((item) => item.title).join(", ") || "Missing",
          hazard.status
        ]
      ];
    });
  });
  return `# Traceability Matrix Report

${table(["Requirement", "Hazard", "Risk", "Mitigation", "Evidence", "Status"], rows)}
`;
}

export function executiveRiskReport(
  state: StoreState,
  systemId: string,
  verdict: ReleaseVerdict
): string {
  const risks = state.risks
    .filter((item) => item.systemId === systemId)
    .sort(
      (a, b) =>
        ["critical", "high", "medium", "low", "info"].indexOf(a.level) -
        ["critical", "high", "medium", "low", "info"].indexOf(b.level)
    )
    .slice(0, 10);
  return `# Executive Risk Report

## Top Risks

${table(
  ["Risk", "Level", "Status", "Business impact"],
  risks.map((item) => [safe(item.title), item.level, item.status, safe(item.businessImpact)])
)}

## Unresolved Blockers

${
  verdict.issues
    .filter((item) => item.releaseBlocking)
    .map((item) => `- ${item.title}`)
    .join("\n") || "None."
}

## Release Recommendation

${verdict.status === "ready" ? "Release review can proceed." : "Release should remain blocked until listed blockers are resolved."}
`;
}

export function complianceReadinessReport(
  state: StoreState,
  systemId: string,
  profileId?: string
): string {
  const profile =
    state.complianceProfiles.find((item) => item.id === profileId) ?? state.complianceProfiles[0];
  const items = state.checklistItems.filter(
    (item) => item.systemId === systemId && item.profileId === profile.id
  );
  const completed = items.filter((item) => item.completed);
  const score = items.length ? Math.round((completed.length / items.length) * 100) : 0;
  return `# Compliance Readiness Report

${readinessDisclaimer}

## Selected Checklist Profile

${profile.name}

## Completed Checklist Items

${completed.map((item) => `- ${item.title}`).join("\n") || "None."}

## Missing Evidence

${
  items
    .filter((item) => !item.completed || item.evidenceIds.length === 0)
    .map((item) => `- ${item.title}`)
    .join("\n") || "None."
}

## Readiness Score

${score}

## Certification Disclaimer

This is not certification and does not claim formal compliance with any standard.
`;
}
