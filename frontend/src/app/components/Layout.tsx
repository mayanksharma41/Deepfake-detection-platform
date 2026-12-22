import { useState, useEffect } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router";
import { Shield, Phone, AlertTriangle, Menu, X, User, BarChart2, ChevronRight, Home, Search, FileText, Globe, Gavel, Bot } from "lucide-react";
import { ChatbotWidget } from "./ui/ChatbotWidget";
import { useAuth } from "../context/AuthContext";

const LITE = import.meta.env.VITE_LIGHTWEIGHT_SCANNER === "true";

const NAV_LINKS = [
  { to: "/", label: "HOME", icon: <Home size={16} />, exact: true },
  { to: "/detect", label: "DETECT", icon: <Search size={16} /> },
  { to: "/evidence", label: "EVIDENCE", icon: <FileText size={16} /> },
  { to: "/takedown", label: "TAKEDOWN", icon: <Globe size={16} /> },
  { to: "/legal", label: "LEGAL", icon: <Gavel size={16} /> },
  { to: "/agent", label: "AI AGENT", icon: <Bot size={16} /> },
].filter(({ to }) => !LITE || !["/agent", "/takedown", "/legal"].includes(to));

const HELPLINE_ITEMS = [
  "🆘 EMERGENCY HELPLINE: 1930",
  "💙 iCall Mental Health: 9152987821",
  "⚖️ Cybercrime Portal: cybercrime.gov.in",
  "🛡️ DeepGuard Helpline: Available 24/7",
  "📞 Cyber Peace Foundation: cyberpeace.org",
];

