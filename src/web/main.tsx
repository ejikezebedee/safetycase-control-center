import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle,
  ClipboardCheck,
  FileText,
  Gauge,
  GitBranch,
  KeyRound,
  ListChecks,
  Lock,
  ShieldCheck,
  Workflow
} from "lucide-react";
import "./styles.css";

const api = async (path: string, init: RequestInit = {}) => {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    ...init
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Request failed");
  const contentType = res.headers.get("content-type") ?? "";
  return contentType.includes("text/markdown") ? res.text() : res.json();
};

function App() {
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState("overview");
  const [dashboard, setDashboard] = useState<any>();
  const [systems, setSystems] = useState<any[]>([]);
  const [requirements, setRequirements] = useState<any[]>([]);
  const [hazards, setHazards] = useState<any[]>([]);
  const [risks, setRisks] = useState<any[]>([]);
  const [mitigations, setMitigations] = useState<any[]>([]);
  const [evidence, setEvidence] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [checklist, setChecklist] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [report, setReport] = useState("");

  const system = systems[0];
  const load = async () => {
    const [dash, sys, req, haz, risk, mit, ev, app, list, log] = await Promise.all([
      api("/api/dashboard"),
      api("/api/systems"),
      api("/api/requirements"),
      api("/api/hazards"),
      api("/api/risks"),
      api("/api/mitigations"),
      api("/api/evidence"),
      api("/api/approvals"),
      api("/api/compliance/checklist"),
      api("/api/audit-log")
    ]);
    setDashboard(dash);
    setSystems(sys);
    setRequirements(req);
    setHazards(haz);
    setRisks(risk);
    setMitigations(mit);
    setEvidence(ev);
    setApprovals(app);
    setChecklist(list);
    setAudit(log);
  };

  useEffect(() => {
    if (authed) void load();
  }, [authed]);

  const metrics = useMemo(
    () => [
      ["Requirements", dashboard?.totalRequirements ?? 0],
      ["Hazards", dashboard?.totalHazards ?? 0],
      ["Open high risk", dashboard?.openHighRiskHazards ?? 0],
      ["Mitigated risks", dashboard?.mitigatedRisks ?? 0],
      ["Missing evidence", dashboard?.missingTestEvidence ?? 0],
      ["Blockers", dashboard?.unresolvedBlockers ?? 0],
      ["Approval", dashboard?.approvalStatus ?? "draft safety case"],
      ["Verdict", dashboard?.finalReleaseReadinessVerdict ?? "needs-review"]
    ],
    [dashboard]
  );

  if (!authed) {
    return (
      <main className="auth-shell">
        <section className="auth-panel">
          <div className="mark">
            <ShieldCheck size={34} />
          </div>
          <h1>SafetyCase Control Center</h1>
          <p>
            Local-first safety evidence, hazard traceability, and release readiness for AI-enabled
            systems.
          </p>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              setError("");
              const form = new FormData(event.currentTarget);
              try {
                await api("/api/auth/login", {
                  method: "POST",
                  body: JSON.stringify({
                    username: form.get("username"),
                    password: form.get("password")
                  })
                });
                setAuthed(true);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Login failed");
              }
            }}
          >
            <label>
              Username
              <input name="username" defaultValue="admin" />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                defaultValue="change-this-demo-only-password"
              />
            </label>
            <button>
              <KeyRound size={16} /> Unlock local console
            </button>
          </form>
          {error && <p className="error">{error}</p>}
        </section>
      </main>
    );
  }

  const submit = async (path: string, body: Record<string, unknown>) => {
    setError("");
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
  };

  return (
    <main className="app-shell">
      <aside>
        <div className="brand">
          <ShieldCheck /> SafetyCase
        </div>
        {[
          ["overview", Gauge],
          ["requirements", ClipboardCheck],
          ["hazards", AlertTriangle],
          ["risks", GitBranch],
          ["mitigations", Workflow],
          ["evidence", FileText],
          ["compliance", ListChecks],
          ["approvals", Lock],
          ["audit", FileText],
          ["reports", FileText],
          ["settings", ShieldCheck]
        ].map(([key, Icon]: any) => (
          <button
            className={active === key ? "active" : ""}
            key={key}
            onClick={() => setActive(key)}
          >
            <Icon size={16} /> {key}
          </button>
        ))}
      </aside>
      <section className="workspace">
        <header>
          <div>
            <h1>{active === "overview" ? "Release Readiness" : active}</h1>
            <p>
              This tool supports internal readiness and evidence organization. It does not replace
              certification, legal review, regulator approval, or qualified safety engineering
              judgment.
            </p>
          </div>
          <button onClick={load}>Refresh</button>
        </header>
        {error && <div className="banner">{error}</div>}

        {active === "overview" && (
          <>
            <section className="metrics">
              {metrics.map(([label, value]) => (
                <article key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </section>
            <Form
              title="Register system"
              fields={["name", "description", "scope", "owner", "domain", "assumptions"]}
              onSubmit={(body: Record<string, unknown>) => submit("/api/systems", body)}
              defaults={{
                name: "Autonomous Inspection AI",
                description: "AI-assisted inspection workflow with human release review.",
                scope: "Evidence management only; no hardware control.",
                owner: "Safety Lead",
                domain: "AI-enabled robotics support"
              }}
            />
          </>
        )}

        {active === "requirements" && (
          <>
            <Form
              title="Create requirement"
              disabled={!system}
              fields={["title", "description", "owner"]}
              onSubmit={(body: Record<string, unknown>) =>
                submit("/api/requirements", { ...body, systemId: system.id })
              }
            />
            <Table rows={requirements} />
          </>
        )}
        {active === "hazards" && (
          <>
            <Form
              title="Create hazard"
              disabled={!system}
              fields={["title", "description", "owner", "severity"]}
              onSubmit={(body: Record<string, unknown>) =>
                submit("/api/hazards", {
                  ...body,
                  systemId: system.id,
                  requirementIds: requirements[0] ? [requirements[0].id] : [],
                  severity: body.severity || "critical",
                  releaseBlocking: true
                })
              }
            />
            <Table rows={hazards} />
          </>
        )}
        {active === "risks" && (
          <>
            <Form
              title="Create risk"
              disabled={!system || !hazards[0]}
              fields={["title", "owner", "level", "businessImpact", "acceptedRiskJustification"]}
              onSubmit={(body: Record<string, unknown>) =>
                submit("/api/risks", {
                  ...body,
                  systemId: system.id,
                  hazardId: hazards[0].id,
                  level: body.level || "high"
                })
              }
            />
            <Table rows={risks} />
          </>
        )}
        {active === "mitigations" && (
          <>
            <Form
              title="Add mitigation"
              disabled={!system}
              fields={["title", "description", "owner"]}
              onSubmit={(body: Record<string, unknown>) =>
                submit("/api/mitigations", {
                  ...body,
                  systemId: system.id,
                  requirementIds: requirements[0] ? [requirements[0].id] : [],
                  hazardId: hazards[0]?.id,
                  riskId: risks[0]?.id,
                  status: "mitigated"
                })
              }
            />
            <Table rows={mitigations} />
          </>
        )}
        {active === "evidence" && (
          <>
            <Form
              title="Add evidence metadata"
              disabled={!system}
              fields={[
                "title",
                "evidenceType",
                "reference",
                "result",
                "date",
                "owner",
                "notes",
                "checksum"
              ]}
              defaults={{ result: "pass", date: new Date().toISOString().slice(0, 10) }}
              onSubmit={(body: Record<string, unknown>) =>
                submit("/api/evidence", {
                  ...body,
                  systemId: system.id,
                  requirementId: requirements[0]?.id,
                  hazardId: hazards[0]?.id,
                  riskId: risks[0]?.id,
                  reviewStatus: "approved"
                })
              }
            />
            <Table rows={evidence} />
          </>
        )}
        {active === "compliance" && <Table rows={checklist} />}
        {active === "approvals" && (
          <>
            <Form
              title="Record approval"
              disabled={!system}
              fields={["stage", "approver", "decision", "notes"]}
              defaults={{ stage: "engineering review", decision: "approved" }}
              onSubmit={(body: Record<string, unknown>) =>
                submit("/api/approvals", { ...body, systemId: system.id })
              }
            />
            <Table rows={approvals} />
          </>
        )}
        {active === "audit" && <Table rows={audit} />}
        {active === "reports" && (
          <section className="report-actions">
            {["safety-case", "traceability", "executive", "compliance"].map((kind) => (
              <button
                key={kind}
                disabled={!system}
                onClick={async () =>
                  setReport(
                    await api(`/api/systems/${system.id}/reports/${kind}`, { method: "POST" })
                  )
                }
              >
                {kind}
              </button>
            ))}
            <pre>{report}</pre>
          </section>
        )}
        {active === "settings" && (
          <section className="settings">
            <h2>Local-first MVP limits</h2>
            <p>
              Evidence files are not uploaded. Store metadata references only. JSON storage is
              atomic and local; production upgrade path is SQLite/PostgreSQL/Supabase-compatible
              schema.
            </p>
          </section>
        )}
      </section>
    </main>
  );
}

function Form({ title, fields, onSubmit, defaults = {}, disabled = false }: any) {
  return (
    <form
      className="card form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        onSubmit(Object.fromEntries(form.entries()));
        event.currentTarget.reset();
      }}
    >
      <h2>{title}</h2>
      <div className="form-grid">
        {fields.map((field: string) => (
          <label key={field}>
            {field}
            <input name={field} defaultValue={defaults[field] ?? ""} disabled={disabled} />
          </label>
        ))}
      </div>
      <button disabled={disabled}>Save</button>
    </form>
  );
}

function Table({ rows }: { rows: any[] }) {
  const keys = Object.keys(rows[0] ?? {}).slice(0, 6);
  return (
    <section className="card table">
      {rows.length === 0 ? (
        <p>No records yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              {keys.map((key) => (
                <th key={key}>{key}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {keys.map((key) => (
                  <td key={key}>{String(row[key] ?? "").slice(0, 80)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
