import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import {
  Upload, Link, Zap, AlertTriangle, CheckCircle, Lock,
  MessageCircle, ArrowRight, Eye, Cpu, Layers, FileText, X, WifiOff,
} from "lucide-react";
import { useCase } from "../context/CaseContext";
import { useAuth } from "../context/AuthContext";
import { uploadFile, pollScanResult } from "../../api/scans";
import { useWorkflowState } from "../hooks/useWorkflowState";
import { ConsentGate } from "../components/ui/ConsentGate";
import { DetectionReview } from "../components/ui/DetectionReview";

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";

type DetectState = "idle" | "uploading" | "analyzing" | "done" | "error";

const LAYERS = [
  { n: 1, label: "Face Inconsistency", desc: "Eye area, hairline, jawline artifacts", icon: <Eye size={20} /> },
  { n: 2, label: "GAN Fingerprint", desc: "AI generation pattern detection", icon: <Cpu size={20} /> },
  { n: 3, label: "Temporal Flickering", desc: "Frame-to-frame inconsistencies", icon: <Layers size={20} /> },
  { n: 4, label: "Metadata Forensics", desc: "Device, software, timestamp analysis", icon: <FileText size={20} /> },
];

function generateMockResult() {
  const confidence = Math.random() * 65 + 25;
  return {
    confidence: Math.round(confidence * 10) / 10,
    verdict: (confidence > 70 ? "deepfake" : confidence > 40 ? "uncertain" : "authentic") as "deepfake" | "uncertain" | "authentic",
    layer1: Math.round(confidence + (Math.random() - 0.5) * 20),
    layer2: Math.round(confidence + (Math.random() - 0.5) * 25),
    layer3: Math.round(confidence + (Math.random() - 0.5) * 15),
    layer4: Math.round(confidence + (Math.random() - 0.5) * 30),
    hash: Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""),
    heatmapUrl: undefined as string | undefined,
    scannedAt: new Date().toISOString(),
  };
}

type Result = ReturnType<typeof generateMockResult>;

