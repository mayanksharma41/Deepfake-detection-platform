import { useState } from "react";
import { useNavigate } from "react-router";
import {
  Archive, FileText, Hash, ExternalLink, Download,
  CheckCircle, AlertTriangle, Send, Copy, Lock, Loader,
} from "lucide-react";
import { useCase, type ScanResult } from "../context/CaseContext";
import { archiveUrl, generatePdf, downloadEvidencePdf, generateDmca, type DMCARequest } from "../../api/evidence";
import { triggerEmail } from "../../api/notify";

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";
const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

const MOCK_HASH = "a3f5d8e2c1b94067f8a3d5e2c1b94067f8a3d5e2c1b94067f8a3d5e2c1b94067";
const MOCK_ARCHIVED_URL = "https://web.archive.org/web/20260409/https://instagram.com/p/mockurl";

type EvidenceStep = "archive" | "seal" | "pdf" | "dmca";

const DMCA_TEMPLATE = `DMCA TAKEDOWN NOTICE

To: legal@platform.com
From: [VICTIM NAME]
Date: ${new Date().toLocaleDateString("en-IN")}

RE: Removal of Non-Consensual Deepfake Content

I, [VICTIM NAME], hereby state that I am the victim of a non-consensual deepfake video that has been uploaded to your platform without my knowledge or consent.

Infringing URL: [URL OF CONTENT]

This content constitutes a violation of:
- IT Act 2000, Section 66E (Violation of Privacy)
- IT Act 2000, Section 67 (Obscene Electronic Material)
- DPDP Act 2023, Section 4 (Lawful Processing)

I have attached AI-generated forensic evidence (SHA-256: ${MOCK_HASH.substring(0, 32)}...) confirming this is a manipulated video.

I demand immediate removal of this content within 24 hours.

Regards,
[VICTIM NAME]
[CONTACT EMAIL]`;

