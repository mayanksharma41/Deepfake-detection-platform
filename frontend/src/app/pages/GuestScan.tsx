import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import { Upload, Zap, Lock, Shield, CheckCircle, AlertTriangle, ArrowRight, X, Loader } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { uploadFile, pollScanResult } from "../../api/scans";

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";

type GuestState = "idle" | "uploading" | "analyzing" | "done" | "upsell";

function generateMockResult() {
  const confidence = Math.random() * 65 + 25;
  return {
    confidence: Math.round(confidence * 10) / 10,
    verdict: (confidence > 70 ? "deepfake" : confidence > 40 ? "uncertain" : "authentic") as "deepfake" | "uncertain" | "authentic",
    hash: Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""),
  };
}

export function GuestScan() {
  const [state, setGuestState] = useState<GuestState>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ReturnType<typeof generateMockResult> | null>(null);
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { fetchGuestToken, guestToken } = useAuth();

  // Fetch guest token on mount (non-mock)
  useEffect(() => {
    if (!USE_MOCK) fetchGuestToken().catch(() => {/* silent */});
  }, [fetchGuestToken]);

  const runAnalysis = async () => {
    if (!file) return;
    setErrorMsg(null);
    setGuestState("uploading");
    setProgress(0);

    if (USE_MOCK) {
      setTimeout(() => setGuestState("analyzing"), 1000);
      const tick = setInterval(() => {
        setProgress((p) => {
          if (p >= 100) { clearInterval(tick); return 100; }
          return p + Math.random() * 8;
        });
      }, 120);
      setTimeout(() => {
        clearInterval(tick);
        setProgress(100);
        setGuestState("done");
        setResult(generateMockResult());
      }, 6000);
      return;
    }

    // ── Real API mode ─────────────────────────────────────────────────
    let token = guestToken;
    if (!token) {
      try {
        token = await fetchGuestToken();
      } catch {
        setErrorMsg("Could not authenticate guest scan. Please try again.");
        setGuestState("idle");
        return;
      }
    }

    try {
      // Guest uploads without a case_id — backend creates ephemeral scan
      const fd = new FormData();
      fd.append("file", file);

      const uploadRes = await uploadFile(file, "guest", (pct) => {
        setProgress(pct * 0.6); // 0-60% for upload
        if (pct >= 100) setGuestState("analyzing");
      });

      // Poll for result
      const final = await pollScanResult(uploadRes.scan_id, 3000, (partial) => {
        if (partial.status === "running") setProgress(60 + Math.random() * 30);
      });

      setProgress(100);
      setResult({
        confidence: final.confidence ?? 0,
        verdict: final.verdict ?? "uncertain",
        hash: final.file_hash ?? "",
      });
      setGuestState("done");
    } catch (err: unknown) {
      const msg = (err as { detail?: string })?.detail ?? "Scan failed. Please try again.";
      setErrorMsg(msg);
      setGuestState("idle");
    }
  };

  const verdictColor = result
    ? result.verdict === "deepfake" ? "#FF3B00" : result.verdict === "uncertain" ? "#F59E0B" : "#00C896"
    : "#fff";

  return (
    <div style={{ background: "#0D0D0D", minHeight: "100vh", padding: "80px clamp(24px, 4vw, 80px) 160px" }}>
      <div style={{ maxWidth: "800px", margin: "0 auto" }}>

        <div style={{ marginBottom: "60px", textAlign: "center" }}>
          <div className="dg-badge dg-badge-yellow" style={{ marginBottom: "24px", display: "inline-block" }}>GUEST SCAN — NO ACCOUNT REQUIRED</div>
          <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: "24px" }}>
            SCAN ANY<br /><span style={{ color: "#FFE600" }}>VIDEO OR IMAGE</span>
          </h1>
          <p style={{ color: "#888", fontSize: "19px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7" }}>
            Free single scan. No login required. File deleted after analysis.{" "}
            <strong style={{ color: "#FFE600" }}>1 scan per session.</strong>
          </p>
        </div>

        {/* Encrytion notice */}
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "12px", marginBottom: "40px" }}>
          <Lock size={16} color="#555" />
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#555" }}>Encrypted · No storage · DPDP Act 2023 compliant</span>
        </div>

        {/* Error */}
        {errorMsg && (
          <div style={{ background: "rgba(255,59,0,0.08)", border: "1px solid rgba(255,59,0,0.3)", padding: "16px 20px", marginBottom: "24px", display: "flex", alignItems: "center", gap: "12px" }}>
            <AlertTriangle size={16} color="#FF3B00" />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#FF3B00" }}>{errorMsg}</span>
          </div>
        )}

        {state === "idle" && (
          <>
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
              onClick={() => fileRef.current?.click()}
              style={{ border: `2px dashed ${dragOver ? "#FFE600" : file ? "#00C896" : "#2A2A2A"}`, background: dragOver ? "rgba(255,230,0,0.03)" : "#080808", padding: "120px 48px", textAlign: "center", cursor: "pointer", transition: "all 0.2s", marginBottom: "32px" }}
            >
              <input ref={fileRef} type="file" accept="video/*,image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }} />
              {file ? (
                <>
                  <CheckCircle size={64} color="#00C896" style={{ margin: "0 auto 24px" } as React.CSSProperties} />
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: "#00C896", marginBottom: "8px" }}>{file.name}</div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#666" }}>{(file.size / 1024 / 1024).toFixed(2)} MB · Click to change</div>
                </>
              ) : (
                <>
                  <Upload size={64} color="#333" style={{ margin: "0 auto 24px" } as React.CSSProperties} />
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: "#666", marginBottom: "12px" }}>DROP FILE HERE OR CLICK TO BROWSE</div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#444" }}>MP4 · MOV · JPG · PNG · Max 100MB</div>
                </>
              )}
            </div>

            <button onClick={runAnalysis} disabled={!file} style={{ width: "100%", background: file ? "#FF3B00" : "#F3F4F6", border: "none", padding: "28px", fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: file ? "#FFFFFF" : "#4B5563", cursor: file ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: "16px", transition: "all 0.25s", borderRadius: "8px" }}
              onMouseEnter={(e) => { if (file) { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 40px rgba(255,230,0,0.3)"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; } }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}>
              <Zap size={22} strokeWidth={3} /> SCAN NOW — FREE
            </button>

            <div style={{ textAlign: "center", marginTop: "32px" }}>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#555" }}>Already affected? </span>
              <button onClick={() => navigate("/auth")} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#FFE600", background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}>
                Create free case file for full protection →
              </button>
            </div>
          </>
        )}

        {(state === "uploading" || state === "analyzing") && (
          <div style={{ textAlign: "center", padding: "80px 24px" }}>
            <Loader size={48} color="#FFE600" style={{ margin: "0 auto 32px", animation: "dg-spin 1s linear infinite" } as React.CSSProperties} />
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "22px", fontWeight: 700, color: "#FFE600", marginBottom: "12px" }}>
              {state === "uploading" ? "UPLOADING FILE..." : "AI ANALYSIS RUNNING..."}
            </div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#555", marginBottom: "32px" }}>
              {state === "uploading" ? "Encrypting your file" : "Running 4-layer deepfake analysis"}
            </div>
            <div style={{ height: "6px", background: "#E5E7EB", maxWidth: "400px", margin: "0 auto", overflow: "hidden", borderRadius: "3px" }}>
              <div style={{ height: "100%", width: `${Math.min(progress, 100)}%`, background: "#FFE600", transition: "width 0.1s linear" }} />
            </div>
          </div>
        )}

        {state === "done" && result && (
          <div>
            <div style={{ background: "#F9FAFB", border: `2px solid ${verdictColor}`, padding: "80px 48px", textAlign: "center", marginBottom: "32px", borderRadius: "12px" }}>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", letterSpacing: "0.1em", marginBottom: "20px" }}>GUEST SCAN COMPLETE</div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(80px, 15vw, 140px)", fontWeight: 700, color: verdictColor, lineHeight: 1 }}>{result.confidence}%</div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: verdictColor, marginTop: "16px", letterSpacing: "0.1em" }}>
                {result.verdict === "deepfake" ? "⚠ LIKELY DEEPFAKE" : result.verdict === "uncertain" ? "⚡ UNCERTAIN" : "✓ LIKELY AUTHENTIC"}
              </div>
            </div>

            {/* Upsell CTA */}
            <div style={{ background: "rgba(255,230,0,0.06)", border: "1px solid rgba(255,230,0,0.2)", padding: "40px 48px", textAlign: "center" }}>
              <Shield size={40} color="#FFE600" style={{ margin: "0 auto 24px" } as React.CSSProperties} />
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "23px", fontWeight: 700, color: "#FFE600", marginBottom: "12px" }}>THIS IS A PREVIEW ONLY</div>
              <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#888", lineHeight: "1.7", maxWidth: "500px", margin: "0 auto 32px" }}>
                Guest scans include the confidence score only. Create a free account to get: heatmap, SHA-256 hash, evidence PDF, DMCA notice, FIR filing, and legal support.
              </p>

              <div style={{ display: "flex", gap: "16px", justifyContent: "center", flexWrap: "wrap" }}>
                <button onClick={() => navigate("/auth")} style={{ background: "#FFE600", border: "none", padding: "20px 40px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#000", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(255,230,0,0.3)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
                  CREATE FREE ACCOUNT <ArrowRight size={16} strokeWidth={3} />
                </button>
                <button onClick={() => { setGuestState("idle"); setFile(null); setResult(null); }} style={{ background: "transparent", border: "1px solid #2A2A2A", padding: "20px 32px", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: "#666", cursor: "pointer", display: "flex", alignItems: "center", gap: "10px" }}>
                  <X size={14} /> SCAN ANOTHER
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <style>{`@keyframes dg-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
