import { useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { Shield, ArrowRight, Eye, EyeOff, CheckCircle } from "lucide-react";

export function AuthPage() {
  const { signup, login, isLoading, error, clearError } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const canSubmit = isLogin
    ? email.length > 0 && password.length >= 8
    : email.length > 0 && phone.length >= 10 && password.length >= 8;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await signup(email, `+91${phone}`, password, fullName || undefined);
      }
      navigate("/dashboard");
    } catch {
      // error is set in context
    }
  };

  const toggleMode = () => {
    setIsLogin(!isLogin);
    clearError();
  };

  return (
    <div style={{ background: "#E5E7EB", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "80px 24px 160px" }}>
      <div style={{ width: "100%", maxWidth: "640px" }}>

        {/* LOGO */}
        <div style={{ textAlign: "center", marginBottom: "60px" }}>
          <Shield size={64} color="#FFE600" strokeWidth={2.5} style={{ margin: "0 auto 24px" } as React.CSSProperties} />
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "36px", fontWeight: 700, color: "#1F2937" }}>
            DEEP<span style={{ color: "#FF3B00" }}>GUARD</span>
          </div>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#666", marginTop: "12px" }}>
            {isLogin ? "Welcome back" : "Create your account"}
          </div>
        </div>

        <div style={{ background: "#FFFFFF", border: "1px solid #FFFFFF", padding: "60px 48px" }}>
          <form onSubmit={handleSubmit}>
            {/* TOGGLE LOGIN/SIGNUP */}
            <div style={{ display: "flex", marginBottom: "40px", background: "#E5E7EB", border: "1px solid #FFFFFF" }}>
              <button type="button" onClick={toggleMode} style={{ flex: 1, padding: "20px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, background: !isLogin ? "#FFE600" : "transparent", color: !isLogin ? "#000" : "#666", border: "none", cursor: "pointer", letterSpacing: "0.08em", transition: "all 0.2s" }}>
                SIGN UP
              </button>
              <button type="button" onClick={toggleMode} style={{ flex: 1, padding: "20px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, background: isLogin ? "#FFE600" : "transparent", color: isLogin ? "#000" : "#666", border: "none", cursor: "pointer", letterSpacing: "0.08em", transition: "all 0.2s" }}>
                LOG IN
              </button>
            </div>

            {/* ERROR */}
            {error && (
              <div style={{ background: "rgba(255,59,0,0.1)", border: "1px solid rgba(255,59,0,0.3)", padding: "16px 20px", marginBottom: "24px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#FF3B00" }}>
                {error}
              </div>
            )}

            {/* FULL NAME (signup only) */}
            {!isLogin && (
              <div style={{ marginBottom: "28px" }}>
                <label style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#666", letterSpacing: "0.1em", display: "block", marginBottom: "12px" }}>FULL NAME (OPTIONAL)</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your name"
                  type="text"
                  style={{ width: '100%', padding: '12px 16px', borderRadius: '8px', background: '#FFFFFF', border: '1px solid #E5E7EB', color: '#1F2937', fontSize: '15px', outline: 'none', height: '40px', boxSizing: 'border-box', transition: 'border 0.2s' }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = "#FFE600"; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = "#FFFFFF"; }}
                />
              </div>
            )}

            {/* EMAIL */}
            <div style={{ marginBottom: "28px" }}>
              <label style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#666", letterSpacing: "0.1em", display: "block", marginBottom: "12px" }}>EMAIL ADDRESS</label>
              <div style={{ display: "flex", alignItems: "center", background: "#E5E7EB", border: "1px solid #FFFFFF", transition: "border 0.2s" }} onFocusCapture={(e) => { e.currentTarget.style.borderColor = "#FFE600"; }} onBlurCapture={(e) => { e.currentTarget.style.borderColor = "#FFFFFF"; }}>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  type="email"
                  style={{ flex: 1, background: "transparent", border: "none", color: "#1F2937", padding: "20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "18px", outline: "none", height: "64px", boxSizing: "border-box" }}
                />
                {email.includes("@") && <CheckCircle size={24} color="#00C896" style={{ marginRight: "20px" } as React.CSSProperties} />}
              </div>
            </div>

            {/* PHONE (signup only) */}
            {!isLogin && (
              <div style={{ marginBottom: "28px" }}>
                <label style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#666", letterSpacing: "0.1em", display: "block", marginBottom: "12px" }}>MOBILE NUMBER</label>
                <div style={{ display: "flex", alignItems: "center", background: "#E5E7EB", border: "1px solid #FFFFFF", transition: "border 0.2s" }} onFocusCapture={(e) => { e.currentTarget.style.borderColor = "#FFE600"; }} onBlurCapture={(e) => { e.currentTarget.style.borderColor = "#FFFFFF"; }}>
                  <div style={{ padding: "0 20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "18px", color: "#666", borderRight: "1px solid #FFFFFF", height: "64px", display: "flex", alignItems: "center" }}>+91</div>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="98765 43210"
                    type="tel"
                    style={{ flex: 1, background: "transparent", border: "none", color: "#1F2937", padding: "20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "20px", outline: "none", height: "64px", boxSizing: "border-box" }}
                  />
                  {phone.length === 10 && <CheckCircle size={24} color="#00C896" style={{ marginRight: "20px" } as React.CSSProperties} />}
                </div>
              </div>
            )}

            {/* PASSWORD */}
            <div style={{ marginBottom: "28px" }}>
              <label style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#666", letterSpacing: "0.1em", display: "block", marginBottom: "12px" }}>PASSWORD</label>
              <div style={{ display: "flex", alignItems: "center", background: "#E5E7EB", border: "1px solid #FFFFFF", transition: "border 0.2s" }} onFocusCapture={(e) => { e.currentTarget.style.borderColor = "#FFE600"; }} onBlurCapture={(e) => { e.currentTarget.style.borderColor = "#FFFFFF"; }}>
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  type={showPassword ? "text" : "password"}
                  style={{ flex: 1, background: "transparent", border: "none", color: "#1F2937", padding: "20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "18px", outline: "none", height: "64px", boxSizing: "border-box" }}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ background: "transparent", border: "none", padding: "0 20px", cursor: "pointer", color: "#666", height: "64px", display: "flex", alignItems: "center" }}>
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
                {password.length >= 8 && <CheckCircle size={24} color="#00C896" style={{ marginRight: "20px" } as React.CSSProperties} />}
              </div>
            </div>

            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#555", marginBottom: "40px", lineHeight: "1.7" }}>
              Your data is private and encrypted. We never share your information.
            </div>

            <button type="submit" disabled={!canSubmit || isLoading} style={{ width: '100%', padding: '14px 24px', borderRadius: '8px', background: canSubmit ? "#FF3B00" : "#F3F4F6", border: canSubmit ? '1px solid #DC2626' : '1px solid #E5E7EB', color: canSubmit ? 'white' : '#9CA3AF', fontWeight: 700, fontSize: '15px', cursor: canSubmit && !isLoading ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', fontFamily: "'Space Mono', monospace", transition: 'all 0.2s', boxShadow: canSubmit ? '0 4px 14px rgba(255,59,0,0.25)' : 'none' }}
              onMouseEnter={(e) => { if (canSubmit) { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(255,59,0,0.3)"; } }}
              onMouseLeave={(e) => { if (canSubmit) { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; } }}>
              {isLoading ? "PLEASE WAIT..." : (isLogin ? "LOG IN" : "CREATE ACCOUNT")} <ArrowRight size={18} strokeWidth={3} />
            </button>

            <div style={{ textAlign: "center", marginTop: "32px" }}>
              <button type="button" onClick={() => navigate("/scan")} style={{ background: "transparent", border: "none", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666", cursor: "pointer", textDecoration: "underline", transition: "color 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.color = "#ccc"} onMouseLeave={(e) => e.currentTarget.style.color = "#666"}>
                Continue without account (1 free scan)
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
