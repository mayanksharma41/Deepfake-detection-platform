import { useNavigate } from "react-router";
import { Shield, FileText, TrendingUp, CheckCircle, User, BarChart2, ArrowRight, Plus, Award } from "lucide-react";
import { useCase } from "../context/CaseContext";

const STATUS_COLOR: Record<string, string> = {
  open: "#F59E0B",
  in_progress: "#FFE600",
  resolved: "#00C896",
  pending: "#555",
  submitted: "#FFE600",
  removed: "#00C896",
  rejected: "#FF3B00",
};

const STATUS_LABEL: Record<string, string> = {
  open: "OPEN",
  in_progress: "IN PROGRESS",
  resolved: "RESOLVED",
  pending: "PENDING",
  submitted: "SUBMITTED",
  removed: "REMOVED",
  rejected: "REJECTED",
};

export function Dashboard() {
  const navigate = useNavigate();
  const { cases } = useCase();

  const stats = [
    { label: "ACTIVE CASES", value: cases.filter((c) => c.status !== "resolved").length, icon: <BarChart2 size={24} />, color: "#FFE600" },
    { label: "PLATFORMS TARGETED", value: cases.reduce((s, c) => s + c.takedowns.length, 0), icon: <TrendingUp size={24} />, color: "#FF3B00" },
    { label: "REMOVED", value: cases.reduce((s, c) => s + c.takedowns.filter((t) => t.status === "removed").length, 0), icon: <CheckCircle size={24} />, color: "#00C896" },
    { label: "RESOLVED", value: cases.filter((c) => c.status === "resolved").length, icon: <Award size={24} />, color: "#A855F7" },
  ];

  return (
    <div style={{ background: "#FFFFFF", minHeight: "100vh", padding: "80px clamp(24px, 4vw, 80px) 160px" }}>
      <div style={{ maxWidth: "1600px", margin: "0 auto" }}>

        {/* HEADER */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "60px", flexWrap: "wrap", gap: "24px" }}>
          <div>
            <div className="dg-badge dg-badge-yellow" style={{ marginBottom: "20px", padding: "10px 20px" }}>
              <User size={14} /> YOUR CASE DASHBOARD
            </div>
            <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: "16px", fontSize: "24px" }}>
              CASE TRACKER
            </h1>
          </div>
          <button onClick={() => navigate("/onboard")} style={{ background: "#FF3B00", border: "none", padding: "18px 32px", fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(255,59,0,0.3)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
            <Plus size={18} strokeWidth={3} /> NEW SCAN
          </button>
        </div>

        {/* STATS */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "2px", background: "#E5E7EB", marginBottom: "60px" }}>
          {stats.map((s, i) => (
            <div key={i} style={{ background: "#FFFFFF", padding: "40px 32px" }}>
              <div style={{ color: s.color, marginBottom: "16px" }}>{s.icon}</div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(48px, 6vw, 64px)", fontWeight: 700, color: s.color, lineHeight: "1" }}>{s.value}</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#6B7280", letterSpacing: "0.12em", marginTop: "12px" }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* CASES */}
        <div style={{ marginBottom: "24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: "#374151", letterSpacing: "0.1em" }}>ALL CASES</div>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#6B7280" }}>{cases.length} total</div>
        </div>

        <div style={{ display: "grid", gap: "2px", background: "#E5E7EB" }}>
          {cases.length === 0 ? (
            <div style={{ background: "#FFFFFF", padding: "80px", textAlign: "center" }}>
              <Shield size={48} color="#9CA3AF" style={{ margin: "0 auto 20px" } as React.CSSProperties} />
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "20px", color: "#6B7280" }}>NO CASES YET</div>
              <button onClick={() => navigate("/scan")} style={{ marginTop: "24px", background: "#FF3B00", border: "none", padding: "16px 32px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#fff", cursor: "pointer" }}>
                START YOUR FIRST SCAN
              </button>
            </div>
          ) : (
            cases.map((c) => (
              <div key={c.id} style={{ background: "#FFFFFF", padding: "40px 48px", cursor: "pointer", transition: "background 0.15s" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#F9FAFB"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#FFFFFF"; }}
                onClick={() => navigate(`/case/${c.id}`)}>

                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "24px", flexWrap: "wrap" }}>
                  <div style={{ flex: 1 }}>
                    {/* CASE META */}
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px", flexWrap: "wrap" }}>
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", fontWeight: 700, background: "rgba(255,59,0,0.15)", color: "#FF3B00", padding: "6px 12px" }}>{c.contentType.toUpperCase()}</span>
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#6B7280" }}>{c.platformFound}</span>
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#9CA3AF" }}>·</span>
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#6B7280" }}>{new Date(c.createdAt).toLocaleDateString("en-IN")}</span>
                    </div>

                    {/* SCAN RESULT */}
                    {c.scanResult && (
                      <div style={{ display: "flex", alignItems: "center", gap: "24px", marginBottom: "24px" }}>
                        <div>
                          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "36px", fontWeight: 700, color: c.scanResult.verdict === "deepfake" ? "#FF3B00" : c.scanResult.verdict === "uncertain" ? "#F59E0B" : "#00C896", lineHeight: "1.1" }}>
                            {c.scanResult.confidence}%
                          </div>
                          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#6B7280", marginTop: "4px" }}>CONFIDENCE</div>
                        </div>
                        <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: c.scanResult.verdict === "deepfake" ? "#FF3B00" : c.scanResult.verdict === "uncertain" ? "#F59E0B" : "#00C896" }}>
                          {c.scanResult.verdict.toUpperCase()}
                        </div>
                      </div>
                    )}

                    {/* TAKEDOWN STATUS */}
                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                      {c.takedowns.map((td, j) => (
                        <div key={j} style={{ display: "flex", alignItems: "center", gap: "8px", background: "#F3F4F6", border: `1px solid ${STATUS_COLOR[td.status]}22`, padding: "6px 14px" }}>
                          <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: STATUS_COLOR[td.status] }} />
                          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: STATUS_COLOR[td.status] }}>{td.platform}</span>
                          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#6B7280" }}>· {STATUS_LABEL[td.status]}</span>
                        </div>
                      ))}
                      {c.takedowns.length === 0 && (
                        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280" }}>No takedowns filed yet</span>
                      )}
                    </div>
                  </div>

                  {/* STATUS BADGE */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "12px" }}>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", fontWeight: 700, color: STATUS_COLOR[c.status], border: `1px solid ${STATUS_COLOR[c.status]}44`, padding: "8px 16px" }}>{STATUS_LABEL[c.status]}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      {c.evidencePdfUrl && <FileText size={18} color="#A855F7" />}
                      {c.dmcaDrafted && <Shield size={18} color="#FFE600" />}
                    </div>
                    <ArrowRight size={20} color="#9CA3AF" style={{ marginTop: "8px" } as React.CSSProperties} />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* QUICK ACTIONS */}
        <div style={{ marginTop: "60px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "2px", background: "#E5E7EB" }}>
          {[
            { label: "CONTINUE DETECTION", desc: "Upload your next file", icon: <BarChart2 size={24} />, path: "/detect", color: "#FFE600" },
            { label: "FILE TAKEDOWNS", desc: "Report to platforms", icon: <TrendingUp size={24} />, path: "/takedown", color: "#FF3B00" },
            { label: "LEGAL ESCALATION", desc: "Cybercrime, NGO, lawyers", icon: <Shield size={24} />, path: "/legal", color: "#A855F7" },
          ].map((action) => (
            <button key={action.label} onClick={() => navigate(action.path)} style={{ background: "#FFFFFF", border: "none", padding: "36px", textAlign: "left", cursor: "pointer", transition: "background 0.15s" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#F9FAFB"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#FFFFFF"; }}>
              <div style={{ color: action.color, marginBottom: "16px" }}>{action.icon}</div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#1F2937", marginBottom: "8px", letterSpacing: "0.08em" }}>{action.label}</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280" }}>{action.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
