/**
 * DetectionReview.tsx — Interrupt Panel #2: AI Analysis Review.
 *
 * Shown when workflow state has awaiting_interrupt === "review".
 * User reviews the detection result and confirms before evidence is collected.
 */
import { useState } from "react";
import { Brain, CheckCircle, MessageCircle, AlertTriangle, Eye, Cpu, Layers, FileText } from "lucide-react";
import type { ResumePayload, WorkflowState } from "../../../api/workflow";

interface DetectionReviewProps {
  workflowState: WorkflowState;
  onResume: (payload: ResumePayload) => Promise<void>;
  isLoading?: boolean;
}

const LAYER_LABELS = [
  { icon: <Eye size={14} />, label: "Face Inconsistency" },
  { icon: <Cpu size={14} />, label: "GAN Fingerprint" },
  { icon: <Layers size={14} />, label: "Temporal Flickering" },
  { icon: <FileText size={14} />, label: "Metadata Forensics" },
];

export function DetectionReview({ workflowState, onResume, isLoading }: DetectionReviewProps) {
  const [context, setContext] = useState("");
  const [approving, setApproving] = useState(false);

  // Read from flat WorkflowState fields (backend returns flat structure)
  const result = {
    confidence: workflowState.confidence ?? 0,
    verdict: (workflowState.verdict ?? "uncertain") as "deepfake" | "authentic" | "uncertain",
    face_inconsistency_score: 0,
    gan_fingerprint_score: 0,
    temporal_score: 0,
    metadata_score: 0,
    heatmap_url: undefined as string | undefined,
  };
  // Only show if we have a verdict
  if (!workflowState.verdict) return null;

  const verdictColor =
    result.verdict === "deepfake" ? "#FF3B00" : result.verdict === "uncertain" ? "#F59E0B" : "#00C896";
  const verdictLabel =
    result.verdict === "deepfake" ? "⚠ LIKELY DEEPFAKE" : result.verdict === "uncertain" ? "⚡ UNCERTAIN" : "✓ LIKELY AUTHENTIC";

  const layerScores = [
    result.face_inconsistency_score,
    result.gan_fingerprint_score,
    result.temporal_score,
    result.metadata_score,
  ];

  const handleApprove = async (approved: boolean) => {
    setApproving(true);
    try {
      await onResume({
        detection_approved: approved,
        user_context: context || undefined,
      });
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
          <div style={{ width: "48px", height: "48px", background: verdictColor, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Brain size={24} color="#000" />
          </div>
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#F2F0E8", marginBottom: "4px" }}>ANALYSIS COMPLETE</div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>Review results and confirm before collecting evidence</div>
          </div>
        </div>

        <div style={{ padding: "32px" }}>
          {/* Main verdict */}
          <div style={{ background: "#080808", border: `2px solid ${verdictColor}`, padding: "32px", textAlign: "center", marginBottom: "24px" }}>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "64px", fontWeight: 700, color: verdictColor, lineHeight: 1 }}>
              {result.confidence}%
            </div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: verdictColor, marginTop: "12px", letterSpacing: "0.08em" }}>
              {verdictLabel}
            </div>
          </div>

          {/* Layer scores */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px", background: "#1a1a1a", marginBottom: "24px" }}>
            {layerScores.map((score, i) => (
              <div key={i} style={{ background: "#080808", padding: "20px 24px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#555", marginBottom: "8px" }}>
                  <span style={{ color: "#444" }}>{LAYER_LABELS[i].icon}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px" }}>{LAYER_LABELS[i].label}</span>
                </div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "28px", fontWeight: 700, color: (score ?? 0) > 70 ? "#FF3B00" : (score ?? 0) > 40 ? "#F59E0B" : "#00C896" }}>
                  {score ?? "—"}%
                </div>
              </div>
            ))}
          </div>

          {/* Heatmap */}
          {result.heatmap_url && (
            <div style={{ marginBottom: "24px" }}>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#555", marginBottom: "8px" }}>MANIPULATION HEATMAP</div>
              <img src={result.heatmap_url} alt="Deepfake heatmap" style={{ width: "100%", border: "1px solid #1a1a1a" }} />
            </div>
          )}

          {/* Alert for deepfake */}
          {result.verdict === "deepfake" && (
            <div style={{ background: "rgba(255,59,0,0.08)", border: "1px solid rgba(255,59,0,0.3)", padding: "16px 20px", marginBottom: "24px", display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <AlertTriangle size={18} color="#FF3B00" style={{ flexShrink: 0, marginTop: "2px" }} />
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#FF3B00", lineHeight: "1.6" }}>
                High confidence deepfake detected. Proceeding will initiate evidence collection under IT Act §66E.
              </span>
            </div>
          )}

          {/* Optional context */}
          <div style={{ marginBottom: "24px" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#555", marginBottom: "8px" }}>ADD CONTEXT (OPTIONAL)</div>
            <textarea
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="Any additional details about this content..."
              rows={3}
              style={{ width: "100%", background: "#080808", border: "1px solid #1a1a1a", color: "#888", padding: "14px 16px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", outline: "none", resize: "none", boxSizing: "border-box", lineHeight: "1.6" }}
              onFocus={(e) => { e.currentTarget.style.borderColor = "#FFE600"; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = "#1a1a1a"; }}
            />
          </div>

          {/* Buttons */}
          <div style={{ display: "flex", gap: "16px" }}>
            <button
              onClick={() => handleApprove(false)}
              disabled={isLoading || approving}
              style={{
                flex: 1, padding: "18px", fontFamily: "'Space Mono', monospace",
                fontSize: "13px", fontWeight: 700, color: "#666",
                background: "transparent", border: "1px solid #2A2A2A",
                cursor: "pointer", transition: "all 0.2s",
                display: "flex", alignItems: "center", justifyContent: "center", gap: "8px",
              }}
            >
              <MessageCircle size={14} /> NOT QUITE
            </button>
            <button
              onClick={() => handleApprove(true)}
              disabled={isLoading || approving}
              style={{
                flex: 2, padding: "18px", fontFamily: "'Space Mono', monospace",
                fontSize: "13px", fontWeight: 700,
                color: "#000",
                background: approving ? "#ccc" : "#FFE600",
                border: "none", cursor: approving ? "not-allowed" : "pointer",
                transition: "all 0.2s", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px",
              }}
            >
              {approving
                ? <div style={{ width: "14px", height: "14px", border: "2px solid #555", borderTopColor: "#000", borderRadius: "50%", animation: "dg-spin 0.8s linear infinite" }} />
                : <CheckCircle size={16} />
              }
              {approving ? "CONFIRMING..." : "YES, PROCEED TO EVIDENCE"}
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes dg-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