export function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, verifyAuth, user } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    verifyAuth();
  }, [verifyAuth]);

  useEffect(() => {
    console.log("isAuthenticated changed:", isAuthenticated);
  }, [isAuthenticated]);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [location.pathname]);

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#FFFFFF" }}>

      {/* ── EMERGENCY STRIP ── */}
      <div style={{ background: "#FF3B00", overflow: "hidden", borderBottom: "1px solid rgba(0,0,0,0.1)", position: "relative", zIndex: 200 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0" }}>
          <div style={{ background: "#000", padding: "10px 18px", display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
            <AlertTriangle size={15} color="#FF3B00" strokeWidth={3} />
            <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#FF3B00", letterSpacing: "0.12em" }}>HELPLINES</span>
          </div>
          <div style={{ flex: 1, overflow: "hidden" }}>
            <div style={{ display: "flex", animation: "dg-ticker 28s linear infinite", width: "max-content" }}>
              {[...HELPLINE_ITEMS, ...HELPLINE_ITEMS].map((item, i) => (
                <span key={i} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#000", whiteSpace: "nowrap", padding: "10px 36px" }}>
                  {item}
                </span>
              ))}
            </div>
          </div>
          <button
            onClick={() => navigate("/scan")}
            style={{ background: "#000", border: "none", padding: "10px 22px", fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#FF3B00", cursor: "pointer", letterSpacing: "0.1em", flexShrink: 0, display: "flex", alignItems: "center", gap: "8px", transition: "all 0.15s" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#FFE600"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#FF3B00"; }}
          >
            FREE SCAN <ChevronRight size={13} strokeWidth={3} />
          </button>
        </div>
      </div>

      {/* ── NAVBAR ── */}
      <nav style={{
        background: scrolled ? "rgba(255,255,255,0.97)" : "#FFFFFF",
        backdropFilter: scrolled ? "blur(20px)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(20px)" : "none",
        borderBottom: `1px solid ${scrolled ? "#E5E7EB" : "transparent"}`,
        position: "sticky",
        top: 0,
        zIndex: 100,
        transition: "all 0.3s ease",
      }}>
        <div style={{ maxWidth: "1600px", margin: "0 auto", display: "flex", alignItems: "stretch", justifyContent: "space-between", padding: "0 clamp(24px, 4vw, 60px)" }}>

          {/* LOGO */}
          <NavLink to="/" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "20px 24px 20px 0", textDecoration: "none" }}>
            <div style={{ width: "42px", height: "42px", background: "#FFE600", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "8px", boxShadow: "0 2px 8px rgba(255,230,0,0.3)" }}>
              <Shield size={24} color="#000" strokeWidth={3} />
            </div>
            <div>
              <div style={{ fontFamily: "'Space Mono', monospace", fontWeight: 700, fontSize: "24px", color: "#1F2937", letterSpacing: "-0.02em", lineHeight: "1" }}>
                DEEP<span style={{ color: "#FF3B00" }}>GUARD</span>
              </div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", color: "#6B7280", letterSpacing: "0.1em", marginTop: "4px" }}>AI DEEPFAKE DEFENSE</div>
            </div>
          </NavLink>

          {/* DESKTOP NAV */}
          <div style={{ display: "flex", alignItems: "center", gap: "4px" }} className="hide-on-mobile">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.exact}
                style={({ isActive }) => ({
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "24px 20px",
                  fontFamily: "'Space Mono', monospace",
                  fontSize: "14px",
                  fontWeight: 700,
                  color: isActive ? "#FF3B00" : "#4B5563",
                  textDecoration: "none",
                  letterSpacing: "0.08em",
                  borderBottom: isActive ? "3px solid #FF3B00" : "3px solid transparent",
                  transition: "all 0.15s",
                  background: isActive ? "rgba(255,59,0,0.05)" : "transparent",
                })}
                onMouseEnter={(e) => { if (!(e.currentTarget as HTMLAnchorElement).className.includes("active")) { (e.currentTarget as HTMLAnchorElement).style.color = "#1F2937"; } }}
                onMouseLeave={(e) => { if (!(e.currentTarget as HTMLAnchorElement).className.includes("active")) { (e.currentTarget as HTMLAnchorElement).style.color = "#4B5563"; } }}
              >
                {link.icon}
                {link.label}
              </NavLink>
            ))}
          </div>

          {/* RIGHT CTAs */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "16px 0" }}>
            {isAuthenticated && (
            <button
              onClick={() => navigate("/dashboard")}
              style={{ background: "#F3F4F6", border: "2px solid #E5E7EB", padding: "12px 20px", fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#4B5563", cursor: "pointer", alignItems: "center", gap: "8px", letterSpacing: "0.08em", transition: "all 0.15s", borderRadius: "8px" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#FF3B00"; (e.currentTarget as HTMLButtonElement).style.color = "#FF3B00"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#E5E7EB"; (e.currentTarget as HTMLButtonElement).style.color = "#4B5563"; }}
              className="hide-on-tablet"
            >
              <BarChart2 size={15} /> DASHBOARD
            </button>
            )}
            {isAuthenticated ? (
              <button
                onClick={() => navigate("/dashboard")}
                style={{
                  background: "#FF3B00",
                  border: "2px solid #FF3B00",
                  width: "42px",
                  height: "42px",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  letterSpacing: "0.08em",
                  transition: "all 0.2s",
                  fontFamily: "'Space Mono', monospace",
                  fontSize: "14px",
                  fontWeight: 700,
                  color: "#FFFFFF"
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "scale(1.1)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 4px 12px rgba(255,59,0,0.3)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}
                className="hide-on-mobile"
                title="Profile"
              >
                {user?.full_name?.charAt(0).toUpperCase() || user?.email.charAt(0).toUpperCase() || "U"}
              </button>
            ) : (
              <button
                onClick={() => navigate("/auth")}
                style={{ background: "#FF3B00", border: "none", padding: "12px 24px", fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#FFFFFF", cursor: "pointer", alignItems: "center", gap: "8px", letterSpacing: "0.08em", transition: "all 0.2s", borderRadius: "8px", boxShadow: "0 2px 8px rgba(255,59,0,0.2)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 4px 12px rgba(255,59,0,0.3)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 2px 8px rgba(255,59,0,0.2)"; }}
                className="hide-on-mobile"
              >
                <User size={15} /> SIGN IN
              </button>
            )}
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              style={{ background: "#F3F4F6", border: "2px solid #E5E7EB", padding: "12px 14px", color: "#4B5563", cursor: "pointer", borderRadius: "8px" }}
              className="show-on-mobile"
              aria-label="Toggle menu"
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* MOBILE NAV */}
        {menuOpen && (
          <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 99, background: "#FFFFFF", borderTop: "1px solid #E5E7EB", borderBottom: "1px solid #E5E7EB", padding: "20px 0", animation: "dg-slide-up 0.2s ease both", boxShadow: "0 20px 40px rgba(0,0,0,0.1)" }}>
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.exact} style={({ isActive }) => ({ display: "flex", alignItems: "center", gap: "14px", padding: "18px 28px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: isActive ? "#FF3B00" : "#4B5563", textDecoration: "none", letterSpacing: "0.08em", background: isActive ? "rgba(255,59,0,0.05)" : "transparent", borderLeft: isActive ? "3px solid #FF3B00" : "3px solid transparent", transition: "all 0.15s" })}>
                {link.icon} {link.label}
              </NavLink>
            ))}
            <div style={{ padding: "16px 28px 8px", display: "flex", gap: "12px" }}>
              <button onClick={() => { navigate("/auth"); setMenuOpen(false); }} style={{ background: "#F3F4F6", border: "2px solid #E5E7EB", padding: "16px 24px", fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#4B5563", cursor: "pointer", flex: 1, borderRadius: "8px" }}>SIGN IN</button>
              <button onClick={() => { navigate("/scan"); setMenuOpen(false); }} style={{ background: "#FF3B00", border: "none", padding: "16px 24px", fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#fff", cursor: "pointer", flex: 1, borderRadius: "8px", boxShadow: "0 2px 8px rgba(255,59,0,0.2)" }}>FREE SCAN</button>
            </div>
          </div>
        )}
      </nav>

      {/* ── PAGE CONTENT ── */}
      <main style={{ flex: 1 }}>
        {LITE && <p role="note" style={{ padding: "12px 24px", background: "#FFF4CC", color: "#262626", margin: 0 }}>Free demo: scan results are inconclusive. Use sample media only. Evidence reports are private. Download a copy of anything you need to keep.</p>}
        <Outlet />
      </main>

      {/* ── FOOTER ── */}
      <footer style={{ background: "#F9FAFB", borderTop: "1px solid #E5E7EB", marginTop: "auto" }}>
        {/* TOP BAND */}
        <div style={{ background: "#FFE600", padding: "24px clamp(24px, 4vw, 80px)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap", margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <AlertTriangle size={22} color="#000" strokeWidth={3} />
            <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "clamp(14px, 2.5vw, 16px)", fontWeight: 700, color: "#000", letterSpacing: "0.04em" }}>
              VICTIM HELPLINE: 1930 — Available 24/7 — cybercrime.gov.in
            </span>
          </div>
          <button onClick={() => navigate("/scan")} style={{ background: "#000", border: "none", padding: "14px 26px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: "#FFE600", cursor: "pointer", display: "flex", alignItems: "center", gap: "10px", letterSpacing: "0.08em", flexShrink: 0, borderRadius: "8px" }}>
            START FREE SCAN <ChevronRight size={15} strokeWidth={3} />
          </button>
        </div>

        {/* MAIN FOOTER */}
        <div style={{ maxWidth: "1600px", margin: "0 auto", padding: "80px clamp(24px, 4vw, 80px) 60px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "48px" }}>
          {/* BRAND */}
          <div style={{ gridColumn: "span 1" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
              <div style={{ width: "36px", height: "36px", background: "#FFE600", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "8px" }}>
                <Shield size={20} color="#000" strokeWidth={3} />
              </div>
              <span style={{ fontFamily: "'Space Mono', monospace", fontWeight: 700, fontSize: "22px", color: "#1F2937" }}>DEEP<span style={{ color: "#FF3B00" }}>GUARD</span></span>
            </div>
            <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280", lineHeight: "1.7" }}>
              India's first AI-powered deepfake defense platform. Detect. Document. Destroy.
            </p>
            <div style={{ display: "flex", gap: "10px", marginTop: "20px", flexWrap: "wrap" }}>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#00C896", border: "1px solid rgba(0,200,150,0.2)", padding: "4px 10px", borderRadius: "4px", background: "rgba(0,200,150,0.05)" }}>IT Act 2000</span>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#A855F7", border: "1px solid rgba(168,85,247,0.2)", padding: "4px 10px", borderRadius: "4px", background: "rgba(168,85,247,0.05)" }}>DPDP 2023</span>
            </div>
          </div>

          {/* PLATFORM */}
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#1F2937", letterSpacing: "0.12em", marginBottom: "20px" }}>PLATFORM</div>
            {[["SCAN NOW", "/scan"], ["DETECT", "/detect"], ["EVIDENCE", "/evidence"], ["TAKEDOWN", "/takedown"], ["LEGAL", "/legal"], ["AI AGENT", "/agent"], ["DASHBOARD", "/dashboard"]].map(([label, path]) => (
              <button key={label} onClick={() => navigate(path)} style={{ display: "block", background: "none", border: "none", fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563", cursor: "pointer", marginBottom: "14px", padding: 0, transition: "color 0.15s", textAlign: "left" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#FF3B00"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#4B5563"; }}>
                {label}
              </button>
            ))}
          </div>

          {/* LEGAL */}
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#1F2937", letterSpacing: "0.12em", marginBottom: "20px" }}>LEGAL</div>
            {["IT Act § 66E", "IT Act § 67A", "DPDP Act 2023", "DMCA Notices", "Cybercrime Portal", "Privacy Policy"].map((item) => (
              <div key={item} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563", marginBottom: "14px" }}>{item}</div>
            ))}
          </div>

          {/* NGO PARTNERS */}
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#1F2937", letterSpacing: "0.12em", marginBottom: "20px" }}>NGO PARTNERS</div>
            {[["iCall", "9152987821"], ["Cyber Peace Foundation", "cyberpeace.org"], ["Vandrevala Foundation", "1860-2662-345"], ["StopNCII.org", "stopncii.org"]].map(([name, contact]) => (
              <div key={name} style={{ marginBottom: "16px" }}>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#6B7280" }}>{name}</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#9CA3AF" }}>{contact}</div>
              </div>
            ))}
          </div>

          {/* EMERGENCY */}
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "13px", fontWeight: 700, color: "#FF3B00", letterSpacing: "0.12em", marginBottom: "20px" }}>EMERGENCY</div>
            <a href="tel:1930" style={{ display: "flex", alignItems: "center", gap: "12px", background: "#FF3B00", padding: "16px 20px", textDecoration: "none", marginBottom: "12px", transition: "all 0.2s", borderRadius: "8px", boxShadow: "0 2px 8px rgba(255,59,0,0.2)" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.boxShadow = "0 6px 20px rgba(255,59,0,0.35)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.boxShadow = "0 2px 8px rgba(255,59,0,0.2)"; }}>
              <Phone size={18} color="#fff" />
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "20px", fontWeight: 700, color: "#fff", lineHeight: "1" }}>1930</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", color: "rgba(255,255,255,0.9)", marginTop: "3px" }}>National Cyber Helpline</div>
              </div>
            </a>
            <a href="tel:9152987821" style={{ display: "flex", alignItems: "center", gap: "12px", background: "#F3F4F6", border: "2px solid #E5E7EB", padding: "14px 20px", textDecoration: "none", borderRadius: "8px" }}>
              <Phone size={16} color="#A855F7" />
              <div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#4B5563", lineHeight: "1" }}>9152987821</div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", color: "#9CA3AF", marginTop: "3px" }}>iCall Mental Health</div>
              </div>
            </a>
          </div>
        </div>

        {/* BOTTOM BAR */}
        <div style={{ borderTop: "1px solid #E5E7EB", padding: "24px clamp(24px, 4vw, 80px)", maxWidth: "1600px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", flexWrap: "wrap" }}>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#6B7280" }}>
            © 2026 DeepGuard AI. Built for victims of non-consensual deepfakes.
          </div>
          <div style={{ display: "flex", gap: "16px" }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#9CA3AF" }}>INDIA'S FIRST DEEPFAKE DEFENSE PLATFORM</span>
          </div>
        </div>
      </footer>
      {!LITE && <ChatbotWidget />}
    </div>
  );
}