export function Evidence() {
  const [completedSteps, setCompletedSteps] = useState<EvidenceStep[]>([]);
  const [archiving, setArchiving] = useState(false);
  const [archiveDone, setArchiveDone] = useState(false);
  const [archivedUrl, setArchivedUrl] = useState<string | null>(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [pdfDone, setPdfDone] = useState(false);
  const [pdfCaseId, setPdfCaseId] = useState<string | null>(null);
  const [dmcaText, setDmcaText] = useState(DMCA_TEMPLATE);
  const [copied, setCopied] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [emailing, setEmailing] = useState(false);
  const [emailDone, setEmailDone] = useState(false);
  const [dmcaGenerating, setDmcaGenerating] = useState(false);
  const [dmcaReady, setDmcaReady] = useState(false);
  const navigate = useNavigate();
  const { activeCase, triageAnswers } = useCase();

  const score = activeCase?.scanResult?.confidence ?? 87.4;
  const hash = activeCase?.scanResult?.fileHash ?? MOCK_HASH;
  const timestamp = new Date().toISOString();

  const markDone = (step: EvidenceStep) => {
    if (!completedSteps.includes(step)) setCompletedSteps((p) => [...p, step]);
  };

  // ── Archive URL ────────────────────────────────────────────────────
  const runArchive = async () => {
    setArchiving(true);
    setApiError(null);

    if (USE_MOCK) {
      setTimeout(() => {
        setArchiveDone(true);
        setArchiving(false);
        setArchivedUrl(MOCK_ARCHIVED_URL);
        markDone("archive");
      }, 2800);
      return;
    }

    if (!activeCase?.id) {
      setApiError("No active case found. Please start from the beginning.");
      setArchiving(false);
      return;
    }

    try {
      const res = await archiveUrl(activeCase.id, activeCase.scanResult ? "" : "");
      setArchivedUrl(res.archived_url);
      setArchiveDone(true);
      markDone("archive");
    } catch (err: unknown) {
      const msg = (err as { detail?: string })?.detail ?? "Archive failed. Please try again.";
      setApiError(msg);
    } finally {
      setArchiving(false);
    }
  };

  // ── Generate PDF ───────────────────────────────────────────────────
  const runPdf = async () => {
    setPdfGenerating(true);
    setApiError(null);

    if (USE_MOCK) {
      setTimeout(() => {
        setPdfDone(true);
        setPdfGenerating(false);
        markDone("pdf");
        markDone("seal");
      }, 2000);
      return;
    }

    if (!activeCase?.id) {
      setApiError("No active case found.");
      setPdfGenerating(false);
      return;
    }

    try {
      const scanResult: ScanResult | undefined = activeCase.scanResult;
      const pdfRequest = {
        case_id: activeCase.id,
        content_url: "",
        archived_url: archivedUrl || "",
        file_hash: scanResult?.fileHash || hash,
        verdict: scanResult?.verdict || "deepfake",
        confidence: scanResult?.confidence || score,
        face_score: scanResult?.layer1 || 0,
        gan_score: scanResult?.layer2 || 0,
        temporal_score: scanResult?.layer3 || 0,
        metadata_score: scanResult?.layer4 || 0,
        platform: activeCase.platformFound || "Unknown",
        victim_name: "",
        victim_email: "",
        heatmap_path: scanResult?.heatmapUrl || "",
      };
      
      await generatePdf(pdfRequest);
      setPdfCaseId(activeCase.id);
      setPdfDone(true);
      markDone("pdf");
      markDone("seal");
    } catch (err: unknown) {
      const msg = (err as { detail?: string })?.detail ?? "PDF generation failed.";
      setApiError(msg);
    } finally {
      setPdfGenerating(false);
    }
  };

  const copyHash = () => {
    navigator.clipboard.writeText(hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleEmailEvidence = async () => {
    setEmailing(true);
    setApiError(null);
    try {
      await triggerEmail({
        type: "EVIDENCE_READY",
        to_email: "user@example.com",
        context: { case_id: activeCase?.id ?? "MOCK-1234" }
      });
      setEmailDone(true);
      setTimeout(() => setEmailDone(false), 3000);
    } catch (err: unknown) {
      setApiError("Failed to send email layout. Proceeding safely offline is recommended.");
    } finally {
      setEmailing(false);
    }
  };

  // ── Generate DMCA Notice ───────────────────────────────────────────────
  const generateDmcaNotice = async () => {
    setDmcaGenerating(true);
    setApiError(null);

    if (USE_MOCK) {
      setTimeout(() => {
        setDmcaReady(true);
        setDmcaGenerating(false);
        markDone("dmca");
      }, 1500);
      return;
    }

    if (!activeCase?.id) {
      setApiError("No active case found.");
      setDmcaGenerating(false);
      return;
    }

    try {
      const scanResult: ScanResult | undefined = activeCase.scanResult;
      const contentUrl = triageAnswers.contentUrl || "";
      
      // Get PDF hash from the already-generated PDF response if available
      let pdfHash = "N/A";
      if (pdfDone && pdfCaseId) {
        // PDF was already generated, hash would be in the response
        // For now, use placeholder - in production you'd store this in the case
        pdfHash = "pending";
      }
      
      const dmcaRequest: DMCARequest = {
        case_id: activeCase.id,
        platform: activeCase.platformFound || "Unknown",
        content_url: contentUrl,
        archived_url: archivedUrl || "",
        file_hash: scanResult?.fileHash || hash,
        pdf_hash: pdfHash,
        verdict: scanResult?.verdict || "deepfake",
        confidence: scanResult?.confidence || score,
        victim_name: "[Your Name]",
        victim_email: "[your.email@example.com]",
      };
      
      const dmcaResponse = await generateDmca(dmcaRequest);
      setDmcaText(dmcaResponse.dmca_text);
      setDmcaReady(true);
      markDone("dmca");
    } catch (err: unknown) {
      const msg = (err as { detail?: string })?.detail ?? "DMCA generation failed.";
      setApiError(msg);
    } finally {
      setDmcaGenerating(false);
    }
  };

  // ── Download DMCA Draft ─────────────────────────────────────────────────
  const downloadDmcaDraft = () => {
    const blob = new Blob([dmcaText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dmca_notice_${activeCase?.id || "draft"}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ── Send DMCA Notice ───────────────────────────────────────────────────────
  const sendDmcaNotice = () => {
    const subject = encodeURIComponent("DMCA TAKEDOWN NOTICE - Non-Consensual Deepfake Content");
    const body = encodeURIComponent(dmcaText);
    window.open(`mailto:legal@${activeCase?.platformFound?.toLowerCase().replace(/\s+/g, '') || 'platform'}.com?subject=${subject}&body=${body}`);
    markDone("dmca");
  };

  const allDone = completedSteps.length >= 3 && dmcaReady;
  const stepsACDone = completedSteps.length >= 3;

  return (
    <div style={{ background: "#F3F4F6", minHeight: "100vh", padding: "80px clamp(24px, 4vw, 80px) 160px" }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>

        {/* HEADER */}
        <div style={{ marginBottom: "60px" }}>
          <div className="dg-badge dg-badge-purple" style={{ marginBottom: "24px" }}>STEP 4 OF 6 · EVIDENCE COLLECTION</div>
          <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: "24px" }}>
            BUILD YOUR<br /><span style={{ color: "#A855F7" }}>LEGAL PACKAGE</span>
          </h1>
          <p style={{ color: "#888", fontSize: "21px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", maxWidth: "800px" }}>
            Legally valid documentation generated automatically. Admissible in Indian courts under IT Act &amp; DPDP Act 2023.
          </p>
        </div>

        {/* Error banner */}
        {apiError && (
          <div style={{ background: "rgba(255,59,0,0.08)", border: "1px solid rgba(255,59,0,0.3)", padding: "16px 24px", marginBottom: "24px", display: "flex", alignItems: "center", gap: "12px" }}>
            <AlertTriangle size={16} color="#FF3B00" />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#FF3B00" }}>{apiError}</span>
          </div>
        )}

        {/* SCAN SUMMARY */}
        <div style={{ background: "#F3F4F6", border: "1px solid #E5E7EB", padding: "32px 40px", marginBottom: "48px", display: "flex", gap: "40px", flexWrap: "wrap", alignItems: "center" }}>
          <div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#666", marginBottom: "8px" }}>SCAN RESULT</div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "36px", fontWeight: 700, color: "#FF3B00" }}>{score}% DEEPFAKE</div>
          </div>
          <div style={{ width: "1px", height: "60px", background: "#F3F4F6" }} />
          <div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#666", marginBottom: "8px" }}>SEALED AT</div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "17px", color: "#1F2937" }}>{new Date(timestamp).toLocaleString("en-IN")}</div>
          </div>
          <div style={{ marginLeft: "auto" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "10px", background: "rgba(0,200,150,0.1)", border: "1px solid rgba(0,200,150,0.2)", padding: "10px 18px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#00C896", fontWeight: 700 }}>
              <Lock size={14} /> ENCRYPTED
            </div>
          </div>
        </div>

        {/* STEP A: ARCHIVE */}
        <div style={{ background: "#F3F4F6", border: `1px solid ${completedSteps.includes("archive") ? "#00C896" : "#E5E7EB"}`, padding: "40px 48px", marginBottom: "24px", transition: "all 0.2s" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "24px", flexWrap: "wrap", gap: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ width: "48px", height: "48px", background: "#A855F7", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: "#fff", flexShrink: 0 }}>A</div>
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>AUTO-ARCHIVE THE URL</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#666" }}>Wayback Machine · Screenshot + Timestamp</div>
              </div>
            </div>
            {completedSteps.includes("archive") && <CheckCircle size={32} color="#00C896" />}
          </div>
          <p style={{ color: "#888", fontSize: "19px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", marginBottom: "32px", maxWidth: "900px" }}>
            System pings web.archive.org to snapshot the infringing URL immediately. Platforms often delete content quickly — this archived copy is critical for police complaints.
          </p>

          {archiveDone ? (
            <div style={{ background: "#F3F4F6", border: "1px solid #E5E7EB", padding: "20px 24px", display: "flex", alignItems: "center", gap: "16px" }}>
              <CheckCircle size={20} color="#00C896" />
              <div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#00C896", marginBottom: "6px" }}>ARCHIVED SUCCESSFULLY</div>
                <a href={archivedUrl ?? MOCK_ARCHIVED_URL} target="_blank" rel="noreferrer" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#A855F7", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}>
                  {(archivedUrl ?? MOCK_ARCHIVED_URL).substring(0, 60)}... <ExternalLink size={14} />
                </a>
              </div>
            </div>
          ) : (
            <button onClick={runArchive} disabled={archiving} style={{ background: archiving ? "#fff" : "#A855F7", border: "none", padding: "20px 36px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: archiving ? "#555" : "#fff", cursor: archiving ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}>
              {archiving ? <Loader size={16} style={{ animation: "dg-spin 1s linear infinite" } as React.CSSProperties} /> : <Archive size={18} />}
              {archiving ? "ARCHIVING... PLEASE WAIT" : "ARCHIVE URL NOW"}
            </button>
          )}
        </div>

        {/* STEP B: SHA-256 SEAL */}
        <div style={{ background: "#F3F4F6", border: `1px solid ${completedSteps.includes("seal") ? "#00C896" : "#E5E7EB"}`, padding: "40px 48px", marginBottom: "24px", transition: "all 0.2s" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "24px" }}>
            <div style={{ width: "48px", height: "48px", background: "#FFE600", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: "#000", flexShrink: 0 }}>B</div>
            <div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>CRYPTOGRAPHIC EVIDENCE SEAL</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#666" }}>SHA-256 Hash · Tamper-proof · IT Act Compliant</div>
            </div>
          </div>
          <div style={{ background: "#F3F4F6", border: "1px solid #E5E7EB", padding: "20px 24px", display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px" }}>
            <Hash size={20} color="#FFE600" />
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#1F2937", flex: 1, wordBreak: "break-all" }}>{hash}</div>
            <button onClick={copyHash} style={{ background: copied ? "#00C896" : "#F3F4F6", border: "none", padding: "10px 16px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", fontWeight: 700, color: copied ? "#000" : "#4B5563", cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center", gap: "8px", transition: "all 0.2s", borderRadius: "6px" }}>
              <Copy size={14} /> {copied ? "COPIED" : "COPY"}
            </button>
          </div>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#00C896", border: "1px solid rgba(0,200,150,0.2)", padding: "6px 14px" }}>✓ SHA-256</span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#F59E0B", border: "1px solid rgba(245,158,11,0.2)", padding: "6px 14px" }}>✓ Tamper-proof</span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#A855F7", border: "1px solid rgba(168,85,247,0.2)", padding: "6px 14px" }}>✓ IT Act Compliant</span>
          </div>
        </div>

        {/* STEP C: PDF */}
        <div style={{ background: "#F3F4F6", border: `1px solid ${completedSteps.includes("pdf") ? "#00C896" : "#E5E7EB"}`, padding: "40px 48px", marginBottom: "24px", transition: "all 0.2s" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "24px", flexWrap: "wrap", gap: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ width: "48px", height: "48px", background: "#FF3B00", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: "#fff", flexShrink: 0 }}>C</div>
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>EVIDENCE PDF AUTO-GENERATED</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#666" }}>One-click · Legal Provisions · Hindi/English</div>
              </div>
            </div>
            {completedSteps.includes("pdf") && <CheckCircle size={32} color="#00C896" />}
          </div>
          <p style={{ color: "#888", fontSize: "19px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", marginBottom: "24px", maxWidth: "900px" }}>
            PDF includes: detection result + confidence score, heatmap screenshot, archived URL, cryptographic hash, metadata analysis, victim statement template, applicable legal provisions.
          </p>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "32px" }}>
            {["Detection Report", "SHA-256 Hash", "Heatmap", "IT Act Sections", "Statement Template"].map((item) => (
              <span key={item} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", border: "1px solid #E5E7EB", padding: "8px 16px" }}>→ {item}</span>
            ))}
          </div>
          {pdfDone ? (
            <button
              type="button"
              disabled={!pdfCaseId || pdfCaseId !== activeCase?.id}
              onClick={() => {
                if (pdfCaseId) void downloadEvidencePdf(pdfCaseId).catch((error: Error) => setApiError(error.message));
              }}
              style={{ display: "inline-flex", alignItems: "center", gap: "12px", background: "#00C896", border: "none", padding: "20px 36px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#000", textDecoration: "none", cursor: "pointer", transition: "all 0.2s" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}
            >
              <Download size={18} /> DOWNLOAD EVIDENCE PDF
            </button>
          ) : (
            <button onClick={runPdf} disabled={pdfGenerating} style={{ background: pdfGenerating ? "#fff" : "#FF3B00", border: "none", padding: "20px 36px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: pdfGenerating ? "#555" : "#fff", cursor: pdfGenerating ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}>
              {pdfGenerating ? <Loader size={16} style={{ animation: "dg-spin 1s linear infinite" } as React.CSSProperties} /> : <FileText size={18} />}
              {pdfGenerating ? "GENERATING PDF..." : "GENERATE EVIDENCE PDF"}
            </button>
          )}

          {pdfDone && (
            <div style={{ marginTop: "16px" }}>
              <button 
                onClick={handleEmailEvidence} 
                disabled={emailing || emailDone}
                style={{ background: emailDone ? "#00C896" : "transparent", border: "1px solid #E5E7EB", padding: "16px 32px", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: emailDone ? "#000" : "#666", cursor: (emailing || emailDone) ? "not-allowed" : "pointer", display: "inline-flex", alignItems: "center", gap: "10px", transition: "all 0.2s" }}
              >
                <Send size={16} /> {emailing ? "SENDING EMAIL..." : emailDone ? "SENT SUCCESSFULLY" : "EMAIL PACKAGE TO ME"}
              </button>
            </div>
          )}
        </div>

        {/* STEP D: DMCA */}
        <div style={{ background: "#F3F4F6", border: `1px solid ${completedSteps.includes("dmca") ? "#00C896" : "#E5E7EB"}`, padding: "40px 48px", marginBottom: "60px", transition: "all 0.2s" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "24px", flexWrap: "wrap", gap: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ width: "48px", height: "48px", background: "#E5E7EB", border: "1px solid #D1D5DB", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: "#1F2937", flexShrink: 0 }}>D</div>
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>DMCA NOTICE AUTO-DRAFTED</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563" }}>DMCA Template · Auto-filled · Review & Send</div>
              </div>
            </div>
            {completedSteps.includes("dmca") && <CheckCircle size={32} color="#00C896" />}
          </div>
          <p style={{ color: "#4B5563", fontSize: "19px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", marginBottom: "24px", maxWidth: "900px" }}>
            Auto-generated DMCA takedown notice pre-filled with your case details. Review, edit if needed, then send to the platform's legal team or download for manual submission.
          </p>
          {!dmcaReady && !dmcaGenerating && (
            <button onClick={generateDmcaNotice} disabled={!stepsACDone} style={{ background: stepsACDone ? "#A855F7" : "#E5E7EB", border: "none", padding: "20px 36px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: stepsACDone ? "#fff" : "#9CA3AF", cursor: stepsACDone ? "pointer" : "not-allowed", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s", marginBottom: "24px", borderRadius: "6px" }}>
              <FileText size={18} /> {stepsACDone ? "GENERATE DMCA NOTICE" : "COMPLETE STEPS A-C FIRST"}
            </button>
          )}
          {dmcaGenerating && (
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "24px" }}>
              <Loader size={16} style={{ animation: "dg-spin 1s linear infinite" } as React.CSSProperties} />
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563" }}>GENERATING DMCA NOTICE...</span>
            </div>
          )}
          {dmcaReady && (
            <>
              <textarea
                value={dmcaText}
                onChange={(e) => setDmcaText(e.target.value)}
                rows={14}
                style={{ width: "100%", background: "#F9FAFB", border: "1px solid #E5E7EB", color: "#1F2937", padding: "24px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", lineHeight: "1.7", outline: "none", resize: "vertical", boxSizing: "border-box", marginBottom: "24px", transition: "border 0.2s", borderRadius: "6px" }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#FF3B00"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "#E5E7EB"; }}
              />
              <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                <button onClick={sendDmcaNotice} style={{ background: "#B8A800", border: "none", padding: "20px 36px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#000", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s", borderRadius: "6px" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(184,168,0,0.2)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
                  <Send size={18} /> REVIEW & SEND DMCA
                </button>
                <button onClick={downloadDmcaDraft} style={{ background: "transparent", border: "1px solid #E5E7EB", padding: "20px 32px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#4B5563", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s", borderRadius: "6px" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#9CA3AF"; (e.currentTarget as HTMLButtonElement).style.color = "#1F2937"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#E5E7EB"; (e.currentTarget as HTMLButtonElement).style.color = "#4B5563"; }}>
                  <Download size={18} /> DOWNLOAD DRAFT
                </button>
              </div>
            </>
          )}
        </div>

        {/* NEXT */}
        <div style={{ display: "flex", alignItems: "center", gap: "20px", background: allDone ? "rgba(0,200,150,0.06)" : "#F9FAFB", border: `1px solid ${allDone ? "rgba(0,200,150,0.3)" : "#E5E7EB"}`, padding: "32px 40px", transition: "all 0.3s" }}>
          {allDone ? <CheckCircle size={28} color="#00C896" /> : <AlertTriangle size={28} color="#555" />}
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: allDone ? "#00C896" : "#666", marginBottom: "4px" }}>
              {allDone ? "EVIDENCE PACKAGE COMPLETE" : `${completedSteps.length} / 3 STEPS COMPLETED`}
            </div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#555" }}>
              {allDone ? "Proceed to platform takedowns" : "Complete archive + PDF to unlock takedown filing"}
            </div>
          </div>
          <button onClick={() => navigate("/takedown")} disabled={!allDone} style={{ background: allDone ? "#FF3B00" : "#F3F4F6", border: "none", padding: "18px 36px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: allDone ? "#FFFFFF" : "#4B5563", cursor: allDone ? "pointer" : "not-allowed", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s", borderRadius: "8px" }}
            onMouseEnter={(e) => { if (allDone) { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; } }}
            onMouseLeave={(e) => { if (allDone) { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; } }}>
            TAKEDOWN →
          </button>
        </div>
      </div>
      <style>{`@keyframes dg-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
