import { useNavigate } from "react-router";
import {
  Shield, Search, FileText, AlertTriangle, Zap, Eye, Cpu,
  ArrowRight, CheckCircle, Globe, TrendingUp, Clock,
  Activity, FileCheck, Lock, MessageCircle, Award, Users, Layers
} from "lucide-react";

const STATS = [
  { value: "96.4%", label: "DETECTION ACCURACY", icon: <Activity size={24} />, color: "#B8A800" },
  { value: "2.3s",  label: "AVG SCAN TIME",       icon: <Clock size={24} />,    color: "#FF3B00" },
  { value: "12K+",  label: "DEEPFAKES DETECTED",  icon: <TrendingUp size={24} />,color: "#B8A800" },
  { value: "4,800+",label: "TAKEDOWNS FILED",     icon: <FileCheck size={24} />, color: "#FF3B00" },
  { value: "100%",  label: "ENCRYPTED STORAGE",   icon: <Lock size={24} />,     color: "#00C896" },
  { value: "24/7",  label: "WHATSAPP BOT",         icon: <MessageCircle size={24}/>,color: "#00C896"},
];

const STEPS = [
  { n:"01", title:"SIGN UP",   sub:"OR GO ANONYMOUS",  desc:"Start immediately without an account. One free scan for guests. Create an account to unlock case tracking, legal support, and enforcement.", icon:<Users size={28}/>,    color:"#B8A800" },
  { n:"02", title:"TRIAGE",    sub:"3 QUESTIONS",       desc:"Content type, where you found it, nature of content. 3 questions only. Your answers shape the entire personalised workflow.",               icon:<Search size={28}/>,    color:"#FF3B00" },
  { n:"03", title:"DETECT",    sub:"AI ANALYSIS",       desc:"Upload the file. 4-layer AI runs face inconsistency, GAN fingerprint, temporal flickering, and metadata analysis simultaneously.",           icon:<Eye size={28}/>,       color:"#B8A800" },
  { n:"04", title:"EVIDENCE",  sub:"LEGAL PACKAGE",     desc:"SHA-256 cryptographic seal, Wayback Machine archive, auto-generated PDF, and pre-filled DMCA notice — all in one click.",                  icon:<FileText size={28}/>,  color:"#FF3B00" },
  { n:"05", title:"TAKEDOWN",  sub:"PLATFORM REPORTS",  desc:"Guided removal flows for YouTube, Instagram, Pornhub, Google, and Telegram. Hindi & English steps. Track every platform's response.",      icon:<Globe size={28}/>,     color:"#B8A800" },
  { n:"06", title:"RESOLVE",   sub:"CERTIFICATE ISSUED",desc:"Once all platforms remove the content, receive a Resolution Certificate. Case archived. Trusted contact notified. StopNCII hash active.",  icon:<Award size={28}/>,    color:"#00C896" },
];

const FEATURES = [
  { tag:"AI DETECTION", title:"4-Layer Analysis",          desc:"Face artifacts, GAN fingerprints, temporal flickering, and metadata forensics — four independent systems running simultaneously.", icon:<Eye size={32}/>,         color:"#B8A800" },
  { tag:"EVIDENCE",     title:"Cryptographic Seal",         desc:"SHA-256 hash + timestamp. Court-admissible under IT Act. Tamper-proof legal package auto-generated and instantly downloadable.",  icon:<FileText size={32}/>,    color:"#FF3B00" },
  { tag:"LEGAL TECH",   title:"Auto DMCA + Cybercrime",     desc:"Pre-filled DMCA notices and cybercrime.gov.in complaint forms. Step-by-step Hindi and English guidance throughout.",              icon:<Shield size={32}/>,      color:"#7C3AED" },
  { tag:"NGO CONNECT",  title:"iCall · Cyber Peace",        desc:"One-click case sharing with verified NGO partners including iCall and Cyber Peace Foundation. Anonymous by default.",              icon:<Users size={32}/>,       color:"#00C896" },
  { tag:"TAKEDOWN",     title:"Platform-Specific Removal",  desc:"YouTube, Instagram, TikTok, Pornhub, Google, Telegram. Pre-filled templates. Track every platform status in real time.",         icon:<Globe size={32}/>,       color:"#FF3B00" },
  { tag:"WHATSAPP",     title:"WhatsApp Bot (60s)",          desc:"No app needed. Forward the video to our number. Bot replies with confidence score and heatmap in under 60 seconds. Always on.", icon:<MessageCircle size={32}/>,color:"#00C896" },
];

