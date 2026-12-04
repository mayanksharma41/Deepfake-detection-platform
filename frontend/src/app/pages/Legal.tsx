import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import {
  Scale, MessageCircle, ArrowRight, ExternalLink, Phone,
  Send, Loader, Hash, ChevronDown, ChevronUp, Bot, User,
} from "lucide-react";
import { useCase } from "../context/CaseContext";
import { createChatSession, streamMessage } from "../../api/chat";
import type { ChatMessage } from "../../api/chat";

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";

// ── Static data ───────────────────────────────────────────────────────
const NGOS = [
  { name: "iCall — TISS", speciality: "Psychological support + legal referrals", phone: "9152987821", url: "https://icallhelpline.org" },
  { name: "Cyber Peace Foundation", speciality: "Deepfake takedowns + evidence", phone: "", url: "https://cyberpeace.org" },
  { name: "Maitri India", speciality: "Women & child victims of cybercrime", phone: "011-26692700", url: "https://maitriindia.org" },
  { name: "AASRA", speciality: "Crisis support 24/7", phone: "9820466627", url: "https://aasra.info" },
];

const LAWYERS = [
  { name: "Advocate Pavan Duggal", speciality: "Cyber law specialist · Supreme Court of India", experience: "25+ years", location: "New Delhi" },
  { name: "Advocate Prashant Mali", speciality: "Cyber crime & data privacy · Bombay HC", experience: "18+ years", location: "Mumbai" },
  { name: "Advocate Karnika Seth", speciality: "IT Act · DPDP Act · Deepfake cases", experience: "20+ years", location: "New Delhi" },
];

const QUICK_QUESTIONS = [
  "What sections apply to deepfake videos of me?",
  "How do I file an FIR for non-consensual deepfake?",
  "What is the DPDP Act and how does it protect me?",
  "Can I get the content removed without going to court?",
  "मुझे क्या करना चाहिए अगर मेरी फेक वीडियो वायरल हो रही है?",
];

const MOCK_RESPONSES: Record<string, string> = {
  "What sections apply to deepfake videos of me?":
    "For non-consensual deepfake videos, the following IT Act sections apply:\n\n**IT Act §66E** — Violation of Privacy. Capturing, publishing or transmitting private area images/videos without consent. Penalty: Up to 3 years imprisonment + ₹2 lakh fine.\n\n**IT Act §67A** — Publishing sexually explicit material electronically. Penalty: Up to 5 years on first conviction + ₹10 lakh fine.\n\n**IT Act §67** — Publishing obscene material. Penalty: Up to 5 years + ₹10 lakh fine.\n\n**DPDP Act 2023 §4** — Unlawful processing of personal data (your biometric facial data). Penalty: Up to ₹250 crore.\n\n**IPC §354C** — Voyeurism (if intimate content). Penalty: 1–7 years.\n\n⚠️ This is legal information, not legal advice. Consult a qualified cyber lawyer for your specific situation.",
};

