import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import type { AuditEvent, ComplianceProfile, StoreState } from "../shared/schema.js";

export const readinessDisclaimer =
  "This tool supports internal readiness and evidence organization. It does not replace certification, legal review, regulator approval, or qualified safety engineering judgment.";

export const complianceProfiles: ComplianceProfile[] = [
  {
    id: "automotive-functional-safety",
    name: "Automotive functional safety inspired checklist",
    disclaimer: readinessDisclaimer,
    items: [
      {
        title: "Safety goals identified",
        description: "Document system-level safety goals, assumptions, and operating scope."
      },
      {
        title: "Hazards linked to requirements",
        description: "Every safety-relevant requirement has hazard assessment coverage."
      },
      {
        title: "Verification evidence captured",
        description: "High-risk hazards have test or analysis evidence metadata."
      }
    ]
  },
  {
    id: "automotive-cybersecurity",
    name: "Automotive cybersecurity inspired checklist",
    disclaimer: readinessDisclaimer,
    items: [
      {
        title: "Threat-informed safety assumptions reviewed",
        description: "Cybersecurity assumptions that affect safety are recorded."
      },
      {
        title: "Security review approval captured",
        description: "Security review is complete before release approval."
      },
      {
        title: "Residual risk justification present",
        description: "Accepted risk entries include owner and justification."
      }
    ]
  },
  {
    id: "ai-risk-management",
    name: "AI risk management inspired checklist",
    disclaimer: readinessDisclaimer,
    items: [
      {
        title: "AI behavior boundaries documented",
        description: "Operational design assumptions and limits are explicit."
      },
      {
        title: "Evaluation evidence mapped",
        description: "Model or system evaluations link to requirements and hazards."
      },
      {
        title: "Human review workflow recorded",
        description: "Review and approval decisions include accountable owners."
      }
    ]
  },
  {
    id: "drone-uas-readiness",
    name: "Drone/UAS release-readiness inspired checklist",
    disclaimer: readinessDisclaimer,
    items: [
      {
        title: "Non-control evidence scope confirmed",
        description: "The system stores safety evidence only and does not control aircraft."
      },
      {
        title: "Release blockers reviewed",
        description: "Flight-safety relevant blockers are resolved or formally rejected."
      },
      {
        title: "Test evidence currency checked",
        description: "Evidence review dates are current for release decisions."
      }
    ]
  },
  {
    id: "generic-safety-critical",
    name: "Generic safety-critical software checklist",
    disclaimer: readinessDisclaimer,
    items: [
      {
        title: "Requirements traceability complete",
        description: "Requirements trace to hazards, mitigations, evidence, and approvals."
      },
      {
        title: "Critical blockers closed",
        description: "No critical release blockers remain open."
      },
      {
        title: "Safety case report generated",
        description: "A release-readiness report exists for review."
      }
    ]
  }
];

const emptyState = (): StoreState => ({
  systems: [],
  requirements: [],
  hazards: [],
  risks: [],
  mitigations: [],
  evidence: [],
  checklistItems: [],
  approvals: [],
  auditLog: [],
  complianceProfiles
});

export class JsonStore {
  private readonly dataDir: string;
  private readonly filePath: string;
  private state: StoreState | undefined;

  constructor(dataDir = process.env.SAFETYCASE_DATA_DIR ?? "./safetycase-data") {
    this.dataDir = path.resolve(dataDir);
    this.filePath = path.join(this.dataDir, "safetycase.json");
  }

  async load(): Promise<StoreState> {
    if (this.state) return this.state;
    await mkdir(this.dataDir, { recursive: true });
    try {
      this.state = JSON.parse(await readFile(this.filePath, "utf8")) as StoreState;
      this.state.complianceProfiles = complianceProfiles;
    } catch {
      this.state = emptyState();
      await this.save();
    }
    return this.state;
  }

  async save(): Promise<void> {
    if (!this.state) return;
    await mkdir(this.dataDir, { recursive: true });
    const temp = `${this.filePath}.tmp`;
    await writeFile(temp, `${JSON.stringify(this.state, null, 2)}\n`, "utf8");
    await rename(temp, this.filePath);
  }

  async mutate<T>(fn: (state: StoreState) => T): Promise<T> {
    const state = await this.load();
    const result = fn(state);
    await this.save();
    return result;
  }

  async audit(event: Omit<AuditEvent, "id" | "timestamp">): Promise<void> {
    await this.mutate((state) => {
      state.auditLog.unshift({ id: nanoid(), timestamp: new Date().toISOString(), ...event });
    });
  }
}