const CASES = [
  { tag:"INSTAGRAM",  title:"Video deepfake removed in 3 days",  time:"3 DAYS TO RESOLUTION", steps:["Detected: 91% confidence","Evidence PDF generated","Instagram DMCA accepted","Certificate issued"] },
  { tag:"WHATSAPP",   title:"Intimate content taken down",        time:"2 DAYS TO RESOLUTION", steps:["Scanned via WhatsApp bot","Wayback archive created","Pornhub NCII reported","Google delisted"] },
  { tag:"YOUTUBE",    title:"Political deepfake documented",      time:"5 DAYS TO RESOLUTION", steps:["4-layer analysis run","SHA-256 sealed","YouTube privacy removed","Cybercrime complaint filed"] },
];

const B = "#FFFFFF";
const CARD = "#F8F9FA";

export function Home() {
  const navigate = useNavigate();

  return (
    <div style={{ background: B, color: "#1F2937" }}>

      {/* ─── HERO ─── */}
      <section style={{
        background: "#FFFFFF",
        backgroundSize: "cover",
        backgroundPosition: "center",
        minHeight: "calc(100vh - 60px)",
        display: "flex",
        alignItems: "center",
        position: "relative",
        overflow: "hidden",
        borderBottom: "1px solid #E5E7EB"
      }}>
        {/* AMBIENT GLOW */}
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 60% 60% at 20% 55%, rgba(255,59,0,0.1) 0%, transparent 60%), radial-gradient(ellipse 50% 50% at 80% 30%, rgba(255,230,0,0.07) 0%, transparent 60%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", top: "5%", right: "3%", width: "450px", height: "450px", background: "radial-gradient(circle, rgba(255,59,0,0.05) 0%, transparent 70%)", animation: "dg-breathe 8s ease-in-out infinite", pointerEvents: "none" }} />

        <div style={{ maxWidth: "1600px", margin: "0 auto", padding: "clamp(40px, 6vh, 100px) clamp(24px, 4vw, 80px)", width: "100%", position: "relative", zIndex: 1 }}>

          {/* BADGE */}
          <div className="dg-badge dg-badge-orange" style={{ marginBottom: "32px", fontSize: "12px", padding: "8px 16px" }}>
            <Shield size={14} strokeWidth={3} /> INDIA'S FIRST DEEPFAKE DEFENSE PLATFORM
          </div>

          {/* HEADLINE */}
          <h1 style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(56px, 10vw, 130px)", fontWeight: 700, lineHeight: "0.9", letterSpacing: "-0.04em", marginBottom: "32px" }}>
            <span style={{ color: "#1F2937", display: "block" }}>DETECT.</span>
            <span style={{ color: "#B8A800", display: "block" }}>DOCUMENT.</span>
            <span style={{ color: "#FF3B00", display: "block" }}>DESTROY.</span>
          </h1>

          <p style={{ color: "#4B5563", fontSize: "clamp(16px, 2vw, 22px)", lineHeight: "1.6", maxWidth: "800px", fontFamily: "'Space Grotesk', sans-serif", marginBottom: "48px" }}>
            AI forensics detects deepfakes in <span style={{ color: "#1F2937", fontWeight: 700 }}>15 seconds</span>. We guide victims through complete takedown —
            from platform reporting to legal escalation under India's IT Act &amp; DPDP Act 2023.
          </p>

          {/* TWO CRISIS CTAs */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "24px", maxWidth: "850px", marginBottom: "48px" }}>
            <button id="cta-victim" onClick={() => navigate("/onboard")}
              style={{ background: "#FF3B00", border: "none", padding: "28px 32px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#fff", cursor: "pointer", textAlign: "left", position: "relative", overflow: "hidden", transition: "all 0.25s cubic-bezier(0.4,0,0.2,1)" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 16px 48px rgba(255,59,0,0.4)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", opacity: 0.8, marginBottom: "8px", letterSpacing: "0.08em" }}>🆘 I AM A VICTIM</div>
              <div style={{ fontSize: "18px" }}>Someone shared a fake video of me</div>
              <ArrowRight size={24} style={{ position: "absolute", right: "24px", top: "50%", transform: "translateY(-50%)" } as React.CSSProperties} />
            </button>

            <button id="cta-reporter" onClick={() => navigate("/onboard")}
              style={{ background: "transparent", border: "2px solid #B8A800", padding: "28px 32px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#1F2937", cursor: "pointer", textAlign: "left", position: "relative", transition: "all 0.25s cubic-bezier(0.4,0,0.2,1)" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,230,0,0.08)"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 16px 48px rgba(255,230,0,0.1)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "transparent"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", opacity: 0.7, marginBottom: "8px", letterSpacing: "0.08em" }}>🔍 VERIFY CONTENT</div>
              <div style={{ fontSize: "18px" }}>I want to verify a video</div>
              <ArrowRight size={24} style={{ position: "absolute", right: "24px", top: "50%", transform: "translateY(-50%)" } as React.CSSProperties} />
            </button>
          </div>

          {/* TRUST PILLS */}
          <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "center" }}>
            {["No signup needed", "Hindi / English", "1 free scan", "Encrypted upload", "Auto-delete 72h"].map((t) => (
              <span key={t} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#4B5563", border: "1px solid #E5E7EB", padding: "6px 14px", display: "flex", alignItems: "center", gap: "6px", borderRadius: "4px" }}>
                <CheckCircle size={12} color="#00C896" /> {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ─── STATS BAR ─── */}
      <section style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
        <div style={{ maxWidth: "1600px", margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          {STATS.map((s, i) => (
            <div key={i} style={{ padding: "48px 32px", borderRight: i < STATS.length - 1 ? "1px solid #E5E7EB" : "none", textAlign: "center" }}>
              <div style={{ color: s.color, marginBottom: "16px", display: "flex", justifyContent: "center" }}>{s.icon}</div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(36px, 5vw, 56px)", fontWeight: 700, color: s.color, lineHeight: "1" }}>{s.value}</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", fontWeight: 700, color: "#4B5563", letterSpacing: "0.12em", marginTop: "12px" }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ─── HOW IT WORKS ─── */}
      <section style={{ padding: "clamp(120px, 10vw, 160px) clamp(24px, 4vw, 80px)", maxWidth: "1600px", margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: "24px", marginBottom: "80px", borderBottom: "1px solid #E5E7EB", paddingBottom: "32px", flexWrap: "wrap", justifyContent: "space-between" }}>
          <h2 className="dg-heading dg-heading-lg">HOW IT WORKS</h2>
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#4B5563" }}>6-STEP PROCESS · START IN SECONDS</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: "2px", background: "#E5E7EB" }}>
          {STEPS.map((step, i) => (
            <div key={i} style={{ background: CARD, padding: "50px 40px", transition: "background 0.2s, transform 0.2s", cursor: "default" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#F3F4F6"; (e.currentTarget as HTMLDivElement).style.transform = "translateY(-4px)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = CARD; (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)"; }}>
              <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "32px" }}>
                <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: step.color, letterSpacing: "0.1em" }}>{step.n}</span>
                <div style={{ height: "1px", flex: 1, background: "#E5E7EB" }} />
                <span style={{ color: step.color }}>{step.icon}</span>
              </div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(24px, 2.8vw, 30px)", fontWeight: 700, color: "#1F2937", marginBottom: "8px" }}>{step.title}</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: step.color, letterSpacing: "0.12em", marginBottom: "20px" }}>{step.sub}</div>
              <p style={{ color: "#4B5563", fontSize: "18px", lineHeight: "1.75", fontFamily: "'Space Grotesk', sans-serif" }}>{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── ALERT STRIP ─── */}
      <section style={{ background: "#FF3B00", padding: "40px clamp(24px, 4vw, 80px)", display: "flex", alignItems: "center", justifyContent: "center", gap: "32px", flexWrap: "wrap", boxShadow: "0 0 60px rgba(255,59,0,0.15) inset" }}>
        <AlertTriangle size={32} color="#000" strokeWidth={3} />
        <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(18px, 3.2vw, 24px)", fontWeight: 700, color: "#000", letterSpacing: "0.04em" }}>ARE YOU A VICTIM OF A DEEPFAKE? ACT NOW — FREE.</span>
        <button onClick={() => navigate("/scan")} style={{ background: "#1F2937", border: "none", padding: "18px 36px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#FFFFFF", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "transform 0.2s", borderRadius: "8px" }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "scale(1.04)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)"; }}>
          START FREE SCAN <ArrowRight size={18} strokeWidth={3} />
        </button>
      </section>

      {/* ─── FEATURES GRID ─── */}
      <section style={{ padding: "clamp(120px, 10vw, 160px) clamp(24px, 4vw, 80px)", background: "#F9FAFB", borderTop: "1px solid #E5E7EB" }}>
        <div style={{ maxWidth: "1600px", margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "24px", marginBottom: "80px", borderBottom: "1px solid #E5E7EB", paddingBottom: "32px", flexWrap: "wrap", justifyContent: "space-between" }}>
            <h2 className="dg-heading dg-heading-lg">WHAT WE DO</h2>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#4B5563" }}>6 CORE CAPABILITIES</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: "2px", background: "#E5E7EB" }}>
            {FEATURES.map((feat, i) => (
              <div key={i} style={{ background: "#F9FAFB", padding: "50px 48px", transition: "background 0.2s, transform 0.2s" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#F3F4F6"; (e.currentTarget as HTMLDivElement).style.transform = "translateY(-4px)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#F9FAFB"; (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)"; }}>
                <div style={{ display: "inline-block", padding: "6px 16px", background: feat.color, fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#000", letterSpacing: "0.12em", marginBottom: "32px" }}>{feat.tag}</div>
                <div style={{ color: feat.color, marginBottom: "20px" }}>{feat.icon}</div>
                <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "clamp(24px, 2.8vw, 30px)", fontWeight: 700, color: "#1F2937", marginBottom: "16px" }}>{feat.title}</h3>
                <p style={{ color: "#4B5563", fontSize: "18px", lineHeight: "1.75", fontFamily: "'Space Grotesk', sans-serif" }}>{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CASE STUDIES ─── */}
      <section style={{ padding: "clamp(120px, 10vw, 160px) clamp(24px, 4vw, 80px)", maxWidth: "1600px", margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: "24px", marginBottom: "80px", borderBottom: "1px solid #E5E7EB", paddingBottom: "32px", flexWrap: "wrap" }}>
          <h2 className="dg-heading dg-heading-lg">REAL CASES</h2>
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#4B5563" }}>ANONYMISED · VICTIM CONSENT GIVEN</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: "2px", background: "#E5E7EB" }}>
          {CASES.map((c, i) => (
            <div key={i} style={{ background: CARD, padding: "50px 48px" }}>
              <div style={{ display: "inline-block", padding: "6px 16px", background: i === 2 ? "#FF3B00" : "#FFE600", fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#000", letterSpacing: "0.12em", marginBottom: "32px" }}>{c.tag}</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "24px", fontWeight: 700, color: "#1F2937", marginBottom: "24px", lineHeight: "1.4" }}>{c.title}</div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", fontWeight: 700, color: "#00C896", letterSpacing: "0.1em", marginBottom: "24px" }}>✓ {c.time}</div>
              {c.steps.map((step, j) => (
                <div key={j} style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "14px" }}>
                  <div style={{ width: "8px", height: "8px", background: j === c.steps.length - 1 ? "#00C896" : "#E5E7EB", borderRadius: "50%", flexShrink: 0 }} />
                  <span style={{ color: "#4B5563", fontSize: "16px", fontFamily: "'IBM Plex Mono', monospace" }}>{step}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* ─── 4-LAYER DETECTION CALLOUT ─── */}
      <section style={{ background: "#F9FAFB", borderTop: "1px solid #E5E7EB", borderBottom: "1px solid #E5E7EB", padding: "clamp(120px, 10vw, 160px) clamp(24px, 4vw, 80px)" }}>
        <div style={{ maxWidth: "1600px", margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: "60px", alignItems: "center" }}>
          <div>
            <div className="dg-badge dg-badge-yellow" style={{ marginBottom: "24px", fontSize: "15px", padding: "10px 20px" }}>AI DETECTION ENGINE</div>
            <h2 className="dg-heading dg-heading-md" style={{ marginBottom: "24px" }}>4-LAYER SIMULTANEOUS ANALYSIS</h2>
            <p style={{ color: "#4B5563", fontSize: "19px", lineHeight: "1.75", fontFamily: "'Space Grotesk', sans-serif" }}>
              No other platform in India runs four independent detection models simultaneously on every upload. Results in 15–45 seconds, regardless of file size.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: "2px", background: "#E5E7EB" }}>
            {[
              { icon: <Eye size={28} />, title: "Face Inconsistency", desc: "Eye, hairline, jawline artifacts", color: "#B8A800" },
              { icon: <Cpu size={28} />, title: "GAN Fingerprint", desc: "AI generation patterns", color: "#FF3B00" },
              { icon: <Layers size={28} />, title: "Temporal Flickering", desc: "Frame-to-frame analysis", color: "#7C3AED" },
              { icon: <FileText size={28} />, title: "Metadata Forensics", desc: "Device, software, timestamp", color: "#00C896" },
            ].map((l, i) => (
              <div key={i} style={{ background: "#F9FAFB", padding: "40px 32px" }}>
                <div style={{ color: l.color, marginBottom: "16px" }}>{l.icon}</div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "17px", fontWeight: 700, color: "#1F2937", marginBottom: "8px" }}>{l.title}</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#4B5563" }}>{l.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── FINAL CTA ─── */}
      <section style={{ padding: "clamp(120px, 10vw, 160px) clamp(24px, 4vw, 80px)", background: B, textAlign: "center" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "12px", padding: "10px 24px", border: "1px solid #E5E7EB", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#4B5563", letterSpacing: "0.1em", marginBottom: "40px" }}>
          <span className="dg-dot dg-dot-green" style={{ width: "10px", height: "10px", animation: "dg-pulse 2s infinite" }} /> ENCRYPTED · FREE TO START · NO SIGNUP NEEDED
        </div>
        <h2 className="dg-heading dg-heading-lg" style={{ marginBottom: "24px" }}>
          YOUR FIGHT STARTS<br /><span style={{ color: "#FF3B00" }}>RIGHT NOW.</span>
        </h2>
        <p style={{ color: "#4B5563", fontSize: "21px", fontFamily: "'Space Grotesk', sans-serif", marginBottom: "64px" }}>No account. No forms. Upload and get results in 15 seconds.</p>
        <div style={{ display: "flex", gap: "20px", justifyContent: "center", flexWrap: "wrap" }}>
          <button onClick={() => navigate("/scan")} style={{ background: "#FF3B00", border: "none", padding: "24px 48px", fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "16px", transition: "all 0.25s" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 16px 48px rgba(255,59,0,0.4)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
            <Zap size={22} strokeWidth={3} /> SCAN A VIDEO NOW — FREE
          </button>
          <button onClick={() => navigate("/legal")} style={{ background: "transparent", border: "2px solid #D1D5DB", padding: "24px 44px", fontFamily: "'Space Mono', monospace", fontSize: "18px", fontWeight: 700, color: "#1F2937", cursor: "pointer", display: "flex", alignItems: "center", gap: "16px", transition: "all 0.2s", borderRadius: "8px" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#9CA3AF"; (e.currentTarget as HTMLButtonElement).style.color = "#1F2937"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#D1D5DB"; (e.currentTarget as HTMLButtonElement).style.color = "#1F2937"; }}>
            <Shield size={22} strokeWidth={3} /> VIEW LEGAL RESOURCES
          </button>
        </div>
      </section>

    </div>
  );
}
