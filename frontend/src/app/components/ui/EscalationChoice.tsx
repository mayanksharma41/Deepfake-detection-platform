/**
 * EscalationChoice.tsx — Interrupt Panel #4: Content Still Live After 24h.
 *
 * Shown when workflow state has awaiting_interrupt === "escalate".
 * User chooses their next escalation path.
 */
import { useState } from "react";
import { Radio, FileText, Users, Shield } from "lucide-react";
import type { ResumePayload } from "../../../api/workflow";

interface EscalationChoiceProps {
  caseId: string;
  onResume: (payload: ResumePayload) => Promise<void>;
  isLoading?: boolean;
}

type EscalationOption = "dmca" | "lawyer" | "fir";

const OPTIONS: Array<{
  id: EscalationOption;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
  color: string;
}> = [
  {
    id: "dmca",
    label: "Send Formal DMCA Notice",
    sublabel: "Auto-drafted notice sent directly to platform's legal team",
    icon: <FileText size={20} />,
    color: "#FFE600",
  },
  {
    id: "lawyer",
    label: "Connect with Cyber Lawyer",
    sublabel: "Free initial consultation with a verified cyber law specialist",
    icon: <Users size={20} />,
    color: "#A855F7",
  },
  {
    id: "fir",
    label: "File Police Complaint (I4C)",
    sublabel: "Submit FIR via cybercrime.gov.in with your pre-filled complaint",
    icon: <Shield size={20} />,
    color: "#FF3B00",
  },
];

export function EscalationChoice({ caseId, onResume, isLoading }: EscalationChoiceProps) {
  const [selected, setSelected] = useState<EscalationOption | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await onResume({ escalation_choice: selected });
    } finally {
      setSubmitting(false);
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
          <div style={{ width: "48px", height: "48px", background: "#F59E0B", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Radio size={24} color="#000" />
          </div>
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#F2F0E8", marginBottom: "4px" }}>📡 CONTENT STILL LIVE AFTER 24 HOURS</div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>Case {caseId.substring(0, 8)}... · Choose your next escalation step</div>
          </div>
        </div>

        <div style={{ padding: "32px" }}>
          <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "16px", color: "#888", lineHeight: "1.7", marginBottom: "28px" }}>
            Your takedown request was submitted 24 hours ago and the content appears to still be live. Select your next escalation option:
          </p>

          {/* Options */}
          <div style={{ display: "grid", gap: "12px", marginBottom: "32px" }}>
            {OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setSelected(opt.id)}
                style={{
                  width: "100%", textAlign: "left", padding: "20px 24px",
                  background: selected === opt.id ? `${opt.color}14` : "#080808",
                  border: `2px solid ${selected === opt.id ? opt.color : "#1a1a1a"}`,
                  cursor: "pointer", transition: "all 0.2s",
                  display: "flex", alignItems: "center", gap: "20px",
                }}
                onMouseEnter={(e) => { if (selected !== opt.id) (e.currentTarget as HTMLButtonElement).style.borderColor = "#333"; }}
                onMouseLeave={(e) => { if (selected !== opt.id) (e.currentTarget as HTMLButtonElement).style.borderColor = "#1a1a1a"; }}
              >
                <div style={{ width: "44px", height: "44px", background: `${opt.color}22`, border: `1px solid ${opt.color}44`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: opt.color }}>
                  {opt.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: selected === opt.id ? opt.color : "#F2F0E8", marginBottom: "4px" }}>
                    {opt.label}
                  </div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>
                    {opt.sublabel}
                  </div>
                </div>
                <div style={{
                  width: "20px", height: "20px", borderRadius: "50%",
                  border: `2px solid ${selected === opt.id ? opt.color : "#333"}`,
                  background: selected === opt.id ? opt.color : "transparent",
                  flexShrink: 0,
                }} />
              </button>
            ))}
          </div>

          <button
            onClick={handleSubmit}
            disabled={!selected || submitting || isLoading}
            style={{
              width: "100%", padding: "20px", fontFamily: "'Space Mono', monospace",
              fontSize: "15px", fontWeight: 700, color: "#000",
              background: selected && !submitting ? "#FFE600" : "#111",
              border: "none", cursor: selected && !submitting ? "pointer" : "not-allowed",
              transition: "all 0.2s", display: "flex", alignItems: "center", justifyContent: "center", gap: "12px",
            }}
            onMouseEnter={(e) => { if (selected && !submitting) { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 8px 24px rgba(255,230,0,0.3)"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; } }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}
          >
            {submitting
              ? <><div style={{ width: "16px", height: "16px", border: "2px solid #555", borderTopColor: "#000", borderRadius: "50%", animation: "dg-spin 0.8s linear infinite" }} /> CONFIRMING...</>
              : selected
              ? `PROCEED WITH ${OPTIONS.find((o) => o.id === selected)?.label.toUpperCase().split(" ").slice(0, 2).join(" ")} →`
              : "SELECT AN OPTION ABOVE"
            }
          </button>
        </div>
      </div>
      <style>{`@keyframes dg-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
