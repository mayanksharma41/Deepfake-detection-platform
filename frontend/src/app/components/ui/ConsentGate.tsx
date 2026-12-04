/**
 * ConsentGate.tsx — Interrupt Panel #1: DPDP Act 2023 Consent Gate.
 *
 * Shown when workflow state has awaiting_interrupt === "consent".
 * User must explicitly consent before AI analysis begins.
 */
import { useState } from "react";
import { Lock, Shield, Clock, X, CheckCircle } from "lucide-react";
import type { ResumePayload } from "../../../api/workflow";

interface ConsentGateProps {
  caseId: string;
  onResume: (payload: ResumePayload) => Promise<void>;
  isLoading?: boolean;
}

export function ConsentGate({ caseId, onResume, isLoading }: ConsentGateProps) {
  const [declining, setDeclining] = useState(false);
  const [consenting, setConsenting] = useState(false);

  const handleConsent = async (given: boolean) => {
    if (given) setConsenting(true);
    else setDeclining(true);
    try {
      await onResume({ consent_given: given });
    } finally {
      setConsenting(false);
      setDeclining(false);
    }
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
      backdropFilter: "blur(8px)", zIndex: 1000,
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "24px",
    }}>
      <div style={{
        background: "#0D0D0D", border: "1px solid #2A2A2A",
        maxWidth: "580px", width: "100%",
        boxShadow: "0 40px 120px rgba(0,0,0,0.8)",
      }}>
        {/* Header */}
        <div style={{ background: "#080808", borderBottom: "1px solid #1a1a1a", padding: "24px 32px", display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ width: "48px", height: "48px", background: "#FFE600", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Lock size={24} color="#000" />
          </div>
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#F2F0E8", marginBottom: "4px" }}>
              BEFORE WE ANALYSE YOUR CONTENT
            </div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>
              Case {caseId.substring(0, 8)}... · Consent required under DPDP Act 2023
            </div>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: "32px" }}>
          <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "16px", color: "#888", lineHeight: "1.7", marginBottom: "28px" }}>
            DeepGuard will process your uploaded file using AI analysis. Before we begin, you must confirm your consent.
          </p>

          {/* What we'll do */}
          <div style={{ display: "grid", gap: "12px", marginBottom: "32px" }}>
            {[
              { icon: <Shield size={16} />, text: "Analyse your file using Gemini AI for deepfake indicators" },
              { icon: <Clock size={16} />, text: "Store results securely for maximum 30 days" },
              { icon: <Lock size={16} />, text: "Never share your data without explicit consent" },
              { icon: <CheckCircle size={16} />, text: "Delete your file automatically after analysis" },
            ].map((item, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px", padding: "14px 18px", background: "#0a0a0a", border: "1px solid #1a1a1a" }}>
                <span style={{ color: "#00C896", flexShrink: 0, marginTop: "2px" }}>{item.icon}</span>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#888", lineHeight: "1.5" }}>{item.text}</span>
              </div>
            ))}
          </div>

          {/* Legal basis */}
          <div style={{ background: "rgba(255,230,0,0.04)", border: "1px solid rgba(255,230,0,0.15)", padding: "16px 20px", marginBottom: "32px", display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#FFE600", fontWeight: 700, flexShrink: 0 }}>LEGAL BASIS</span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>DPDP Act 2023 — Section 4 (Lawful Processing) / Section 9 (Sensitive Data). You may withdraw consent at any time.</span>
          </div>

          {/* Buttons */}
          <div style={{ display: "flex", gap: "16px" }}>
            <button
              onClick={() => handleConsent(false)}
              disabled={isLoading || consenting || declining}
              style={{
                flex: 1, padding: "18px", fontFamily: "'Space Mono', monospace",
                fontSize: "14px", fontWeight: 700, color: "#666",
                background: "transparent", border: "1px solid #2A2A2A",
                cursor: "pointer", transition: "all 0.2s", display: "flex",
                alignItems: "center", justifyContent: "center", gap: "8px",
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#555"; (e.currentTarget as HTMLButtonElement).style.color = "#aaa"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#2A2A2A"; (e.currentTarget as HTMLButtonElement).style.color = "#666"; }}
            >
              {declining ? "DECLINING..." : <><X size={14} /> DECLINE</>}
            </button>
            <button
              onClick={() => handleConsent(true)}
              disabled={isLoading || consenting || declining}
              style={{
                flex: 2, padding: "18px", fontFamily: "'Space Mono', monospace",
                fontSize: "14px", fontWeight: 700, color: "#000",
                background: consenting ? "#ccc" : "#FFE600", border: "none",
                cursor: consenting ? "not-allowed" : "pointer",
                transition: "all 0.2s", display: "flex",
                alignItems: "center", justifyContent: "center", gap: "10px",
              }}
              onMouseEnter={(e) => { if (!consenting) { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 8px 24px rgba(255,230,0,0.3)"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; } }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}
            >
              {consenting
                ? <>
                    <div style={{ width: "16px", height: "16px", border: "2px solid #555", borderTopColor: "#000", borderRadius: "50%", animation: "dg-spin 0.8s linear infinite" }} />
                    CONFIRMING...
                  </>
                : <><CheckCircle size={16} /> I CONSENT — BEGIN ANALYSIS</>
              }
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes dg-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
