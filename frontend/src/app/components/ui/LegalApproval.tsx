/**
 * LegalApproval.tsx — Interrupt Panel #3: Legal Section Approval.
 *
 * Shown when workflow state has awaiting_interrupt === "approval".
 * User reviews matched IT Act sections and can edit before approving.
 */
import { useState } from "react";
import { Gavel, CheckCircle, Edit3, X, Plus } from "lucide-react";
import type { ResumePayload, WorkflowState } from "../../../api/workflow";

interface LegalApprovalProps {
  workflowState: WorkflowState;
  onResume: (payload: ResumePayload) => Promise<void>;
  isLoading?: boolean;
}

const KNOWN_SECTIONS: Record<string, string> = {
  "IT Act §66E": "Violation of Privacy — Up to 3 years + ₹2L fine",
  "IT Act §66C": "Identity Theft — Up to 3 years + ₹1L fine",
  "IT Act §66D": "Cheating by Personation using Computer — Up to 3 years + ₹1L fine",
  "IT Act §67": "Publishing Obscene Material — Up to 5 years",
  "IT Act §67A": "Sexually Explicit Material — Up to 5 years + ₹10L fine",
  "IT Act §67B": "Child Pornography — Up to 7 years",
  "IT Act §43": "Damage to Computer — Compensation up to ₹1Cr",
  "DPDP Act §4": "Unlawful Processing — Up to ₹250Cr penalty",
  "DPDP Act §9": "Sensitive Personal Data — Enhanced protections",
  "IPC 354C": "Voyeurism — Up to 3 years first offence",
  "IPC 509": "Word/Act Insulting Modesty — Up to 3 years",
};

export function LegalApproval({ workflowState, onResume, isLoading }: LegalApprovalProps) {
  // Read from flat WorkflowState.applicable_sections (backend returns flat structure)
  const rawSections = workflowState.applicable_sections ?? [];
  const [sections, setSections] = useState<string[]>(rawSections);
  const [editing, setEditing] = useState(false);
  const [newSection, setNewSection] = useState("");
  const [approving, setApproving] = useState(false);

  const removeSection = (s: string) =>
    setSections((prev) => prev.filter((x) => x !== s));

  const addSection = () => {
    if (newSection.trim() && !sections.includes(newSection.trim())) {
      setSections((prev) => [...prev, newSection.trim()]);
      setNewSection("");
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      await onResume({ legal_approved: true, legal_sections: sections });
    } finally {
      setApproving(false);
    }
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
      backdropFilter: "blur(8px)", zIndex: 1000,
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "24px", overflowY: "auto",
    }}>
      <div style={{
        background: "#0D0D0D", border: "1px solid #2A2A2A",
        maxWidth: "620px", width: "100%",
        boxShadow: "0 40px 120px rgba(0,0,0,0.8)",
        marginTop: "auto", marginBottom: "auto",
      }}>
        {/* Header */}
        <div style={{ background: "#080808", borderBottom: "1px solid #1a1a1a", padding: "24px 32px", display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ width: "48px", height: "48px", background: "#A855F7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Gavel size={24} color="#fff" />
          </div>
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#F2F0E8", marginBottom: "4px" }}>⚖ APPLICABLE LAW FOUND</div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>Review and approve before these sections are included in your complaint</div>
          </div>
        </div>

        <div style={{ padding: "32px" }}>
          <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "16px", color: "#888", lineHeight: "1.7", marginBottom: "28px" }}>
            Based on your case details, our AI matched the following Indian legal provisions. These will be included in your evidence PDF and FIR complaint.
          </p>

          {/* Section list */}
          <div style={{ display: "grid", gap: "12px", marginBottom: "24px" }}>
            {sections.map((section) => (
              <div key={section} style={{ display: "flex", alignItems: "flex-start", gap: "12px", padding: "18px 20px", background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.2)" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: "#A855F7", marginBottom: "4px" }}>{section}</div>
                  {KNOWN_SECTIONS[section] && (
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>{KNOWN_SECTIONS[section]}</div>
                  )}
                </div>
                {editing && (
                  <button onClick={() => removeSection(section)} style={{ background: "none", border: "none", color: "#555", cursor: "pointer", padding: "4px" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#FF3B00"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#555"; }}>
                    <X size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Add section (edit mode) */}
          {editing && (
            <div style={{ display: "flex", gap: "12px", marginBottom: "24px" }}>
              <input
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                placeholder="e.g. IT Act §66E"
                onKeyDown={(e) => { if (e.key === "Enter") addSection(); }}
                style={{ flex: 1, background: "#080808", border: "1px solid #2A2A2A", color: "#F2F0E8", padding: "12px 16px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", outline: "none" }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#A855F7"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "#2A2A2A"; }}
              />
              <button onClick={addSection} style={{ background: "#A855F7", border: "none", padding: "12px 20px", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700 }}>
                <Plus size={14} /> ADD
              </button>
            </div>
          )}

          <div style={{ display: "flex", gap: "16px" }}>
            <button
              onClick={() => setEditing(!editing)}
              style={{
                flex: 1, padding: "18px", fontFamily: "'Space Mono', monospace",
                fontSize: "13px", fontWeight: 700, color: editing ? "#A855F7" : "#666",
                background: "transparent", border: `1px solid ${editing ? "#A855F7" : "#2A2A2A"}`,
                cursor: "pointer", transition: "all 0.2s",
                display: "flex", alignItems: "center", justifyContent: "center", gap: "8px",
              }}
            >
              <Edit3 size={14} /> {editing ? "DONE EDITING" : "EDIT SECTIONS"}
            </button>
            <button
              onClick={handleApprove}
              disabled={isLoading || approving || sections.length === 0}
              style={{
                flex: 2, padding: "18px", fontFamily: "'Space Mono', monospace",
                fontSize: "13px", fontWeight: 700, color: "#fff",
                background: approving ? "#7e3af2" : "#A855F7",
                border: "none", cursor: approving ? "not-allowed" : "pointer",
                transition: "all 0.2s", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px",
              }}
              onMouseEnter={(e) => { if (!approving) { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 8px 24px rgba(168,85,247,0.4)"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; } }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}
            >
              {approving
                ? <div style={{ width: "14px", height: "14px", border: "2px solid #9d4edd", borderTopColor: "#fff", borderRadius: "50%", animation: "dg-spin 0.8s linear infinite" }} />
                : <CheckCircle size={16} />
              }
              {approving ? "APPROVING..." : "APPROVE & CONTINUE"}
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes dg-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
