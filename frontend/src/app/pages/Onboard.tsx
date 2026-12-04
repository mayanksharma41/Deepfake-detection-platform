import { useState } from "react";
import { useNavigate } from "react-router";
import { ChevronRight, Video, Image, Mic, ArrowLeft, ArrowRight, Heart, Volume2, Map, CheckCircle } from "lucide-react";
import { useCase } from "../context/CaseContext";

const CONTENT_TYPES = [
  { id: "video", label: "VIDEO", icon: <Video size={36} />, desc: "MP4, MOV, AVI" },
  { id: "image", label: "IMAGE", icon: <Image size={36} />, desc: "JPG, PNG, GIF" },
  { id: "audio", label: "AUDIO", icon: <Mic size={36} />, desc: "MP3, WAV" },
];

const PLATFORMS = [
  { id: "whatsapp", label: "WhatsApp", color: "#25D366" },
  { id: "instagram", label: "Instagram", color: "#E1306C" },
  { id: "youtube", label: "YouTube", color: "#FF0000" },
  { id: "pornhub", label: "Pornhub", color: "#FF9900" },
  { id: "twitter", label: "Twitter/X", color: "#1DA1F2" },
  { id: "telegram", label: "Telegram", color: "#0088cc" },
  { id: "facebook", label: "Facebook", color: "#1877F2" },
  { id: "other", label: "Other", color: "#555" },
];

const TOUR_STEPS = [
  { n: "01", title: "UPLOAD", desc: "Drop your file or paste a URL. It's encrypted instantly." },
  { n: "02", title: "DETECT", desc: "4-layer AI: face, GAN, temporal, metadata. Results in 15–45s." },
  { n: "03", title: "EVIDENCE", desc: "SHA-256 seal, Wayback archive, evidence PDF auto-generated." },
  { n: "04", title: "TAKEDOWN", desc: "Platform reports filed. Track removal status in real time." },
];

