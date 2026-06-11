import { z } from "zod";

export const severitySchema = z.enum(["critical", "high", "medium", "low", "info"]);
export const statusSchema = z.enum([
  "open",
  "mitigated",
  "accepted-risk",
  "needs-review",
  "verified",
  "closed"
]);
export const evidenceResultSchema = z.enum(["pass", "fail", "needs-review"]);
export const reviewStatusSchema = z.enum(["draft", "in-review", "approved", "rejected"]);
export const approvalStageSchema = z.enum([
  "draft safety case",
  "engineering review",
  "safety review",
  "security review",
  "management approval",
  "release approved",
  "release blocked"
]);
export const approvalDecisionSchema = z.enum(["requested", "approved", "rejected", "blocked"]);

export const systemCreateSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().min(5).max(2000),
  scope: z.string().min(3).max(2000),
  owner: z.string().min(2).max(120),
  domain: z.string().min(2).max(120),
  assumptions: z.string().max(2000).default("")
});

export const requirementSchema = z.object({
  systemId: z.string().min(1),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(2000),
  owner: z.string().min(2).max(120),
  status: statusSchema.default("open")
});

export const hazardSchema = z.object({
  systemId: z.string().min(1),
  requirementIds: z.array(z.string()).default([]),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(2000),
  severity: severitySchema,
  status: statusSchema.default("open"),
  owner: z.string().min(2).max(120),
  releaseBlocking: z.boolean().default(false)
});

export const riskSchema = z.object({
  systemId: z.string().min(1),
  hazardId: z.string().min(1),
  title: z.string().min(3).max(160),
  level: severitySchema,
  status: statusSchema.default("open"),
  businessImpact: z.string().max(2000).default(""),
  acceptedRiskJustification: z.string().max(2000).optional(),
  owner: z.string().min(2).max(120)
});

export const mitigationSchema = z.object({
  systemId: z.string().min(1),
  requirementIds: z.array(z.string()).default([]),
  hazardId: z.string().optional(),
  riskId: z.string().optional(),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(2000),
  owner: z.string().min(2).max(120),
  status: statusSchema.default("open")
});

export const evidenceSchema = z.object({
  systemId: z.string().min(1),
  requirementId: z.string().optional(),
  hazardId: z.string().optional(),
  riskId: z.string().optional(),
  title: z.string().min(3).max(160),
  evidenceType: z.string().min(2).max(120),
  reference: z.string().min(2).max(600),
  result: evidenceResultSchema,
  date: z.string().min(8).max(40),
  owner: z.string().min(2).max(120),
  notes: z.string().max(2000).default(""),
  checksum: z.string().max(160).optional(),
  reviewStatus: reviewStatusSchema.default("draft"),
  reviewDueDate: z.string().max(40).optional()
});

export const checklistUpdateSchema = z.object({
  completed: z.boolean().optional(),
  evidenceIds: z.array(z.string()).optional(),
  notes: z.string().max(1200).optional()
});

export const approvalSchema = z.object({
  systemId: z.string().min(1),
  stage: approvalStageSchema,
  approver: z.string().min(2).max(120),
  decision: approvalDecisionSchema,
  notes: z.string().max(2000).default("")
});

export type Severity = z.infer<typeof severitySchema>;
export type SafetyStatus = z.infer<typeof statusSchema>;
export type EvidenceResult = z.infer<typeof evidenceResultSchema>;
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;
export type ApprovalStage = z.infer<typeof approvalStageSchema>;
export type ApprovalDecision = z.infer<typeof approvalDecisionSchema>;

type Stamped = { id: string; createdAt: string; updatedAt: string };

export type SafetySystem = Stamped & z.infer<typeof systemCreateSchema>;
export type Requirement = Stamped & z.infer<typeof requirementSchema>;
export type Hazard = Stamped & z.infer<typeof hazardSchema>;
export type Risk = Stamped & z.infer<typeof riskSchema>;
export type Mitigation = Stamped & z.infer<typeof mitigationSchema>;
export type EvidenceItem = Stamped & z.infer<typeof evidenceSchema>;
export type ChecklistItem = Stamped & {
  systemId: string;
  profileId: string;
  title: string;
  description: string;
  completed: boolean;
  evidenceIds: string[];
  notes?: string;
};
export type Approval = Stamped &
  z.infer<typeof approvalSchema> & {
    timestamp: string;
    unresolvedBlockerSummary: string[];
  };

export type AuditEvent = {
  id: string;
  timestamp: string;
  actor: string;
  eventType: string;
  entityType: string;
  entityId: string;
  severity?: Severity;
  metadata: Record<string, unknown>;
};

export type ComplianceProfile = {
  id: string;
  name: string;
  disclaimer: string;
  items: Array<{ title: string; description: string }>;
};

export type TraceabilityIssue = {
  id: string;
  severity: Severity;
  title: string;
  entityType: string;
  entityId: string;
  releaseBlocking: boolean;
};

export type ReleaseVerdict = {
  status: "ready" | "blocked" | "needs-review";
  blockerCount: number;
  readinessScore: number;
  issues: TraceabilityIssue[];
};

export type SeverityCounts = Record<Severity, number>;

export type StoreState = {
  systems: SafetySystem[];
  requirements: Requirement[];
  hazards: Hazard[];
  risks: Risk[];
  mitigations: Mitigation[];
  evidence: EvidenceItem[];
  checklistItems: ChecklistItem[];
  approvals: Approval[];
  auditLog: AuditEvent[];
  complianceProfiles: ComplianceProfile[];
};
