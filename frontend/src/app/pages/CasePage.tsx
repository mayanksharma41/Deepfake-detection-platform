import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { Shield, Download, CheckCircle, Clock, Loader } from "lucide-react";
import { useCase } from "../context/CaseContext";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

const STATUS_COLOR: Record<string, string> = {
  open: "#F59E0B", in_progress: "#FFE600", resolved: "#00C896",
  pending: "#555", submitted: "#FFE600", removed: "#00C896", rejected: "#FF3B00",
  triaged: "#A855F7", detection_complete: "#FFE600", evidence_collected: "#3B82F6",
  legal_reviewed: "#8B5CF6", takedown_initiated: "#FF3B00", completed: "#00C896",
  escalated: "#FF3B00", notification_sent: "#00C896",
};

const WORKFLOW_LABELS: Record<string, string> = {
  triaged: "TRIAGED", detection_complete: "DETECTION DONE", evidence_collected: "EVIDENCE COLLECTED",
  legal_reviewed: "LEGAL REVIEWED", takedown_initiated: "TAKEDOWN STARTED", completed: "COMPLETED",
  escalated: "ESCALATED", notification_sent: "NOTIFIED",
};

export function CasePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { cases } = useCase();
  const c = cases.find((x) => x.id === id);
  const [workflowState, setWorkflowState] = useState<Record<string, any> | null>(null);
  const [loadingWf, setLoadingWf] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoadingWf(true);
    fetch(`${API}/workflow/${id}/state`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => setWorkflowState(data))
      .catch(() => setWorkflowState(null))
      .finally(() => setLoadingWf(false));
  }, [id]);

  const pdfUrl = workflowState?.pdf_url || c?.evidencePdfUrl;
  const wfStatus = workflowState?.status;
  const applicableSections: string[] = workflowState?.applicable_sections || [];

  if (!c) return (
    <div style={{ background: "#FFFFFF", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "80px 24px" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "20px", color: "#6B7280", marginBottom: "24px" }}>CASE NOT FOUND</div>
        <button onClick={() => navigate("/dashboard")} style={{ background: "#FF3B00", border: "none", padding: "16px 32px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: "#fff", cursor: "pointer", transition: "all 0.2s" }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 8px 24px rgba(255,59,0,0.3)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
          BACK TO DASHBOARD
        </button>
      </div>
    </div>
  );

  const TIMELINE = [
    { label: "Case Created", done: true, date: new Date(c.createdAt).toLocaleDateString("en-IN") },
    { label: "Detection Complete", done: !!c.scanResult || wfStatus === "detection_complete" || ["evidence_collected","legal_reviewed","takedown_initiated","completed"].includes(wfStatus), date: c.scanResult?.scannedAt ? new Date(c.scanResult.scannedAt).toLocaleDateString("en-IN") : wfStatus === "detection_complete" ? "Done" : "—" },
    { label: "Evidence Collected", done: !!c.evidencePdfUrl || !!workflowState?.evidence_collected || ["legal_reviewed","takedown_initiated","completed"].includes(wfStatus), date: pdfUrl ? "PDF Available" : "—" },
    { label: "Legal Reviewed", done: !!workflowState?.legal_reviewed || ["takedown_initiated","completed"].includes(wfStatus), date: applicableSections.length > 0 ? applicableSections.join(", ") : "—" },
    { label: "Completed", done: wfStatus === "completed" || c.status === "resolved", date: wfStatus === "completed" ? "Complete" : "—" },
  ];

  return (
    <div style={{ background: "#FFFFFF", minHeight: "100vh", padding: "80px clamp(24px, 4vw, 80px) 160px" }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        {/* HEADER */}
        <div style={{ marginBottom: "60px" }}>
          <div className="dg-badge dg-badge-orange" style={{ marginBottom: "24px", padding: "10px 20px" }}>
            <Shield size={14} /> CASE DETAILS
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "24px", marginBottom: "16px", flexWrap: "wrap" }}>
            <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: "0" }}>CASE #{id?.split("-")[1]?.toUpperCase()}</h1>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", fontWeight: 700, background: "rgba(255,59,0,0.15)", color: "#FF3B00", padding: "6px 12px" }}>{c.status.replace("_", " ").toUpperCase()}</div>
          </div>
          <p style={{ color: "#4B5563", fontSize: "18px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", maxWidth: "800px" }}>
            Track your case progress through detection, evidence collection, legal review, and platform takedowns.
          </p>
        </div>

        {/* TIMELINE */}
        <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", padding: "40px 48px", marginBottom: "32px", borderRadius: "8px" }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#374151", letterSpacing: "0.1em", marginBottom: "40px" }}>CASE TIMELINE</div>
          <div style={{ display: "flex", gap: "0", overflowX: "auto", paddingBottom: "20px" }}>
            {TIMELINE.map((step, i) => (
              <div key={i} style={{ flex: "0 0 auto", minWidth: "160px", textAlign: "center", position: "relative" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: step.done ? "#00C896" : "#F3F4F6", border: `2px solid ${step.done ? "#00C896" : "#E5E7EB"}`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                  {step.done ? <CheckCircle size={20} color="#000" /> : <Clock size={18} color="#6B7280" />}
                </div>
                {i < TIMELINE.length - 1 && <div style={{ position: "absolute", top: "20px", left: "50%", width: "100%", height: "3px", background: step.done ? "#00C896" : "#E5E7EB" }} />}
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: step.done ? "#1F2937" : "#6B7280", marginBottom: "6px", fontWeight: 700 }}>{step.label}</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#6B7280" }}>{step.date}</div>
              </div>
            ))}
          </div>
        </div>

        {/* SCAN RESULT */}
        {c.scanResult && (
          <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", padding: "40px 48px", marginBottom: "32px", borderRadius: "8px" }}>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#374151", letterSpacing: "0.1em", marginBottom: "32px" }}>DETECTION RESULT</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "2px", background: "#E5E7EB" }}>
              <div style={{ background: "#FFFFFF", padding: "32px 24px" }}>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#6B7280", marginBottom: "12px" }}>CONFIDENCE</div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "40px", fontWeight: 700, color: "#FF3B00", lineHeight: "1" }}>{c.scanResult.confidence}%</div>
              </div>
              {[c.scanResult.layer1, c.scanResult.layer2, c.scanResult.layer3, c.scanResult.layer4].map((l, i) => (
                <div key={i} style={{ background: "#FFFFFF", padding: "32px 24px" }}>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#6B7280", marginBottom: "12px" }}>LAYER {i + 1}</div>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "32px", fontWeight: 700, color: l > 70 ? "#FF3B00" : l > 40 ? "#F59E0B" : "#00C896", lineHeight: "1" }}>{l}%</div>
                </div>
              ))}
            </div>
            {c.scanResult.fileHash && (
              <div style={{ marginTop: "24px", padding: "20px 24px", background: "#FFFFFF", border: "1px solid #E5E7EB", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280", wordBreak: "break-all", borderRadius: "6px" }}>
                SHA-256: {c.scanResult.fileHash}
              </div>
            )}
          </div>
        )}

        {/* TAKEDOWNS */}
        <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", padding: "40px 48px", marginBottom: "32px", borderRadius: "8px" }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#374151", letterSpacing: "0.1em", marginBottom: "32px" }}>PLATFORM TAKEDOWNS</div>
          {c.takedowns.length === 0 ? (
            <div style={{ fontSize: '15px', color: '#6B7280', fontFamily: "'IBM Plex Mono', monospace", marginTop: '6px' }}>No takedowns filed yet.</div>
          ) : (
            <div style={{ display: "grid", gap: "2px", background: "#E5E7EB" }}>
              {c.takedowns.map((td, i) => (
                <div key={i} style={{ background: "#FFFFFF", padding: "24px 32px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "16px" }}>
                  <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, color: "#1F2937", fontSize: "20px" }}>{td.platform}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: STATUS_COLOR[td.status] }} />
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: STATUS_COLOR[td.status], fontWeight: 700 }}>{td.status.toUpperCase()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <button onClick={() => navigate("/takedown")} style={{ marginTop: "32px", background: "#FF3B00", border: "none", padding: "20px 32px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(255,59,0,0.3)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
            FILE MORE TAKEDOWNS
          </button>
        </div>

        {/* WORKFLOW STATUS */}
        {loadingWf && <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "32px" }}><Loader size={16} style={{ animation: "dg-spin 1s linear infinite" } as React.CSSProperties} /><span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#6B7280" }}>Loading workflow state...</span></div>}
        {wfStatus && wfStatus !== "open" && (
          <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", padding: "40px 48px", marginBottom: "32px", borderRadius: "8px" }}>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#374151", letterSpacing: "0.1em", marginBottom: "24px" }}>WORKFLOW STATUS</div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "16px" }}>
              <div style={{ width: "12px", height: "12px", borderRadius: "50%", background: STATUS_COLOR[wfStatus] || "#6B7280" }} />
              <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: STATUS_COLOR[wfStatus] || "#6B7280" }}>{WORKFLOW_LABELS[wfStatus] || wfStatus.replace("_", " ").toUpperCase()}</span>
            </div>
            {applicableSections.length > 0 && (
              <>
                <span style={{ fontSize: '14px', fontWeight: 700, letterSpacing: '0.1em', color: '#6B7280', fontFamily: "'IBM Plex Mono', monospace", marginBottom: '12px', display: 'block' }}>APPLICABLE LEGAL SECTIONS:</span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {applicableSections.map((s: string) => (
                    <span key={s} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#A855F7", border: "1px solid rgba(168,85,247,0.3)", padding: "6px 12px", borderRadius: "4px" }}>{s}</span>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ACTIONS */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px", background: "#E5E7EB", borderRadius: "8px", overflow: "hidden" }}>
          {pdfUrl && (
            <a href={pdfUrl.startsWith("http") ? pdfUrl : `http://localhost:8000${pdfUrl}`} target="_blank" rel="noreferrer" style={{ background: "#FFFFFF", border: "none", padding: "32px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "16px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#A855F7", textDecoration: "none", transition: "background 0.2s" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.background = "#F9FAFB"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.background = "#FFFFFF"; }}>
              <Download size={20} /> DOWNLOAD EVIDENCE PDF
            </a>
          )}
          <button onClick={() => navigate("/legal")} style={{ background: "#FFFFFF", border: "none", padding: "32px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "16px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#6B7280", transition: "background 0.2s" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#F9FAFB"; e.currentTarget.style.color = "#1F2937"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#FFFFFF"; e.currentTarget.style.color = "#6B7280"; }}>
            <Shield size={20} /> LEGAL ESCALATION
          </button>
        </div>
      </div>
    </div>
  );
}
