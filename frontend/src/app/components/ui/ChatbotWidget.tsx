import { useState, useRef, useEffect } from "react";
import { MessageSquare, X, Send, Loader, Scale, AlertTriangle, User } from "lucide-react";
import { createChatSession, sendMessage, ChatMessage } from "../../../api/chat";

export function ChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Initialize session on open if not exists
  useEffect(() => {
    if (isOpen && !sessionId) {
      setLoading(true);
      createChatSession()
        .then((res) => {
          setSessionId(res.session_id);
          setMessages([
            {
              role: "assistant",
              content: "I am the DeepGuard Legal Agent. I can help you understand the IT Act, DPDP Act, and draft legal notices. How can I assist you today?"
            }
          ]);
        })
        .catch((err) => {
          console.error("Failed to start chat session", err);
          setMessages([
            { role: "assistant", content: "Error connecting to legal assistant. Please try again later." }
          ]);
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen, sessionId]);

  // Scroll to bottom
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const handleSend = async () => {
    if (!input.trim() || !sessionId || loading) return;

    const userMessage = input.trim();
    setInput("");
    
    // Add user message and an empty slot for the assistant's streaming response
    setMessages((prev) => [
      ...prev, 
      { role: "user", content: userMessage },
      { role: "assistant", content: "" }
    ]);
    
    setLoading(true);

    try {
      import("../../../api/chat").then(({ streamMessage }) => {
        streamMessage(
          sessionId,
          userMessage,
          (token) => {
            setLoading(false); // Hide the loader as soon as the first word arrives
            setMessages((prev) => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last.role === "assistant") {
                updated[updated.length - 1] = { ...last, content: last.content + token };
              }
              return updated;
            });
          },
          (data) => {
            setLoading(false);
          },
          (err) => {
            console.error("Stream error", err);
            setLoading(false);
            setMessages((prev) => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last.content === "") {
                updated[updated.length - 1] = { role: "assistant", content: "Session expired (server restarted). I'm opening a new session for you. Please send your message again." };
                setSessionId(null);
              }
              return updated;
            });
          }
        );
      });
    } catch (err: any) {
      setLoading(false);
      console.error("Chat error", err);
      setMessages((prev) => [...prev, { role: "assistant", content: "Sorry, I encountered an error. Please try again." }]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        style={{
          position: "fixed",
          bottom: "30px",
          right: "30px",
          width: "60px",
          height: "60px",
          borderRadius: "50%",
          background: "#FFE600",
          border: "2px solid #000",
          boxShadow: "0 10px 30px rgba(255,230,0,0.3)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          zIndex: 1000,
          transition: "transform 0.2s",
          overflow: "hidden",
          padding: 0,
        }}
        onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.05)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
        aria-label="Open Legal Assistant"
      >
        <img 
          src="/image.png" 
          alt="Chatbot" 
          style={{ 
            width: "100%", 
            height: "100%", 
            objectFit: "cover",
            borderRadius: "50%"
          }} 
        />
      </button>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        bottom: "30px",
        right: "30px",
        width: "380px",
        height: "600px",
        maxHeight: "80vh",
        background: "#FFFFFF",
        border: "2px solid #E0E0E0",
        display: "flex",
        flexDirection: "column",
        zIndex: 1000,
        boxShadow: "0 20px 50px rgba(0,0,0,0.15)",
        animation: "dg-slide-up 0.2s ease-out",
        overflow: "hidden"
      }}
    >
      {/* Header */}
      <div style={{ background: "#FFE600", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Scale size={20} color="#000" strokeWidth={3} />
          <div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "15px", fontWeight: 700, color: "#000", lineHeight: 1 }}>LEGAL AI ASSISTANT</div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "rgba(0,0,0,0.7)", letterSpacing: "0.05em", marginTop: "4px" }}>IT ACT & DPDP ACT EXPERT</div>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          style={{ background: "transparent", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: "4px" }}
        >
          <X size={20} color="#000" />
        </button>
      </div>

      {/* Warning Banner */}
      <div style={{ background: "rgba(255, 59, 0, 0.08)", borderBottom: "1px solid rgba(255, 59, 0, 0.2)", padding: "10px 16px", display: "flex", alignItems: "flex-start", gap: "8px" }}>
        <AlertTriangle size={14} color="#FF3B00" style={{ flexShrink: 0, marginTop: "2px" }} />
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#333", lineHeight: 1.4 }}>
          This is an AI assistant, not a human lawyer. It provides general guidance, not formal legal counsel.
        </span>
      </div>

      {/* Chat Area */}
      <div style={{ flex: 1, overflowY: "auto", padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
        {messages.map((msg, idx) => (
          <div key={idx} style={{ display: "flex", flexDirection: "column", alignItems: msg.role === "user" ? "flex-end" : "flex-start", gap: "6px" }}>
            <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", flexDirection: msg.role === "user" ? "row-reverse" : "row", maxWidth: "85%" }}>
              <div style={{ width: "24px", height: "24px", borderRadius: "4px", background: msg.role === "user" ? "#FFE600" : "#F5F5F5", border: msg.role === "assistant" ? "1px solid #E0E0E0" : "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                {msg.role === "user" ? <User size={14} color="#000" /> : <Scale size={14} color="#FF3B00" />}
              </div>
              <div style={{
                background: msg.role === "user" ? "#FFE600" : "#FFFFFF",
                border: `1px solid ${msg.role === "user" ? "#E0E0E0" : "#E0E0E0"}`,
                padding: "14px 16px",
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: "15px",
                color: "#000",
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}>
                {msg.content}
              </div>
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", paddingLeft: "32px", height: "24px" }}>
            <Loader size={14} color="#FF3B00" style={{ animation: "dg-spin 1s linear infinite" }} />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#666" }}>Analyzing...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div style={{ borderTop: "1px solid #E0E0E0", padding: "16px", background: "#FFFFFF" }}>
        <div style={{ display: "flex", gap: "8px" }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about FIRs, take-downs..."
            disabled={loading}
            style={{
              flex: 1,
              background: "#F5F5F5",
              border: "1px solid #E0E0E0",
              padding: "12px 16px",
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: "15px",
              color: "#000",
              outline: "none",
            }}
            onFocus={(e) => { e.currentTarget.style.borderColor = "#FF3B00"; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "#E0E0E0"; }}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || loading}
            style={{
              background: input.trim() && !loading ? "#FF3B00" : "#E0E0E0",
              border: "none",
              padding: "0 16px",
              cursor: input.trim() && !loading ? "pointer" : "not-allowed",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "background 0.2s",
            }}
          >
            <Send size={16} color={input.trim() && !loading ? "#fff" : "#888"} />
          </button>
        </div>
      </div>
    </div>
  );
}