export function Legal() {
  const [activeTab, setActiveTab] = useState<"chatbot" | "ngos" | "lawyers" | "fir">("chatbot");
  const [expandedNgo, setExpandedNgo] = useState<number | null>(null);
  const navigate = useNavigate();
  const { activeCase } = useCase();

  // ── Chatbot state ─────────────────────────────────────────────────
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<(ChatMessage & { sections?: string[] })[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamBuffer, setStreamBuffer] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  // Create session on mount
  useEffect(() => {
    if (USE_MOCK) {
      setSessionId("mock-session");
      setMessages([{
        role: "assistant",
        content: "Namaste 🙏 I'm DeepGuard's legal assistant. I specialise in Indian cybercrime law — IT Act 2000, DPDP Act 2023, and related provisions.\n\nHow can I help you today? You can ask me in English or Hindi.",
      }]);
      return;
    }

    createChatSession(activeCase?.id).then((session) => {
      setSessionId(session.session_id);
      setMessages([{
        role: "assistant",
        content: "Namaste 🙏 I'm DeepGuard's legal assistant. I specialise in Indian cybercrime law — IT Act 2000, DPDP Act 2023, and related provisions.\n\nHow can I help you today? You can ask me in English or Hindi.",
      }]);
    }).catch(() => {
      setChatError("Could not connect to legal assistant. Using offline mode.");
      setSessionId("offline");
    });

    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, [activeCase?.id]);

  // Auto-scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamBuffer]);

  const sendChat = (text: string) => {
    const msg = text.trim();
    if (!msg || streaming || !sessionId) return;
    setInput("");
    setChatError(null);

    const userMsg: ChatMessage = { role: "user", content: msg };
    setMessages((prev) => [...prev, userMsg]);

    if (USE_MOCK || sessionId === "offline") {
      setStreaming(true);
      const mockReply = MOCK_RESPONSES[msg] ??
        "I can help you understand your legal options under Indian law. Could you tell me more about your specific situation? I'll reference the exact IT Act sections that apply.\n\n⚠️ This is legal information, not legal advice. Consult a qualified cyber lawyer for your specific situation.";

      let i = 0;
      let buffer = "";
      const iv = setInterval(() => {
        if (i >= mockReply.length) {
          clearInterval(iv);
          setMessages((prev) => [...prev, { role: "assistant", content: buffer, sections: ["§66E", "§67A"] }]);
          setStreamBuffer("");
          setStreaming(false);
          return;
        }
        buffer += mockReply[i];
        i += 1;
        setStreamBuffer(buffer);
      }, 18);
      return;
    }

    // Real SSE streaming
    setStreaming(true);
    setStreamBuffer("");
    let fullResponse = "";

    const cleanup = streamMessage(
      sessionId,
      msg,
      (token) => {
        fullResponse += token;
        setStreamBuffer(fullResponse);
      },
      (doneEvent) => {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: doneEvent.full_response ?? fullResponse,
            sections: doneEvent.referenced_sections,
          },
        ]);
        setStreamBuffer("");
        setStreaming(false);
      },
      () => {
        // On error, commit what we have
        if (fullResponse) {
          setMessages((prev) => [...prev, { role: "assistant", content: fullResponse }]);
        } else {
          setChatError("Connection error. Please try again.");
        }
        setStreamBuffer("");
        setStreaming(false);
      }
    );
    cleanupRef.current = cleanup;
  };

  // ── Format assistant message (bold **)
  const formatMessage = (text: string) => {
    return text.split(/(\*\*.*?\*\*)/).map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i} style={{ color: "#000" }}>{part.slice(2, -2)}</strong>;
      }
      return <span key={i}>{part}</span>;
    });
  };

  const TABS: Array<{ id: typeof activeTab; label: string; icon: React.ReactNode }> = [
    { id: "chatbot", label: "LEGAL AI", icon: <Bot size={16} /> },
    { id: "ngos", label: "NGOs", icon: <Phone size={16} /> },
    { id: "lawyers", label: "LAWYERS", icon: <Scale size={16} /> },
    { id: "fir", label: "FILE FIR", icon: <Hash size={16} /> },
  ];

  return (
    <div style={{ background: "#FFFFFF", minHeight: "100vh", padding: "80px clamp(24px, 4vw, 80px) 160px" }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>

        {/* HEADER */}
        <div style={{ marginBottom: "60px" }}>
          <div className="dg-badge dg-badge-red" style={{ marginBottom: "24px" }}>STEP 6 OF 6 · LEGAL ESCALATION</div>
          <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: "24px" }}>
            LEGAL SUPPORT<br /><span style={{ color: "#FF3B00" }}>& NEXT STEPS</span>
          </h1>
          <p style={{ color: "#333", fontSize: "21px", fontFamily: "'Space Grotesk', sans-serif", lineHeight: "1.7", maxWidth: "900px" }}>
            AI legal assistant + verified NGOs + cyber lawyers. Free consultation available. FIR filing guidance.
          </p>
        </div>

        {/* TABS */}
        <div style={{ display: "flex", background: "#F5F5F5", border: "1px solid #E0E0E0", marginBottom: "40px" }}>
          {TABS.map((tab) => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              flex: 1, padding: "20px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700,
              letterSpacing: "0.06em", background: activeTab === tab.id ? "#FF3B00" : "transparent",
              color: activeTab === tab.id ? "#fff" : "#333", border: "none", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", transition: "all 0.2s",
            }}
              onMouseEnter={(e) => { if (activeTab !== tab.id) (e.currentTarget as HTMLButtonElement).style.color = "#000"; }}
              onMouseLeave={(e) => { if (activeTab !== tab.id) (e.currentTarget as HTMLButtonElement).style.color = "#333"; }}>
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        {/* ── CHATBOT TAB ──────────────────────────────────────────── */}
        {activeTab === "chatbot" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: "2px", background: "#E0E0E0", minHeight: "600px" }}>

              {/* Chat window */}
              <div style={{ background: "#FFFFFF", display: "flex", flexDirection: "column" }}>
                {/* Chat header */}
                <div style={{ padding: "20px 28px", borderBottom: "1px solid #E0E0E0", display: "flex", alignItems: "center", gap: "14px" }}>
                  <div style={{ width: "36px", height: "36px", background: "#FF3B00", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Scale size={18} color="#fff" />
                  </div>
                  <div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: "#000" }}>DEEPGUARD LEGAL ASSISTANT</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>IT Act · DPDP Act · FIR Guidance · Hindi/English</div>
                  </div>
                  <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "8px" }}>
                    <div style={{ width: "8px", height: "8px", background: "#00C896", borderRadius: "50%" }} />
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#00C896", fontWeight: 600 }}>ONLINE</span>
                  </div>
                </div>

                {/* Messages */}
                <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px", display: "flex", flexDirection: "column", gap: "16px", maxHeight: "480px" }}>
                  {chatError && (
                    <div style={{ background: "rgba(255,59,0,0.08)", border: "1px solid rgba(255,59,0,0.2)", padding: "12px 16px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#FF3B00" }}>
                      {chatError}
                    </div>
                  )}

                  {messages.map((msg, idx) => (
                    <div key={idx} style={{ display: "flex", gap: "12px", alignItems: "flex-start", flexDirection: msg.role === "user" ? "row-reverse" : "row" }}>
                      <div style={{ width: "32px", height: "32px", background: msg.role === "user" ? "#FFE600" : "#F5F5F5", border: msg.role === "assistant" ? "1px solid #E0E0E0" : "none", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {msg.role === "user" ? <User size={16} color="#000" /> : <Scale size={16} color="#FF3B00" />}
                      </div>
                      <div style={{ maxWidth: "80%" }}>
                        <div style={{
                          background: msg.role === "user" ? "#FFE600" : "#FFFFFF",
                          border: msg.role === "assistant" ? "1px solid #E0E0E0" : "none",
                          padding: "16px 20px",
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: "17px",
                          color: msg.role === "user" ? "#000" : "#000",
                          lineHeight: "1.7",
                          whiteSpace: "pre-wrap",
                        }}>
                          {formatMessage(msg.content)}
                        </div>
                        {/* Law chips */}
                        {msg.sections && msg.sections.length > 0 && (
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "8px" }}>
                            {msg.sections.map((s) => (
                              <span key={s} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#A855F7", border: "1px solid rgba(168,85,247,0.3)", padding: "4px 10px" }}>
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Streaming token display */}
                  {streaming && streamBuffer && (
                    <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                      <div style={{ width: "32px", height: "32px", background: "#F5F5F5", border: "1px solid #E0E0E0", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Scale size={16} color="#FF3B00" />
                      </div>
                      <div style={{ maxWidth: "80%", background: "#FFFFFF", border: "1px solid #E0E0E0", padding: "16px 20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "17px", color: "#000", lineHeight: "1.7", whiteSpace: "pre-wrap" }}>
                        {formatMessage(streamBuffer)}
                        <span style={{ opacity: 0.5, animation: "blink 1s step-end infinite" }}>|</span>
                      </div>
                    </div>
                  )}
                  {streaming && !streamBuffer && (
                    <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                      <div style={{ width: "32px", height: "32px", background: "#F5F5F5", border: "1px solid #E0E0E0", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Scale size={16} color="#FF3B00" />
                      </div>
                      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "17px", color: "#666", display: "flex", alignItems: "center", gap: "8px" }}>
                        <Loader size={14} style={{ animation: "dg-spin 1s linear infinite" } as React.CSSProperties} />
                        Thinking...
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Input */}
                <div style={{ padding: "20px 28px", borderTop: "1px solid #E0E0E0", display: "flex", gap: "12px" }}>
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(input); } }}
                    placeholder="Ask about IT Act, FIR filing, DPDP Act... (English or Hindi)"
                    disabled={streaming}
                    style={{ flex: 1, background: "#F5F5F5", border: "1px solid #E0E0E0", color: "#000", padding: "14px 18px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", outline: "none", transition: "border 0.2s" }}
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#FF3B00"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#E0E0E0"; }}
                  />
                  <button
                    onClick={() => sendChat(input)}
                    disabled={!input.trim() || streaming}
                    style={{ background: input.trim() && !streaming ? "#FF3B00" : "#E0E0E0", border: "none", padding: "14px 20px", color: input.trim() && !streaming ? "#fff" : "#666", cursor: input.trim() && !streaming ? "pointer" : "not-allowed", transition: "all 0.2s", display: "flex", alignItems: "center", gap: "8px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700 }}>
                    {streaming ? <Loader size={16} style={{ animation: "dg-spin 1s linear infinite" } as React.CSSProperties} /> : <Send size={16} />}
                  </button>
                </div>
              </div>

              {/* Quick questions sidebar */}
              <div style={{ background: "#FAFAFA", padding: "28px", display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666", marginBottom: "4px", letterSpacing: "0.08em" }}>QUICK QUESTIONS</div>
                {QUICK_QUESTIONS.map((q, i) => (
                  <button key={i} onClick={() => sendChat(q)} disabled={streaming} style={{ textAlign: "left", background: "#FFFFFF", border: "1px solid #E0E0E0", padding: "14px 16px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#333", cursor: "pointer", lineHeight: "1.5", transition: "all 0.2s" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#FF3B00"; (e.currentTarget as HTMLButtonElement).style.color = "#000"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#E0E0E0"; (e.currentTarget as HTMLButtonElement).style.color = "#333"; }}>
                    {q}
                  </button>
                ))}

                <div style={{ marginTop: "16px", padding: "16px", background: "#FFFFFF", border: "1px solid rgba(255,230,0,0.3)" }}>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#FFE600", marginBottom: "8px" }}>EMERGENCY</div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#333" }}>National Cybercrime Helpline</div>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "23px", fontWeight: 700, color: "#FFE600", marginTop: "4px" }}>1930</div>
                </div>
              </div>
            </div>

            <div style={{ marginTop: "12px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666", padding: "12px 16px", background: "#F5F5F5", border: "1px solid #E0E0E0" }}>
              ⚠️ AI responses are legal information, not legal advice. Always consult a qualified cyber lawyer for your specific situation. Not a substitute for professional legal consultation.
            </div>
          </div>
        )}

        {/* ── NGOs TAB ───────────────────────────────────────────────── */}
        {activeTab === "ngos" && (
          <div style={{ display: "grid", gap: "2px", background: "#E0E0E0" }}>
            {NGOS.map((ngo, i) => (
              <div key={i} style={{ background: "#FFFFFF" }}>
                <button
                  onClick={() => setExpandedNgo(expandedNgo === i ? null : i)}
                  style={{ width: "100%", textAlign: "left", padding: "28px 36px", background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: "#000", marginBottom: "6px" }}>{ngo.name}</div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#555" }}>{ngo.speciality}</div>
                  </div>
                  {expandedNgo === i ? <ChevronUp size={20} color="#333" /> : <ChevronDown size={20} color="#333" />}
                </button>
                {expandedNgo === i && (
                  <div style={{ padding: "0 36px 28px", display: "flex", gap: "16px", flexWrap: "wrap" }}>
                    {ngo.phone && (
                      <a href={`tel:${ngo.phone}`} style={{ display: "flex", alignItems: "center", gap: "10px", background: "#F5F5F5", border: "1px solid #E0E0E0", padding: "12px 20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#00C896", textDecoration: "none", transition: "all 0.2s" }}
                        onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = "#00C896"; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = "#E0E0E0"; }}>
                        <Phone size={14} /> {ngo.phone}
                      </a>
                    )}
                    <a href={ngo.url} target="_blank" rel="noreferrer" style={{ display: "flex", alignItems: "center", gap: "10px", background: "#F5F5F5", border: "1px solid #E0E0E0", padding: "12px 20px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#A855F7", textDecoration: "none", transition: "all 0.2s" }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = "#A855F7"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = "#E0E0E0"; }}>
                      <ExternalLink size={14} /> Visit Website
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* ── LAWYERS TAB ────────────────────────────────────────────── */}
        {activeTab === "lawyers" && (
          <div style={{ display: "grid", gap: "2px", background: "#E0E0E0" }}>
            {LAWYERS.map((lawyer, i) => (
              <div key={i} style={{ background: "#FFFFFF", padding: "36px 48px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "24px" }}>
                <div>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "21px", fontWeight: 700, color: "#000", marginBottom: "8px" }}>{lawyer.name}</div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#555", marginBottom: "8px" }}>{lawyer.speciality}</div>
                  <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666" }}>{lawyer.experience}</span>
                    <span style={{ color: "#999" }}>·</span>
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", color: "#666" }}>{lawyer.location}</span>
                  </div>
                </div>
                <button style={{ background: "#A855F7", border: "none", padding: "16px 28px", fontFamily: "'Space Mono', monospace", fontSize: "14px", fontWeight: 700, color: "#fff", cursor: "pointer", whiteSpace: "nowrap", transition: "all 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 8px 24px rgba(168,85,247,0.35)"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}>
                  REQUEST CONSULT
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ── FIR TAB ────────────────────────────────────────────────── */}
        {activeTab === "fir" && (
          <div>
            <div style={{ background: "#FFFFFF", border: "1px solid #E0E0E0", padding: "48px", marginBottom: "24px" }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "25px", fontWeight: 700, color: "#FF3B00", marginBottom: "24px" }}>FILE ONLINE FIR AT CYBERCRIME.GOV.IN</div>
              <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", color: "#555", lineHeight: "1.8", marginBottom: "36px", maxWidth: "700px" }}>
                India's National Cybercrime Reporting Portal (I4C) accepts online FIR complaints for cybercrime including non-consensual deepfake content. Your evidence PDF from Step 4 should be attached.
              </p>
              <div style={{ display: "grid", gap: "2px", background: "#E0E0E0", marginBottom: "36px" }}>
                {[
                  "Visit cybercrime.gov.in",
                  "Click 'File a Complaint' → 'Women / Child Related Crime'",
                  "Select 'Cyber Stalking / Bullying Towards Women/Children'",
                  "Fill victim details and incident description",
                  "Upload your DeepGuard Evidence PDF",
                  "Submit — you'll receive a complaint number for tracking",
                ].map((step, i) => (
                  <div key={i} style={{ background: "#FFFFFF", padding: "20px 28px", display: "flex", gap: "20px", alignItems: "center" }}>
                    <div style={{ width: "32px", height: "32px", background: "#FF3B00", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: "#fff", flexShrink: 0 }}>{i + 1}</div>
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#333" }}>{step}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                <a href="https://cybercrime.gov.in" target="_blank" rel="noreferrer" style={{ display: "flex", alignItems: "center", gap: "12px", background: "#FF3B00", border: "none", padding: "20px 36px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#fff", textDecoration: "none", transition: "all 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.boxShadow = "0 12px 30px rgba(255,59,0,0.35)"; (e.currentTarget as HTMLAnchorElement).style.transform = "translateY(-4px)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.boxShadow = "none"; (e.currentTarget as HTMLAnchorElement).style.transform = "translateY(0)"; }}>
                  <ExternalLink size={18} /> OPEN CYBERCRIME PORTAL
                </a>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "#F5F5F5", border: "1px solid #E0E0E0", padding: "20px 36px" }}>
                  <Phone size={18} color="#FFE600" />
                  <div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>NATIONAL CYBERCRIME HELPLINE</div>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "23px", fontWeight: 700, color: "#FFE600" }}>1930</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* NEXT STEP */}
        <div style={{ marginTop: "56px", display: "flex", alignItems: "center", gap: "20px", background: "#FFFFFF", border: "1px solid #E0E0E0", padding: "32px 40px" }}>
          <Scale size={32} color="#FF3B00" />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "19px", fontWeight: 700, color: "#000", marginBottom: "8px" }}>PROTECTION IS AN ONGOING PROCESS</div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px", color: "#555" }}>Monitor your case from the dashboard. We'll notify you at every step.</div>
          </div>
          <button onClick={() => navigate("/dashboard")} style={{ background: "#FF3B00", border: "none", padding: "20px 36px", fontFamily: "'Space Mono', monospace", fontSize: "16px", fontWeight: 700, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px", transition: "all 0.2s", whiteSpace: "nowrap" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 12px 30px rgba(255,59,0,0.3)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; (e.currentTarget as HTMLButtonElement).style.boxShadow = "none"; }}>
            VIEW DASHBOARD <ArrowRight size={16} strokeWidth={3} />
          </button>
        </div>
      </div>
      <style>{`
        @keyframes dg-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
        @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
      `}</style>
    </div>
  );
}