export function Onboard() {
  const [step, setStep] = useState<"triage" | "checkin" | "tour">("triage");
  const [q, setQ] = useState(0); // 0, 1, 2
  const [contentType, setContentType] = useState<string>("");
  const [platform, setPlatform] = useState<string>("");
  const [isIntimate, setIsIntimate] = useState<boolean | null>(null);
  const [audioMode, setAudioMode] = useState(false);
  const navigate = useNavigate();
  const { setTriageAnswers, createCase } = useCase();

  const handleContentType = (id: string) => {
    setContentType(id);
    setTimeout(() => setQ(1), 300);
  };

  const handlePlatform = (id: string) => {
    setPlatform(id);
    setTimeout(() => setQ(2), 300);
  };

  const handleIntimate = (val: boolean) => {
    setIsIntimate(val);
    setTimeout(() => setStep("checkin"), 400);
  };

  const handleContinue = () => {
    setTriageAnswers({ contentType: contentType as "video" | "image" | "audio", platformFound: platform, isIntimate: isIntimate ?? false });
    createCase({ contentType: contentType as "video" | "image" | "audio", platformFound: platform, isIntimate: isIntimate ?? false });
    navigate("/detect");
  };

  const qProgress = ((q + 1) / 3) * 100;

  return (
    <div style={{ background: "#E5E7EB", minHeight: "100vh", padding: "80px clamp(24px, 4vw, 80px) 160px" }}>
      <div style={{ maxWidth: "1000px", margin: "0 auto" }}>

        {step === "triage" && (
          <>
            {/* HEADER */}
            <div style={{ marginBottom: "60px" }}>
              <div className="dg-badge dg-badge-red" style={{ marginBottom: "24px" }}>
                STEP 2 OF 6 · SITUATION TRIAGE
              </div>
              <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: "20px" }}>
                TELL US WHAT<br />HAPPENED
              </h1>
              <p style={{ color: "#888", fontSize: "20px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", maxWidth: "800px" }}>
                3 quick questions. Your answers shape the entire workflow. No data stored without your permission.
              </p>

              {/* PROGRESS */}
              <div style={{ marginTop: "32px", height: "4px", background: "#E5E7EB", position: "relative" }}>
                <div style={{ height: "100%", width: `${qProgress}%`, background: "#FF3B00", transition: "width 0.4s ease" }} />
              </div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#555", marginTop: "12px" }}>QUESTION {q + 1} OF 3</div>
            </div>

            {/* Q1 */}
            {q === 0 && (
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "24px", fontWeight: 700, color: "#1F2937", marginBottom: "32px" }}>
                  What type of content is it?
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "2px", background: "#E5E7EB" }}>
                  {CONTENT_TYPES.map((ct) => (
                    <button
                      key={ct.id}
                      onClick={() => handleContentType(ct.id)}
                      style={{ background: contentType === ct.id ? "#FFE600" : "#fff", border: "none", padding: "48px 32px", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: "20px", transition: "all 0.25s" }}
                      onMouseEnter={(e) => { if (contentType !== ct.id) (e.currentTarget as HTMLButtonElement).style.background = "#f7f7f7"; }}
                      onMouseLeave={(e) => { if (contentType !== ct.id) (e.currentTarget as HTMLButtonElement).style.background = "#fff"; }}
                    >
                      <span style={{ color: contentType === ct.id ? "#000" : "#666" }}>{ct.icon}</span>
                      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, letterSpacing: "0.1em", color: contentType === ct.id ? "#000" : "#888" }}>{ct.label}</div>
                      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: contentType === ct.id ? "#333" : "#555" }}>{ct.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Q2 */}
            {q === 1 && (
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "24px", fontWeight: 700, color: "#1F2937", marginBottom: "32px" }}>
                  Where did you find it?
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "2px", background: "#E5E7EB", marginBottom: "32px" }}>
                  {PLATFORMS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => handlePlatform(p.id)}
                      style={{ background: platform === p.id ? p.color : "#fff", border: "none", padding: "32px 20px", cursor: "pointer", textAlign: "center", transition: "all 0.25s" }}
                      onMouseEnter={(e) => { if (platform !== p.id) (e.currentTarget as HTMLButtonElement).style.background = "#f7f7f7"; }}
                      onMouseLeave={(e) => { if (platform !== p.id) (e.currentTarget as HTMLButtonElement).style.background = "#fff"; }}
                    >
                      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, letterSpacing: "0.08em", color: platform === p.id ? "#fff" : "#666" }}>{p.label}</div>
                    </button>
                  ))}
                </div>
                <button onClick={() => setQ(0)} style={{ background: "transparent", border: "none", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", transition: "color 0.2s" }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = "#ccc"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = "#666"; }}>
                  <ArrowLeft size={16} /> Back
                </button>
              </div>
            )}

            {/* Q3 */}
            {q === 2 && (
              <div>
                <div style={{ background: "rgba(255,59,0,0.08)", border: "1px solid rgba(255,59,0,0.2)", padding: "24px 32px", marginBottom: "32px" }}>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", fontWeight: 700, color: "#FF3B00", marginBottom: "12px" }}>⚠ SENSITIVE QUESTION</div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#888", lineHeight: "1.7" }}>This helps us route you to specialized NGO support and specific legal provisions (IT Act 67A). Your answer is private.</div>
                </div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "24px", fontWeight: 700, color: "#1F2937", marginBottom: "32px" }}>
                  Is the content intimate or sexual in nature?
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px", background: "#E5E7EB", marginBottom: "32px" }}>
                  <button onClick={() => handleIntimate(true)} style={{ background: isIntimate === true ? "#FF3B00" : "#fff", border: "none", padding: "40px", cursor: "pointer", fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: isIntimate === true ? "#fff" : "#666", transition: "all 0.2s" }}
                    onMouseEnter={(e) => { if (isIntimate !== true) (e.currentTarget as HTMLButtonElement).style.background = "#f7f7f7"; }}
                    onMouseLeave={(e) => { if (isIntimate !== true) (e.currentTarget as HTMLButtonElement).style.background = "#fff"; }}>YES</button>
                  <button onClick={() => handleIntimate(false)} style={{ background: isIntimate === false ? "#F3F4F6" : "#fff", border: "none", padding: "40px", cursor: "pointer", fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: isIntimate === false ? "#1F2937" : "#666", transition: "all 0.2s" }}
                    onMouseEnter={(e) => { if (isIntimate !== false) (e.currentTarget as HTMLButtonElement).style.background = "#f7f7f7"; }}
                    onMouseLeave={(e) => { if (isIntimate !== false) (e.currentTarget as HTMLButtonElement).style.background = "#fff"; }}>NO</button>
                </div>
                <button onClick={() => setQ(1)} style={{ background: "transparent", border: "none", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", transition: "color 0.2s" }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = "#ccc"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = "#666"; }}>
                  <ArrowLeft size={16} /> Back
                </button>
              </div>
            )}
          </>
        )}

        {step === "checkin" && (
          <div>
            <div style={{ textAlign: "center", padding: "80px 0" }}>
              <div style={{ fontSize: "64px", marginBottom: "32px", animation: "pulse 2s infinite" }}>💙</div>
              <h2 style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(32px, 5vw, 48px)", fontWeight: 700, color: "#1F2937", lineHeight: "1.3", marginBottom: "24px" }}>
                THIS IS STRESSFUL.<br />TAKE A BREATH.
              </h2>
              <p style={{ color: "#888", fontSize: "20px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.8", maxWidth: "700px", margin: "0 auto 48px" }}>
                We'll guide you step by step. You are not alone. DeepGuard will help you detect, document, and destroy this content — and connect you with legal and emotional support.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "16px", alignItems: "center", marginBottom: "60px" }}>
                <button onClick={() => setAudioMode(!audioMode)} style={{ background: audioMode ? "#F3F4F6" : "transparent", border: "1px solid #E5E7EB", padding: "16px 32px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: audioMode ? "#FFE600" : "#666", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s", borderRadius: "8px" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#555"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#E5E7EB"; }}>
                  <Volume2 size={18} /> {audioMode ? "✓ AUDIO WALKTHROUGH ENABLED" : "ENABLE AUDIO WALKTHROUGH (Hindi/English)"}
                </button>
              </div>

              <div style={{ display: "flex", gap: "16px", justifyContent: "center", flexWrap: "wrap" }}>
                <button onClick={() => setStep("tour")} style={{ background: "#FF3B00", border: "none", padding: "20px 48px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(255,59,0,0.3)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
                  I'M READY <ArrowRight size={18} strokeWidth={3} />
                </button>
                <button onClick={() => navigate("/")} style={{ background: "transparent", border: "1px solid #333", padding: "20px 48px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#888", cursor: "pointer", transition: "all 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#666"; (e.currentTarget as HTMLButtonElement).style.color = "#ccc"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#333"; (e.currentTarget as HTMLButtonElement).style.color = "#888"; }}>
                  NEED HELP FIRST
                </button>
              </div>
            </div>
          </div>
        )}

        {step === "tour" && (
          <div>
            <div style={{ marginBottom: "60px" }}>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#FF3B00", letterSpacing: "0.1em", marginBottom: "20px" }}>DASHBOARD INTRO TOUR · 30 SECONDS</div>
              <h2 className="dg-heading dg-heading-xl">
                HERE'S EXACTLY<br />WHAT HAPPENS NEXT
              </h2>
            </div>

            <div style={{ display: "grid", gap: "2px", background: "#E5E7EB", marginBottom: "48px" }}>
              {TOUR_STEPS.map((ts, i) => (
                <div key={i} style={{ background: "#F9FAFB", padding: "40px 48px", display: "flex", alignItems: "flex-start", gap: "32px" }}>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#FF3B00", letterSpacing: "0.1em", flexShrink: 0, paddingTop: "4px" }}>{ts.n}</div>
                  <div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: "#1F2937", marginBottom: "12px" }}>{ts.title}</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#666", lineHeight: "1.6" }}>{ts.desc}</div>
                  </div>
                  <CheckCircle size={24} color="#00C896" style={{ marginLeft: "auto", flexShrink: 0, marginTop: "4px" } as React.CSSProperties} />
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
              <button onClick={handleContinue} style={{ background: "#FFE600", border: "none", padding: "24px 48px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#000", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", flex: 1, transition: "all 0.2s" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(255,230,0,0.2)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
                NEXT: UPLOAD & DETECT <ArrowRight size={18} strokeWidth={3} />
              </button>
              <button onClick={() => setStep("triage")} style={{ background: "transparent", border: "1px solid #E5E7EB", padding: "24px 32px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#666", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#555"; (e.currentTarget as HTMLButtonElement).style.color = "#ccc"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#E5E7EB"; (e.currentTarget as HTMLButtonElement).style.color = "#666"; }}>
                <ArrowLeft size={16} /> BACK
              </button>
            </div>
          </div>
        )}
      </div>
      <style>{`
        @keyframes pulse {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.1); opacity: 0.8; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
