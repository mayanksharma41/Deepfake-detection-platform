import { useState, useEffect } from "react";
import {
  ExternalLink,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  Clock,
  AlertTriangle,
  Shield,
  Hash,
  BarChart2,
  Zap,
  MessageCircle,
  Search,
  Radio,
  ArrowRight,
  Copy,
  Send,
  Loader2,
} from "lucide-react";
import { useCase } from "../context/CaseContext";
import { useNavigate } from "react-router";
import { triggerEmail } from "../../api/notify";
import * as TakedownAPI from "../../api/takedown";
import type { PlatformConfig, TrackerReport } from "../../api/takedown";

/* ─────────── HELPER FUNCTIONS ─────────── */

// Convert PlatformConfig from API to display format
function formatPlatformConfig(platform: PlatformConfig) {
  return {
    id: platform.id,
    name: platform.name,
    color: getPlatformColor(platform.id),
    method: platform.removal_method,
    time: formatResponseTime(platform.expected_response_hours),
    urgent: platform.is_urgent,
    steps: platform.navigation_steps || [],
    link: platform.reporting_form_url || '#',
    linkLabel: `Open ${platform.name} Form`,
    expected_response_hours: platform.expected_response_hours,
  };
}

function getPlatformColor(platformId: string): string {
  const colors: Record<string, string> = {
    youtube: "#FF0000",
    instagram: "#E1306C",
    tiktok: "#25F4EE",
    pornhub: "#FF9900",
    twitter: "#1DA1F2",
    telegram: "#0088cc",
    reddit: "#FF4500",
    google: "#4285F4",
  };
  return colors[platformId] || "#666666";
}

function formatResponseTime(hours?: number): string {
  if (!hours) return "TBD";
  if (hours <= 48) return "24–48 hrs";
  if (hours <= 72) return "48–72 hrs";
  if (hours <= 168) return "3–7 days";
  return `${Math.round(hours / 24)} days`;
}