export function Detect() {
  const [state, setState] = useState<DetectState>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [pasteMode, setPasteMode] = useState(false);
  const [progress, setProgress] = useState([0, 0, 0, 0]);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { updateCase, activeCase, cases, setActiveCase, createCase } = useCase();
  const { token } = useAuth();

  // Workflow state polling (non-mock)
  const { currentInterrupt, workflowState, resumeInterrupt, isLoading: workflowLoading } =
    useWorkflowState(activeCase?.id);

  // Auto-select the most recent case if activeCase is lost (e.g. on page refresh)
  useEffect(() => {
    if (!activeCase && cases.length > 0) {
      setActiveCase(cases[0]);
    }
  }, [activeCase, cases, setActiveCase]);

  // Simulate layer progress in mock mode
  const simulateMockProgress = () => {
    LAYERS.forEach((_, i) => {
      const delay = i * 600;
      setTimeout(() => {
        let val = 0;
        const iv = setInterval(() => {
          val += Math.random() * 6 + 2;
          if (val >= 100) { val = 100; clearInterval(iv); }
          setProgress((prev) => { const n = [...prev]; n[i] = Math.min(Math.round(val), 100); return n; });
        }, 60);
      }, delay);
    });
  };

  const startAnalysis = async () => {
    if (!file && !url) return;
    setErrorMsg(null);
    setState("uploading");
    setProgress([0, 0, 0, 0]);
    setUploadPercent(0);

    if (USE_MOCK) {
      // ── Mock mode ──────────────────────────────────────────────────
      setTimeout(() => setState("analyzing"), 1500);
      simulateMockProgress();
      setTimeout(() => {
        setState("done");
        const r = generateMockResult();
        setResult(r);
        if (activeCase) {
          updateCase(activeCase.id, {
            scanResult: {
              id: `scan-${Date.now()}`,
              confidence: r.confidence,
              verdict: r.verdict,
              layer1: r.layer1,
              layer2: r.layer2,
              layer3: r.layer3,
              layer4: r.layer4,
              fileHash: r.hash,
              scannedAt: r.scannedAt,
            },
          });
        }
      }, 6500);
      return;
    }

    // ── Real API mode ─────────────────────────────────────────────────
    // Auto-create a case if none is active so users can scan directly
    let currentCaseId = activeCase?.id;
    if (!currentCaseId) {
      try {
        const newCase = await createCase({
          contentType: file
            ? file.type.startsWith("video/") ? "video"
              : file.type.startsWith("audio/") ? "audio"
              : "image"
            : "video",
          platformFound: "unknown",
          isIntimate: false,
        });
        currentCaseId = newCase.id;
      } catch (err) {
        // If no case is active and creation fails, fallback to 'guest' so the user can still test the upload
        currentCaseId = undefined;
      }
    }

    if (!file) {
      setErrorMsg("Please upload a file (URL scanning requires a file for now).");
      setState("idle");
      return;
    }

    try {
      // Upload
      const uploadRes = await uploadFile(file, currentCaseId ?? "", (pct) => {
        setUploadPercent(pct);
        if (pct >= 100) setState("analyzing");
      });

      setScanId(uploadRes.scan_id);
      setState("analyzing");
      simulateMockProgress();

      // Poll — 3-minute timeout (models load slowly on first run)
      const finalResult = await pollScanResult(
        uploadRes.scan_id,
        3000,          // poll every 3s
        undefined,     // onUpdate callback
        180_000,       // 3-minute hard timeout
      );

      if (finalResult.status === "failed") {
        setErrorMsg(
          finalResult.error ??
          "Analysis failed. The detection engine may still be loading ML models on first run. Please wait 30 seconds and retry."
        );
        setState("error");
        return;
      }

      const mapped: Result = {
        confidence: finalResult.confidence ?? 0,
        verdict: finalResult.verdict ?? "uncertain",
        layer1: finalResult.face_inconsistency_score ?? 0,
        layer2: finalResult.gan_fingerprint_score ?? 0,
        layer3: finalResult.temporal_score ?? 0,
        layer4: finalResult.metadata_score ?? 0,
        hash: finalResult.file_hash ?? "",
        heatmapUrl: finalResult.heatmap_url,
        scannedAt: finalResult.scanned_at ?? new Date().toISOString(),
      };
      setResult(mapped);
      setProgress([100, 100, 100, 100]);
      setState("done");

      if (currentCaseId && currentCaseId !== "guest") {
        updateCase(currentCaseId, {
          scanResult: {
            id: uploadRes.scan_id,
            confidence: mapped.confidence,
            verdict: mapped.verdict,
            layer1: mapped.layer1,
            layer2: mapped.layer2,
            layer3: mapped.layer3,
            layer4: mapped.layer4,
            fileHash: mapped.hash,
            heatmapUrl: mapped.heatmapUrl,
            scannedAt: mapped.scannedAt,
          },
        });
      }
    } catch (err: unknown) {
      const msg = (err as { detail?: string })?.detail ?? "Upload failed. Please try again.";
      setErrorMsg(msg);
      setState("error");
    }
  };

  const verdictColor = result
    ? result.verdict === "deepfake" ? "#FF3B00" : result.verdict === "uncertain" ? "#F59E0B" : "#00C896"
    : "#fff";
  const verdictLabel = result
    ? result.verdict === "deepfake" ? "LIKELY DEEPFAKE" : result.verdict === "uncertain" ? "UNCERTAIN" : "LIKELY AUTHENTIC"
    : "";
  const verdictIcon = result
    ? result.verdict === "deepfake" ? "⚠" : result.verdict === "uncertain" ? "⚡" : "✓"
    : "";

  return (
    <div style={{ background: "#FFFFFF", minHeight: "100vh", padding: "80px clamp(24px, 4vw, 80px) 160px" }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>

        {/* Interrupt panels — these overlay everything */}
        {!USE_MOCK && activeCase && currentInterrupt === "consent" && (
          <ConsentGate caseId={activeCase.id} onResume={resumeInterrupt} isLoading={workflowLoading} />
        )}
        {!USE_MOCK && activeCase && currentInterrupt === "review" && workflowState && (
          <DetectionReview workflowState={workflowState} onResume={resumeInterrupt} isLoading={workflowLoading} />
        )}

        {/* HEADER */}
        <div style={{ marginBottom: "60px" }}>
          <div className="dg-badge dg-badge-yellow" style={{ marginBottom: "24px" }}>
            STEP 3 OF 6 · DEEPFAKE DETECTION ENGINE
          </div>
          <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: "24px" }}>
            AI ANALYSIS<br /><span style={{ color: "#FFE600" }}>WITH 4-LAYER DETECTION</span>
          </h1>
          <p style={{ color: "#374151", fontSize: "21px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", maxWidth: "900px" }}>
            Upload suspicious content. AI runs face inconsistency, GAN fingerprint, temporal flickering, and metadata forensics simultaneously. Results in 15–45 seconds.
          </p>
        </div>

        {/* ENCRYPTION BADGE */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px", background: "#F3F4F6", border: "1px solid #E5E7EB", padding: "16px 24px", marginBottom: "40px", maxWidth: "max-content" }}>
          <Lock size={18} color="#059669" />
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563" }}>File encrypted on upload · Auto-deleted 72 hours after scan · Zero human access</span>
        </div>

        {/* ERROR STATE */}
        {state === "error" && (
          <div style={{ background: "rgba(255,59,0,0.08)", border: "1px solid rgba(255,59,0,0.3)", padding: "20px 24px", marginBottom: "32px", display: "flex", alignItems: "center", gap: "16px" }}>
            <WifiOff size={20} color="#FF3B00" />
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: "#FF3B00", marginBottom: "4px" }}>ANALYSIS FAILED</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563" }}>{errorMsg}</div>
            </div>
            <button onClick={() => { setState("idle"); setErrorMsg(null); }} style={{ background: "none", border: "1px solid #D1D5DB", padding: "8px 16px", color: "#4B5563", cursor: "pointer", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px" }}>
              RETRY
            </button>
          </div>
        )}

        {state === "idle" && (
          <>
            {/* MODE TOGGLE */}
            <div style={{ display: "flex", background: "#F3F4F6", border: "2px solid #E5E7EB", marginBottom: "24px", borderRadius: "8px" }}>
              <button onClick={() => setPasteMode(false)} style={{ flex: 1, padding: "20px", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, letterSpacing: "0.08em", background: !pasteMode ? "#DC2626" : "transparent", color: !pasteMode ? "#FFFFFF" : "#374151", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "12px", transition: "all 0.2s", borderRadius: "6px" }}>
                <Upload size={18} /> UPLOAD FILE
              </button>
              <button onClick={() => setPasteMode(true)} style={{ flex: 1, padding: "20px", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, letterSpacing: "0.08em", background: pasteMode ? "#DC2626" : "transparent", color: pasteMode ? "#FFFFFF" : "#374151", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "12px", transition: "all 0.2s", borderRadius: "6px" }}>
                <Link size={18} /> PASTE URL
              </button>
            </div>

            {!pasteMode ? (
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
                onClick={() => fileRef.current?.click()}
                style={{ border: `2px dashed ${dragOver ? "#DC2626" : file ? "#059669" : "#E5E7EB"}`, background: dragOver ? "rgba(220,38,38,0.05)" : "#F9FAFB", padding: "100px 48px", textAlign: "center", cursor: "pointer", transition: "all 0.2s", marginBottom: "24px", borderRadius: "12px" }}
              >
                <input ref={fileRef} type="file" accept="video/*,image/*,audio/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }} />
                {file ? (
                  <>
                    <CheckCircle size={64} color="#059669" style={{ margin: "0 auto 24px" } as React.CSSProperties} />
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: "#059669", marginBottom: "12px" }}>{file.name}</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#6B7280" }}>{(file.size / 1024 / 1024).toFixed(2)} MB · Click to change</div>
                  </>
                ) : (
                  <>
                    <Upload size={64} color="#6B7280" style={{ margin: "0 auto 24px" } as React.CSSProperties} />
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: "#374151", marginBottom: "12px" }}>DRAG &amp; DROP OR CLICK TO UPLOAD</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#6B7280" }}>MP4 · MOV · AVI · JPG · PNG · MP3 · WAV · Max 200MB</div>
                  </>
                )}
              </div>
            ) : (
              <div style={{ marginBottom: "24px" }}>
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://instagram.com/p/..." style={{ width: "100%", background: "#FFFFFF", border: "1px solid #D1D5DB", color: "#1F2937", padding: "24px 28px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "17px", outline: "none", boxSizing: "border-box", transition: "border 0.2s" }} onFocus={(e) => { e.currentTarget.style.borderColor = "#DC2626"; }} onBlur={(e) => { e.currentTarget.style.borderColor = "#D1D5DB"; }} />
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280", marginTop: "12px" }}>YouTube · Instagram · WhatsApp · Pornhub · Telegram · Other</div>
              </div>
            )}

            {/* LAYER PREVIEW */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "2px", background: "#E5E7EB", marginBottom: "32px" }}>
              {LAYERS.map((l) => (
                <div key={l.n} style={{ background: "#FFFFFF", padding: "24px 28px", display: "flex", gap: "16px", alignItems: "flex-start" }}>
                  <div style={{ color: "#6B7280", flexShrink: 0, marginTop: "2px" }}>{l.icon}</div>
                  <div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: "#374151", marginBottom: "6px", letterSpacing: "0.08em" }}>LAYER {l.n}: {l.label.toUpperCase()}</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280" }}>{l.desc}</div>
                  </div>
                </div>
              ))}
            </div>

            <button onClick={startAnalysis} disabled={!file && !url} style={{ width: "100%", background: file || url ? "#DC2626" : "#F3F4F6", border: "none", padding: "28px", fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: file || url ? "#FFFFFF" : "#9CA3AF", cursor: file || url ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: "16px", transition: "all 0.25s", letterSpacing: "0.06em" }}
              onMouseEnter={(e) => { if (file || url) { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 40px rgba(220,38,38,0.3)"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; } }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}>
              <Zap size={22} strokeWidth={3} /> RUN AI ANALYSIS (15–45s)
            </button>

            {/* WhatsApp alternate */}
            <div style={{ marginTop: "40px", background: "rgba(37,211,102,0.06)", border: "1px solid rgba(37,211,102,0.15)", padding: "28px 36px", display: "flex", alignItems: "center", gap: "24px", flexWrap: "wrap" }}>
              <MessageCircle size={32} color="#25D366" />
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#059669", marginBottom: "8px" }}>WHATSAPP BOT — ALTERNATE PATH</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563", lineHeight: "1.6" }}>Forward the video to our WhatsApp number. Bot replies with score + heatmap in under 60 seconds. No app download needed. Available 24/7.</div>
              </div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280", border: "1px solid #D1D5DB", padding: "8px 16px" }}>Coming soon</div>
            </div>
          </>
        )}

        {(state === "uploading" || state === "analyzing") && (
          <div>
            <div style={{ textAlign: "center", marginBottom: "60px", padding: "60px 0" }}>
              {state === "uploading" && uploadPercent < 100 && (
                <div style={{ marginBottom: "24px" }}>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563", marginBottom: "12px" }}>UPLOADING... {uploadPercent}%</div>
                  <div style={{ height: "4px", background: "#E5E7EB", maxWidth: "400px", margin: "0 auto", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: uploadPercent + "%", background: "#DC2626", transition: "width 0.1s linear" }} />
                  </div>
                </div>
              )}
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563", letterSpacing: "0.1em", marginBottom: "16px" }}>
                {state === "uploading" ? "ENCRYPTING & UPLOADING..." : "AI ANALYSIS RUNNING..."}
              </div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(26px, 4.2vw, 38px)", fontWeight: 700, color: "#DC2626" }}>
                {state === "uploading" ? "SECURING YOUR FILE" : "4-LAYER ANALYSIS IN PROGRESS"}
              </div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#6B7280", marginTop: "12px" }}>Please wait. Do not close this page.</div>
            </div>

            <div style={{ display: "grid", gap: "2px", background: "#E5E7EB" }}>
              {LAYERS.map((layer, i) => (
                <div key={i} style={{ background: "#FFFFFF", padding: "36px 48px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                      <div style={{ color: progress[i] >= 100 ? "#059669" : "#6B7280" }}>{layer.icon}</div>
                      <div>
                        <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#1F2937" }}>LAYER {layer.n}: {layer.label.toUpperCase()}</div>
                        <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280", marginTop: "4px" }}>{layer.desc}</div>
                      </div>
                    </div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: progress[i] >= 100 ? "#059669" : "#DC2626" }}>
                      {progress[i] >= 100 ? "✓ DONE" : progress[i] + "%"}
                    </div>
                  </div>
                  <div style={{ height: "4px", background: "#E5E7EB", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: progress[i] + "%", background: (progress[i] >= 100 ? "#059669" : "#DC2626"), transition: "width 0.07s linear" }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {state === "done" && result && (
          <div>
            {result.verdict === "deepfake" && (
              <div style={{ background: "rgba(255,59,0,0.08)", border: "2px solid #FF3B00", padding: "32px 40px", marginBottom: "32px", display: "flex", alignItems: "center", gap: "20px" }}>
                <AlertTriangle size={32} color="#FF3B00" strokeWidth={3} />
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: "#FF3B00" }}>HIGH CONFIDENCE DEEPFAKE — PROCEED TO EVIDENCE COLLECTION IMMEDIATELY</div>
              </div>
            )}

            <div style={{ background: "#FFFFFF", border: `2px solid ${verdictColor}`, padding: "80px 60px", marginBottom: "32px", textAlign: "center" }}>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#6B7280", letterSpacing: "0.1em", marginBottom: "20px" }}>ANALYSIS COMPLETE · {new Date(result.scannedAt).toLocaleString("en-IN")}</div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(80px, 12vw, 140px)", fontWeight: 700, color: verdictColor, lineHeight: "1" }}>{result.confidence}%</div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: verdictColor, marginTop: "16px", letterSpacing: "0.1em" }}>{verdictIcon} {verdictLabel}</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "17px", color: "#4B5563", marginTop: "24px", maxWidth: "600px", margin: "24px auto 0", lineHeight: "1.7" }}>
                {result.verdict === "deepfake" ? "High confidence of AI manipulation detected. Evidence collection recommended immediately." :
                  result.verdict === "uncertain" ? "Inconclusive. Manipulation possible. Proceed with evidence collection as a precaution." :
                    "Low probability of manipulation. Content appears authentic. Re-analyse if concerns remain."}
              </div>
            </div>

            {/* Heatmap */}
            {result.heatmapUrl && (
              <div style={{ marginBottom: "32px" }}>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#6B7280", marginBottom: "12px" }}>MANIPULATION HEATMAP</div>
                <img src={result.heatmapUrl} alt="Deepfake heatmap" style={{ width: "100%", border: "1px solid #D1D5DB" }} />
              </div>
            )}

            {/* Layer breakdown */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "2px", background: "#E5E7EB", marginBottom: "32px" }}>
              {[result.layer1, result.layer2, result.layer3, result.layer4].map((score, i) => (
                <div key={i} style={{ background: "#FFFFFF", padding: "36px 40px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
                    <div style={{ color: score > 70 ? "#DC2626" : score > 40 ? "#F59E0B" : "#059669" }}>{LAYERS[i].icon}</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280" }}>{LAYERS[i].label}</div>
                  </div>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "40px", fontWeight: 700, color: score > 70 ? "#DC2626" : score > 40 ? "#F59E0B" : "#059669" }}>{score}%</div>
                  <div style={{ marginTop: "16px", height: "4px", background: "#E5E7EB" }}>
                    <div style={{ height: "100%", width: score + "%", background: score > 70 ? "#DC2626" : score > 40 ? "#F59E0B" : "#059669" }} />
                  </div>
                </div>
              ))}
            </div>

            {/* SHA hash */}
            {result.hash && (
              <div style={{ background: "#F3F4F6", border: "1px solid #E5E7EB", padding: "24px 32px", marginBottom: "40px", display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563", flexShrink: 0 }}>SHA-256:</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#6B7280", flex: 1, wordBreak: "break-all" }}>{result.hash}</div>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
              <button onClick={() => navigate("/evidence")} style={{ background: "#DC2626", border: "none", padding: "24px 40px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", flex: 1, justifyContent: "center", transition: "all 0.2s" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(220,38,38,0.3)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
                COLLECT EVIDENCE <ArrowRight size={18} strokeWidth={3} />
              </button>
              <button onClick={() => { setState("idle"); setFile(null); setResult(null); setUrl(""); setScanId(null); }} style={{ background: "transparent", border: "1px solid #D1D5DB", padding: "24px 40px", fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#4B5563", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#6B7280"; (e.currentTarget as HTMLButtonElement).style.color = "#1F2937"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#D1D5DB"; (e.currentTarget as HTMLButtonElement).style.color = "#4B5563"; }}>
                <X size={16} /> RESCAN
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