/* ─────────── COMPONENT ─────────── */
export function Takedown() {
  const [activeTab, setActiveTab] = useState<"guide" | "tracker" | "stopncii" | "auto">("auto");
  const [expandedPlatform, setExpandedPlatform] = useState<string | null>(null);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [filedReports, setFiledReports] = useState<string[]>([]);
  const [pastedUrl, setPastedUrl] = useState("");
  const [nciiSubmitted, setNciiSubmitted] = useState(false);
  const [nciiLoading, setNciiLoading] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const navigate = useNavigate();
  const { activeCase } = useCase();

  // API state
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [trackerReports, setTrackerReports] = useState<TrackerReport[]>([]);
  const [detectedPlatformConfig, setDetectedPlatformConfig] = useState<any>(null);
  const [loadingPlatforms, setLoadingPlatforms] = useState(true);
  const [loadingTracker, setLoadingTracker] = useState(true);
  const [detectingPlatform, setDetectingPlatform] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isIntimate = activeCase?.isIntimate ?? false;

  // Fetch platforms on mount
  useEffect(() => {
    async function fetchPlatforms() {
      try {
        setLoadingPlatforms(true);
        const data = await TakedownAPI.listPlatforms();
        const formatted = data.platforms.map(formatPlatformConfig);
        setPlatforms(formatted);
      } catch (err) {
        console.error("Failed to fetch platforms:", err);
        setError("Failed to load platforms. Using fallback data.");
      } finally {
        setLoadingPlatforms(false);
      }
    }
    fetchPlatforms();
  }, []);

  // Fetch tracker reports when tracker tab is active
  useEffect(() => {
    if (activeTab === "tracker" && activeCase?.id) {
      async function fetchTrackerData() {
        try {
          setLoadingTracker(true);
          const data = await TakedownAPI.getCaseTrackerReports(activeCase.id);
          setTrackerReports(data.reports);
        } catch (err) {
          console.error("Failed to fetch tracker data:", err);
        } finally {
          setLoadingTracker(false);
        }
      }
      fetchTrackerData();
    }
  }, [activeTab, activeCase?.id]);

  // Detect platform from URL using API
  useEffect(() => {
    async function detect() {
      if (!pastedUrl) {
        setDetectedPlatformConfig(null);
        return;
      }
      try {
        setDetectingPlatform(true);
        const platform = await TakedownAPI.detectPlatform(pastedUrl);
        setDetectedPlatformConfig(formatPlatformConfig(platform));
      } catch (err) {
        console.error("Platform detection failed:", err);
        setDetectedPlatformConfig(null);
      } finally {
        setDetectingPlatform(false);
      }
    }
    const timer = setTimeout(detect, 500); // Debounce
    return () => clearTimeout(timer);
  }, [pastedUrl]);

  const detectedPlatformData = detectedPlatformConfig;

  const toggleFiled = (id: string) => {
    setFiledReports((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const runNcii = async () => {
    if (!activeCase?.id) return;
    
    // Validate that contentUrl exists before submitting
    if (!activeCase.contentUrl) {
      alert("Content URL is required for StopNCII submission. Please provide the content URL in the case details first.");
      return;
    }
    
    setNciiLoading(true);
    try {
      await TakedownAPI.submitStopNCIIHash({
        case_id: activeCase.id,
        image_url: activeCase.contentUrl,
      });
      setNciiSubmitted(true);
    } catch (err) {
      console.error("StopNCII submission failed:", err);
      alert("Failed to submit hash to StopNCII. Please try again.");
    } finally {
      setNciiLoading(false);
    }
  };

  const handleTestAlert = async () => {
    setEmailing(true);
    try {
      await triggerEmail({
        type: "FOLLOWUP_24H",
        to_email: "user@example.com",
        context: { platform_name: "Instagram", url: "https://instagram.com/..." }
      });
      alert("Follow-up email alert dispatched to your inbox!");
    } catch (err: unknown) {
      alert("Failed to send alert email.");
    } finally {
      setEmailing(false);
    }
  };

  const TABS = [
    { id: "auto" as const, label: "AUTO-DETECT", icon: <Search size={14} /> },
    { id: "guide" as const, label: "ALL PLATFORMS", icon: <Shield size={14} /> },
    { id: "tracker" as const, label: "LIVE TRACKER", icon: <BarChart2 size={14} /> },
    { id: "stopncii" as const, label: "STOPNCII", icon: <Radio size={14} /> },
  ];

  return (
    <div style={{ background: "#FFFFFF", minHeight: "100vh", paddingBottom: "160px" }}>
      {/* ─── PAGE HEADER ─── */}
      <div style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB", padding: "80px clamp(24px,4vw,80px) 60px" }}>
        <div style={{ maxWidth: "1600px", margin: "0 auto" }}>
          <div className="dg-badge dg-badge-orange" style={{ marginBottom: "24px", fontSize: "15px", padding: "10px 20px" }}>
            <Shield size={14} /> STEP 5 OF 6 · PLATFORM TAKEDOWN &amp; TRACKER
          </div>
          <h1 className="dg-heading dg-heading-lg" style={{ marginBottom: "20px" }}>
            PLATFORM <span style={{ color: "#FFE600" }}>TAKEDOWN</span><br />
            <span style={{ color: "#FF3B00" }}>&amp; TRACKER</span>
          </h1>
          <p style={{ color: "#888", fontSize: "21px", lineHeight: "1.7", maxWidth: "800px", fontFamily: "'Space Grotesk', sans-serif", marginBottom: "40px" }}>
            Guided platform reporting with live status tracking. Auto-detects platform from URL.
            Step-by-step instructions available in Hindi &amp; English.
          </p>

          {/* LANGUAGE TOGGLE */}
          <div style={{ display: "flex", gap: "2px", background: "#F3F4F6", border: "2px solid #E5E7EB", width: "fit-content", borderRadius: "8px" }}>
            <button onClick={() => setLang("en")} style={{ padding: "14px 28px", background: lang === "en" ? "#FF3B00" : "transparent", color: lang === "en" ? "#FFFFFF" : "#4B5563", border: "none", cursor: "pointer", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, letterSpacing: "0.1em", transition: "all 0.15s", borderRadius: "6px" }}>
              ENGLISH
            </button>
            <button onClick={() => setLang("hi")} style={{ padding: "14px 28px", background: lang === "hi" ? "#FF3B00" : "transparent", color: lang === "hi" ? "#FFFFFF" : "#4B5563", border: "none", cursor: "pointer", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, letterSpacing: "0.1em", transition: "all 0.15s", borderRadius: "6px" }}>
              हिन्दी
            </button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: "1600px", margin: "0 auto", padding: "60px clamp(24px,4vw,80px) 0" }}>

        {/* ─── TABS ─── */}
        <div style={{ display: "flex", gap: "2px", background: "#F3F4F6", marginBottom: "60px", overflowX: "auto", borderRadius: "8px", border: "2px solid #E5E7EB" }}>
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setActiveTab(t.id)} style={{ flex: "0 0 auto", padding: "20px 32px", background: activeTab === t.id ? "#FF3B00" : "transparent", color: activeTab === t.id ? "#FFFFFF" : "#4B5563", border: "none", cursor: "pointer", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, letterSpacing: "0.1em", display: "flex", alignItems: "center", gap: "10px", transition: "all 0.15s", whiteSpace: "nowrap", borderRadius: "6px" }}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* ═══════ TAB: AUTO-DETECT ═══════ */}
        {activeTab === "auto" && (
          <div className="dg-animate-fade-in">
            {/* SECTION A */}
            <div style={{ display: "flex", gap: "16px", alignItems: "center", background: "#F9FAFB", border: "2px solid #E5E7EB", padding: "28px 32px", marginBottom: "4px", borderRadius: "8px" }}>
              <div style={{ width: "40px", height: "40px", background: "#FFE600", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#000", flexShrink: 0, borderRadius: "8px" }}>A</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>Platform Identified Automatically</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#555" }}>Auto-detected · 8+ platforms supported</div>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <span className="dg-badge dg-badge-yellow">Auto-detected</span>
                <span className="dg-badge dg-badge-orange">8+ platforms</span>
              </div>
            </div>

            <div style={{ background: "#FFFFFF", border: "2px solid #E5E7EB", borderTop: "none", padding: "28px 32px", marginBottom: "24px", borderRadius: "0 0 8px 8px" }}>
              <p style={{ color: "#4B5563", fontSize: "15px", fontFamily: "'IBM Plex Mono', monospace", lineHeight: "1.7", marginBottom: "20px" }}>
                Based on URL pasted earlier, system identifies the platform (YouTube, Instagram, TikTok, Pornhub, Telegram, Google Search etc.) and loads that platform's specific removal process and direct links.
              </p>
              <div style={{ position: "relative", marginBottom: "16px" }}>
                <Search size={16} color="#444" style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" } as React.CSSProperties} />
                <input
                  value={pastedUrl}
                  onChange={(e) => setPastedUrl(e.target.value)}
                  placeholder="Paste the infringing URL here..."
                  className="dg-input"
                  style={{ paddingLeft: "44px" }}
                />
                {detectingPlatform && (
                  <Loader2 size={16} className="animate-spin" style={{ position: "absolute", right: "16px", top: "50%", transform: "translateY(-50%)", color: "#FFE600" }} />
                )}
              </div>

              {detectingPlatform && (
                <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", padding: "16px 20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#4B5563", display: "flex", alignItems: "center", gap: "8px", borderRadius: "8px" }}>
                  <Loader2 size={14} className="animate-spin" /> Detecting platform...
                </div>
              )}

              {detectedPlatformData && !detectingPlatform && (
                <div style={{ background: "#F3F4F6", border: `2px solid ${detectedPlatformData.color}33`, padding: "20px 24px", display: "flex", alignItems: "center", gap: "16px", animation: "dg-slide-up 0.3s ease both", borderRadius: "8px" }}>
                  <div style={{ width: "10px", height: "10px", borderRadius: "50%", background: detectedPlatformData.color, boxShadow: `0 0 12px ${detectedPlatformData.color}88`, flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#1F2937" }}>{detectedPlatformData.name} — Detected</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#6B7280", marginTop: "2px" }}>{detectedPlatformData.method} · Response: {detectedPlatformData.time}</div>
                  </div>
                  <button onClick={() => { setActiveTab("guide"); setExpandedPlatform(detectedPlatformData.id); }} style={{ background: "#FF3B00", border: "none", padding: "12px 20px", fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#FFFFFF", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", borderRadius: "6px" }}>
                    VIEW STEPS <ArrowRight size={12} strokeWidth={3} />
                  </button>
                </div>
              )}

              {pastedUrl && !detectedPlatformData && !detectingPlatform && (
                <div style={{ background: "#F3F4F6", border: "2px solid #E5E7EB", padding: "16px 20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#6B7280", borderRadius: "8px" }}>
                  Platform not auto-detected. Browse all platforms below ↓
                </div>
              )}

              {/* QUICK PLATFORM GRID */}
              <div style={{ marginTop: "20px" }}>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", color: "#444", letterSpacing: "0.1em", marginBottom: "12px" }}>OR SELECT PLATFORM MANUALLY:</div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {loadingPlatforms ? (
                    <Loader2 size={16} className="animate-spin" style={{ color: "#9CA3AF" }} />
                  ) : (
                    platforms.map((p) => (
                      <button key={p.id} onClick={() => { setActiveTab("guide"); setExpandedPlatform(p.id); }} style={{ background: expandedPlatform === p.id ? p.color : "#F3F4F6", border: `2px solid ${expandedPlatform === p.id ? p.color : "#E5E7EB"}`, padding: "8px 16px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", fontWeight: 700, color: expandedPlatform === p.id ? "#000" : "#4B5563", cursor: "pointer", transition: "all 0.15s", borderRadius: "6px" }}>
                        {p.name}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* SECTION B */}
            <div style={{ display: "flex", gap: "16px", alignItems: "center", background: "#F9FAFB", border: "2px solid #E5E7EB", padding: "28px 32px", marginBottom: "4px", borderRadius: "8px" }}>
              <div style={{ width: "40px", height: "40px", background: "#FF3B00", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#fff", flexShrink: 0, borderRadius: "8px" }}>B</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>Platform-Specific Removal Guide</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#555" }}>Screenshots shown · Time estimates · Hindi labels</div>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <span className="dg-badge" style={{ color: "#00C896", borderColor: "rgba(0,200,150,0.25)", background: "rgba(0,200,150,0.07)" }}>Screenshots shown</span>
                <span className="dg-badge dg-badge-orange">Time estimates</span>
                <span className="dg-badge dg-badge-yellow">Hindi labels</span>
              </div>
            </div>
            <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderTop: "none", padding: "24px 32px", marginBottom: "24px" }}>
              <p style={{ color: "#666", fontSize: "15px", fontFamily: "'IBM Plex Mono', monospace", lineHeight: "1.7" }}>
                For each platform: exact navigation path shown (with annotated screenshots), pre-filled report template, estimated response time shown (e.g. "YouTube: 24–72 hours"). One report filed at a time to avoid confusion.
              </p>
              <button onClick={() => setActiveTab("guide")} style={{ marginTop: "16px", background: "#FF3B00", border: "none", padding: "12px 20px", fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
                VIEW ALL PLATFORM GUIDES <ArrowRight size={12} strokeWidth={3} />
              </button>
            </div>

            {/* SECTION C — StopNCII */}
            {isIntimate && (
              <>
                <div style={{ display: "flex", gap: "16px", alignItems: "center", background: "#F3F4F6", border: "1px solid rgba(255,59,0,0.3)", padding: "28px 32px", marginBottom: "4px" }}>
                  <div style={{ width: "40px", height: "40px", background: "#F9FAFB", border: "1px solid #FF3B00", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#FF3B00", flexShrink: 0 }}>C</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>StopNCII Hash Submitted</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#FF3B00" }}>NCII content only · Cross-platform block</div>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <span className="dg-badge dg-badge-orange">NCII content only</span>
                    <span className="dg-badge" style={{ color: "#A855F7", borderColor: "rgba(168,85,247,0.25)", background: "rgba(168,85,247,0.07)" }}>Cross-platform block</span>
                  </div>
                </div>
                <div style={{ background: "#F9FAFB", border: "1px solid rgba(255,59,0,0.15)", borderTop: "none", padding: "24px 32px", marginBottom: "24px" }}>
                  <p style={{ color: "#666", fontSize: "15px", fontFamily: "'IBM Plex Mono', monospace", lineHeight: "1.7", marginBottom: "16px" }}>
                    For intimate/sexual content: image hash automatically submitted to StopNCII.org database. This proactively blocks the same content from being re-uploaded across all member platforms (Facebook, Instagram, TikTok, Pornhub, Reddit).
                  </p>
                  <button onClick={() => setActiveTab("stopncii")} style={{ background: "#FF3B00", border: "none", padding: "12px 20px", fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
                    SUBMIT TO STOPNCII <ArrowRight size={12} strokeWidth={3} />
                  </button>
                </div>
              </>
            )}

            {/* SECTION D — LIVE TRACKER */}
            <div style={{ display: "flex", gap: "16px", alignItems: "center", background: "#F3F4F6", border: "1px solid #E5E7EB", padding: "28px 32px", marginBottom: "4px" }}>
              <div style={{ width: "40px", height: "40px", background: "#F9FAFB", border: "1px solid #D1D5DB", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#00C896", flexShrink: 0 }}>D</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#1F2937", marginBottom: "4px" }}>Progress Tracker Dashboard Live</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#555" }}>Live tracker · WhatsApp alerts · Next action shown</div>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <span className="dg-badge dg-badge-green">Live tracker</span>
                <span className="dg-badge" style={{ color: "#25D366", borderColor: "rgba(37,211,102,0.25)", background: "rgba(37,211,102,0.07)" }}>WhatsApp alerts</span>
              </div>
            </div>
            <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderTop: "none", padding: "24px 32px", marginBottom: "40px" }}>
              <p style={{ color: "#666", fontSize: "14px", fontFamily: "'IBM Plex Mono', monospace", lineHeight: "1.7", marginBottom: "16px" }}>
                Flight-tracker style dashboard shows all active reports: platform name, date filed, current status (Reported / Under Review / Resolved / Rejected), and next action required. Email + WhatsApp status updates sent automatically.
              </p>
              <button onClick={() => setActiveTab("tracker")} style={{ background: "#00C896", border: "none", padding: "12px 20px", fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#000", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
                VIEW LIVE TRACKER <ArrowRight size={12} strokeWidth={3} />
              </button>
            </div>

            {/* DECISION POINT */}
            <div style={{ background: "#F9FAFB", border: "1px dashed #2A2A2A", padding: "24px 28px" }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#444", letterSpacing: "0.1em", marginBottom: "16px" }}>DECISION POINT — PLATFORM RESPONSE</div>
              {[
                { icon: "✓", color: "#00C896", text: "Content removed within deadline → Case marked resolved. Certificate of removal generated." },
                { icon: "→", color: "#F59E0B", text: "Platform hasn't responded within deadline → Automatic escalation reminder sent to user. Escalation options unlocked." },
                { icon: "✕", color: "#FF3B00", text: "Platform rejected the report → Guided appeal process shown. Legal escalation path activated." },
              ].map((item, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "16px", marginBottom: "12px" }}>
                  <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: item.color, flexShrink: 0, marginTop: "1px" }}>{item.icon}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", lineHeight: "1.6" }}>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══════ TAB: ALL PLATFORMS ═══════ */}
        {activeTab === "guide" && (
          <div className="dg-animate-fade-in">
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#444", marginBottom: "24px" }}>
              Click a platform to expand step-by-step removal instructions. Toggle Hindi / English above.
            </div>
            {loadingPlatforms ? (
              <div style={{ display: "flex", justifyContent: "center", padding: "60px" }}>
                <Loader2 size={32} className="animate-spin" style={{ color: "#9CA3AF" }} />
              </div>
            ) : (
              <div style={{ display: "grid", gap: "2px", background: "#E5E7EB" }}>
                {platforms.map((platform) => {
                  const isOpen = expandedPlatform === platform.id;
                  const isFiled = filedReports.includes(platform.id);
                  return (
                    <div key={platform.id}>
                      <button
                        onClick={() => setExpandedPlatform(isOpen ? null : platform.id)}
                        style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "22px 28px", background: isOpen ? "#F9FAFB" : "#FFFFFF", border: "none", cursor: "pointer", gap: "16px", transition: "background 0.15s" }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "16px", flex: 1, minWidth: 0 }}>
                          <div style={{ width: "10px", height: "10px", borderRadius: "50%", background: platform.color, flexShrink: 0, boxShadow: isOpen ? `0 0 12px ${platform.color}` : "none" }} />
                          <div style={{ textAlign: "left", minWidth: 0 }}>
                            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: isOpen ? "#1F2937" : "#4B5563", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                            {platform.name}
                            {platform.urgent && <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "9px", fontWeight: 700, color: "#FF3B00", border: "1px solid rgba(255,59,0,0.4)", padding: "2px 6px", letterSpacing: "0.08em" }}>URGENT</span>}
                            {isFiled && <CheckCircle size={14} color="#00C896" />}
                          </div>
                          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#444", marginTop: "3px" }}>{platform.method}</div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "16px", flexShrink: 0 }}>
                        <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#FF3B00", background: "rgba(255,59,0,0.1)", border: "1px solid rgba(255,59,0,0.2)", padding: "4px 10px", display: "flex", alignItems: "center", gap: "5px" }}>
                          <Clock size={10} /> {platform.time}
                        </div>
                        <div style={{ color: isOpen ? "#B8A800" : "#6B7280" }}>
                          {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </div>
                      </div>
                    </button>

                    {isOpen && (
                      <div style={{ background: "#F9FAFB", borderTop: "1px solid #E5E7EB", padding: "32px 28px", animation: "dg-slide-up 0.2s ease both" }}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "32px", alignItems: "start" }} className="flex flex-col lg:grid">
                          <div>
                            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", color: "#444", letterSpacing: "0.15em", marginBottom: "20px" }}>EXACT STEPS ({lang === "hi" ? "हिन्दी" : "ENGLISH"}):</div>
                            <ol style={{ listStyle: "none", padding: 0 }}>
                              {platform.steps.map((step, j) => (
                                <li key={j} style={{ display: "flex", gap: "16px", marginBottom: "16px", alignItems: "flex-start" }}>
                                  <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: platform.color, flexShrink: 0, marginTop: "2px", minWidth: "24px" }}>{String(j + 1).padStart(2, "0")}</span>
                                  <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "16px", color: "#999", lineHeight: "1.6" }}>
                                    {lang === "hi" ? step.hi : step.en}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: "10px", minWidth: "180px" }}>
                            <a href={platform.link} target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: "8px", background: "#FFE600", padding: "14px 20px", fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#000", textDecoration: "none", letterSpacing: "0.06em", transition: "all 0.2s", whiteSpace: "nowrap" }}
                              onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.transform = "translateY(-2px)"; (e.currentTarget as HTMLAnchorElement).style.boxShadow = "0 8px 24px rgba(255,230,0,0.3)"; }}
                              onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLAnchorElement).style.boxShadow = "none"; }}>
                              <ExternalLink size={12} strokeWidth={3} /> {platform.linkLabel}
                            </a>
                            <button onClick={() => toggleFiled(platform.id)} style={{ display: "flex", alignItems: "center", gap: "8px", background: isFiled ? "rgba(0,200,150,0.1)" : "transparent", border: `1px solid ${isFiled ? "#00C896" : "#E5E7EB"}`, padding: "12px 16px", fontFamily: "'Space Mono', monospace", fontSize: "11px", fontWeight: 700, color: isFiled ? "#00C896" : "#4B5563", cursor: "pointer", transition: "all 0.15s" }}>
                              <CheckCircle size={12} /> {isFiled ? "FILED ✓" : "MARK AS FILED"}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              </div>
            )}
          </div>
        )}

        {/* ═══════ TAB: LIVE TRACKER ═══════ */}
        {activeTab === "tracker" && (
          <div className="dg-animate-fade-in">
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "32px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className="dg-dot dg-dot-green" style={{ animation: "dg-pulse 2s infinite" }} />
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#00C896", letterSpacing: "0.08em" }}>LIVE TRACKER</span>
              </div>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#444" }}>Updates every 6 hours · Email + WhatsApp alerts enabled</span>
            </div>

            {/* FLIGHT TRACKER STYLE */}
            <div style={{ display: "grid", gap: "2px", background: "#E5E7EB", marginBottom: "32px" }}>
              {/* HEADER */}
              <div style={{ background: "#F3F4F6", padding: "14px 24px", display: "grid", gridTemplateColumns: "1fr 120px 160px 1fr", gap: "16px" }}>
                {["PLATFORM", "DATE FILED", "STATUS", "NEXT ACTION"].map((h) => (
                  <div key={h} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", fontWeight: 700, color: "#333", letterSpacing: "0.15em" }}>{h}</div>
                ))}
              </div>
              {loadingTracker ? (
                <div style={{ background: "#F9FAFB", padding: "40px", display: "flex", justifyContent: "center" }}>
                  <Loader2 size={32} className="animate-spin" style={{ color: "#9CA3AF" }} />
                </div>
              ) : trackerReports.length === 0 ? (
                <div style={{ background: "#F9FAFB", padding: "40px", textAlign: "center" }}>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#6B7280" }}>No takedown reports yet</div>
                </div>
              ) : (
                trackerReports.map((row) => (
                  <div key={row.id} style={{ background: "#F9FAFB", padding: "20px 24px", display: "grid", gridTemplateColumns: "1fr 120px 160px 1fr", gap: "16px", alignItems: "center", transition: "background 0.15s" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#F3F4F6"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#F9FAFB"; }}>
                    <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "16px", fontWeight: 700, color: "#1F2937" }}>{row.platform_name}</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#555" }}>{row.filed_date}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span className="dg-dot" style={{ background: row.platform_color }} />
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: row.platform_color, fontWeight: 700 }}>{row.status_display}</span>
                    </div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#555", lineHeight: "1.4" }}>{row.next_action}</div>
                  </div>
                ))
              )}

              {/* ADD PLATFORM ROW */}
              <div style={{ background: "#F3F4F6", padding: "16px 24px" }}>
                <button onClick={() => setActiveTab("auto")} style={{ background: "transparent", border: "1px dashed #D1D5DB", padding: "10px 20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#4B5563", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", transition: "all 0.15s" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#B8A800"; (e.currentTarget as HTMLButtonElement).style.color = "#B8A800"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#D1D5DB"; (e.currentTarget as HTMLButtonElement).style.color = "#4B5563"; }}>
                  + TRACK ANOTHER PLATFORM
                </button>
              </div>
            </div>

            {/* ALERT SETTINGS */}
            <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", padding: "24px 28px", marginBottom: "24px" }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: "#1F2937", marginBottom: "16px" }}>NOTIFICATION SETTINGS</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                {[
                  { icon: <MessageCircle size={14} color="#25D366" />, label: "WhatsApp Status Updates", active: true },
                  { icon: <Send size={14} color="#3B82F6" />, label: "Email Alerts", active: true },
                  { icon: <Zap size={14} color="#FFE600" />, label: "Escalation Reminders", active: false },
                ].map((n, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: "12px", background: "#F3F4F6", border: "1px solid #E5E7EB", padding: "14px 16px" }}>
                    {n.icon}
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: n.active ? "#888" : "#333", flex: 1 }}>{n.label}</span>
                    <div style={{ width: "28px", height: "16px", borderRadius: "8px", background: n.active ? "#B8A800" : "#E5E7EB", position: "relative", cursor: "pointer", flexShrink: 0 }}>
                      <div style={{ width: "12px", height: "12px", borderRadius: "50%", background: n.active ? "#000" : "#9CA3AF", position: "absolute", top: "2px", left: n.active ? "14px" : "2px", transition: "left 0.2s" }} />
                    </div>
                  </div>
                ))}
              </div>
              <button 
                onClick={handleTestAlert}
                disabled={emailing}
                style={{ marginTop: "16px", background: "transparent", border: "1px solid #E5E7EB", padding: "10px 16px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: emailing ? "#9CA3AF" : "#B8A800", cursor: emailing ? "wait" : "pointer", transition: "all 0.2s" }}
              >
                {emailing ? "DISPATCHING..." : "TEST EMAIL ALERT NATIVE (SMTP)"}
              </button>
            </div>

            {/* DECISION SUMMARY */}
            <div style={{ background: "#F9FAFB", border: "1px dashed #2A2A2A", padding: "24px 28px" }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#444", letterSpacing: "0.1em", marginBottom: "16px" }}>DECISION POINT — PLATFORM RESPONSE</div>
              {[
                { icon: "✓", color: "#00C896", text: "Content removed within deadline → Case marked resolved. Certificate of removal generated." },
                { icon: "→", color: "#F59E0B", text: "Platform hasn't responded within deadline → Automatic escalation reminder sent. Escalation options unlocked." },
                { icon: "✕", color: "#FF3B00", text: "Platform rejected the report → Guided appeal process shown. Legal escalation path activated." },
              ].map((item, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "16px", marginBottom: "12px" }}>
                  <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: item.color, flexShrink: 0 }}>{item.icon}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", lineHeight: "1.6" }}>{item.text}</span>
                </div>
              ))}
              <div style={{ marginTop: "20px", display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <button onClick={() => navigate("/legal")} style={{ background: "#FF3B00", border: "none", padding: "14px 24px", fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
                  LEGAL ESCALATION <ArrowRight size={13} strokeWidth={3} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ═══════ TAB: STOPNCII ═══════ */}
        {activeTab === "stopncii" && (
          <div className="dg-animate-fade-in">
            <div style={{ background: "rgba(255,59,0,0.06)", border: "1px solid rgba(255,59,0,0.2)", padding: "24px 28px", marginBottom: "32px" }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#FF3B00", marginBottom: "8px" }}>⚠ SENSITIVE CONTENT — STOPNCII HASH SUBMISSION</div>
              <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", lineHeight: "1.7" }}>
                StopNCII.org is a global tool backed by Facebook, Instagram, Reddit, TikTok, and Pornhub. Submitting a hash of the intimate image/video prevents it from being uploaded to all member platforms simultaneously. Your image is never shared — only a mathematical fingerprint (hash) is submitted.
              </p>
            </div>

            <div style={{ display: "grid", gap: "2px", background: "#E5E7EB", marginBottom: "32px" }}>
              {[
                { step: "01", title: "Hash Generated", desc: "SHA-256 hash of your media file generated by DeepGuard. No actual image transmitted.", done: true },
                { step: "02", title: "Hash Submitted to StopNCII.org", desc: "Fingerprint sent to global NCII database. Backed by Meta, Twitter, TikTok, Pornhub.", done: nciiSubmitted, loading: nciiLoading },
                { step: "03", title: "Cross-Platform Block Active", desc: "All member platforms will now reject uploads matching this hash. Permanent protection.", done: nciiSubmitted },
              ].map((s, i) => (
                <div key={i} style={{ background: "#F9FAFB", padding: "24px 28px", display: "flex", gap: "20px", alignItems: "flex-start" }}>
                  <div style={{ width: "36px", height: "36px", background: s.done ? "#00C896" : "#111", border: `1px solid ${s.done ? "#00C896" : "#2A2A2A"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, borderRadius: "50%" }}>
                    {s.done ? <CheckCircle size={16} color="#000" /> : <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "11px", fontWeight: 700, color: "#444" }}>{s.step}</span>}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: s.done ? "#00C896" : "#888", marginBottom: "6px" }}>{s.title}</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#555", lineHeight: "1.5" }}>{s.desc}</div>
                    {i === 1 && !nciiSubmitted && (
                      <button onClick={runNcii} disabled={nciiLoading} style={{ marginTop: "16px", background: nciiLoading ? "#111" : "#FF3B00", border: "none", padding: "12px 20px", fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: nciiLoading ? "#555" : "#fff", cursor: nciiLoading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
                        {nciiLoading ? (
                          <><div style={{ width: "12px", height: "12px", border: "2px solid #555", borderTopColor: "#FF3B00", borderRadius: "50%", animation: "dg-spin 0.8s linear infinite" }} /> SUBMITTING HASH...</>
                        ) : (
                          <><Hash size={12} /> SUBMIT HASH TO STOPNCII</>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {nciiSubmitted && (
              <div style={{ background: "rgba(0,200,150,0.06)", border: "1px solid rgba(0,200,150,0.25)", padding: "24px 28px", animation: "dg-slide-up 0.4s ease both" }}>
                <CheckCircle size={24} color="#00C896" style={{ marginBottom: "12px" } as React.CSSProperties} />
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#00C896", marginBottom: "8px" }}>HASH SUBMITTED SUCCESSFULLY</div>
                <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#555", lineHeight: "1.6" }}>Your media is now protected across all StopNCII member platforms. Any attempt to re-upload will be automatically blocked.</p>
                <div style={{ marginTop: "16px" }}>
                  <a href="https://stopncii.org" target="_blank" rel="noreferrer" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#00C896", textDecoration: "none", display: "flex", alignItems: "center", gap: "6px" }}>
                    <ExternalLink size={12} /> View status on StopNCII.org
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
