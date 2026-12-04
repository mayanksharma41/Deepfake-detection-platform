import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useCase } from '../context/CaseContext';
import { useAuth } from '../context/AuthContext';
import {
  Bot, Zap, Shield, CheckCircle, XCircle,
  RotateCw, ChevronDown, Database, Eye, Send,
  Upload, FileText, ExternalLink, Copy, Check, Download,
} from 'lucide-react';

const INTERRUPT_MARKER = '[INTERRUPT: ESCALATION_REQUIRED]';
const APPROVAL_PREFIX = 'USER OVERRIDE APPLIED:';
const API = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1';

type MessageRole =
  | 'user' | 'assistant' | 'reasoning' | 'observation'
  | 'interrupt' | 'system_override' | 'system';

type Message = { role: MessageRole; content: string; created_at?: string };

type MemoryCase = {
  case_id: string; platform: string; status: string;
  confidence: number; is_intimate: number; is_minor: number;
  sections: string; pdf_url: string; archived_url: string;
  last_updated: string;
};

type AnalysisResult = {
  platform: string;
  status: string;
  confidence: number;
  verdict: string;
  is_intimate: boolean;
  is_minor: boolean;
  legal_sections: number;
  file_hash: string;
  content_url: string;
  archived_url: string;
  pdf_url: string;
  pdf_hash?: string;
  dmca_notice?: string;
  description: string;
  last_updated: string;
  audit_trail: string;
  audit_actions?: string[];
  complaint_letter: string;
  report_link: string;
  help_center: string;
  severity: string;
  stopncii_submission?: any;
  analysis_scores: {
    gan_fingerprint_score: number;
    face_inconsistency_score: number;
    metadata_score: number;
  };
};

const roleMeta: Record<MessageRole, {
  label?: string; bg: string; border: string; labelColor?: string; textColor: string;
}> = {
  system:         { bg: '#F3F4F6', border: '#E5E7EB', label: '⚙ SYSTEM',              labelColor: '#6B7280', textColor: '#374151' },
  user:           { bg: '#FF3B00', border: '#DC2626',                                                         textColor: '#FFFFFF' },
  assistant:      { bg: '#F9FAFB', border: '#E5E7EB', label: '🤖 DEEPGUARD AI',        labelColor: '#00C896', textColor: '#1F2937' },
  reasoning:      { bg: '#FEF3C7', border: '#F59E0B', label: '🧠 REASONING',           labelColor: '#D97706', textColor: '#78350F' },
  observation:    { bg: '#ECFDF5', border: '#059669', label: '🔍 TOOL RESULT',         labelColor: '#047857', textColor: '#064E3B' },
  interrupt:      { bg: '#FEF2F2', border: '#DC2626', label: '⚠️ HUMAN DECISION REQUIRED', labelColor: '#DC2626', textColor: '#7F1D1D' },
  system_override:{ bg: '#EEF2FF', border: '#6366F1', label: '🔐 SYSTEM OVERRIDE',     labelColor: '#4F46E5', textColor: '#312E81' },
};

function Bubble({ msg }: { msg: Message }) {
  const meta = roleMeta[msg.role] ?? roleMeta.assistant;
  const isCollapsible = ['reasoning', 'observation'].includes(msg.role);
  const [open, setOpen] = useState(!isCollapsible);
  return (
    <div style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start', marginBottom: '16px' }}>
      <div
        style={{ maxWidth: '80%', background: meta.bg, border: `1px solid ${meta.border}`, borderRadius: '12px', padding: '16px 20px', cursor: isCollapsible ? 'pointer' : 'default', transition: 'all 0.15s' }}
        onClick={isCollapsible ? () => setOpen(p => !p) : undefined}
      >
        {meta.label && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: open ? '12px' : 0 }}>
            <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', color: meta.labelColor, fontFamily: 'Space Mono, monospace' }}>
              {meta.label}
            </span>
            {isCollapsible && (
              <ChevronDown size={12} color={meta.labelColor}
                style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            )}
          </div>
        )}
        {open && (
          <div style={{
            fontFamily: ['reasoning','observation','system','system_override'].includes(msg.role)
              ? "'IBM Plex Mono', monospace" : "'Space Grotesk', sans-serif",
            fontSize: ['reasoning','observation'].includes(msg.role) ? '13px' : '15px',
            color: meta.textColor, lineHeight: '1.7', whiteSpace: 'pre-wrap',
          }}>
            {msg.content}
          </div>
        )}
      </div>
    </div>
  );
}

function MemoryPanel({ cases }: { cases: MemoryCase[] }) {
  if (!cases.length) return (
    <div style={{ padding: '24px', color: '#6B7280', fontSize: '13px', fontFamily: 'IBM Plex Mono, monospace', textAlign: 'center', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px' }}>
      No cases in semantic memory yet. Run analysis first.
    </div>
  );
  return (
    <div style={{ overflowY: 'auto', maxHeight: '400px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {cases.map((c, i) => (
        <div key={i} style={{ padding: '16px 20px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '8px', transition: 'all 0.15s' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#FF3B00', fontFamily: 'IBM Plex Mono, monospace' }}>
              #{c.case_id.substring(0, 10)}
            </span>
            <span style={{
              fontSize: '11px', fontWeight: 700, padding: '4px 10px',
              borderRadius: '4px', fontFamily: 'IBM Plex Mono, monospace',
              background: c.status === 'resolved' ? 'rgba(0,200,150,0.1)' : 'rgba(255,230,0,0.1)',
              color: c.status === 'resolved' ? '#00C896' : '#FFE600',
              border: `1px solid ${c.status === 'resolved' ? 'rgba(0,200,150,0.3)' : 'rgba(255,230,0,0.3)'}`,
            }}>
              {c.status.toUpperCase()}
            </span>
          </div>
          <div style={{ fontSize: '12px', color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', marginBottom: '4px' }}>
            {c.platform} · {c.confidence.toFixed(1)}% confidence
            {c.is_intimate ? ' · INTIMATE' : ''}
            {c.is_minor ? ' · MINOR' : ''}
          </div>
          {c.sections && (
            <div style={{ fontSize: '11px', color: '#9CA3AF', fontFamily: 'IBM Plex Mono, monospace', marginTop: '6px' }}>
              Sections: {c.sections}
            </div>
          )}
          <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
            <span style={{ fontSize: '11px', color: c.pdf_url ? '#00C896' : '#9CA3AF', fontFamily: 'IBM Plex Mono, monospace', display: 'flex', alignItems: 'center', gap: '4px' }}>
              {c.pdf_url ? '✓ PDF' : '○ PDF'}
            </span>
            <span style={{ fontSize: '11px', color: c.archived_url ? '#00C896' : '#9CA3AF', fontFamily: 'IBM Plex Mono, monospace', display: 'flex', alignItems: 'center', gap: '4px' }}>
              {c.archived_url ? '✓ Archived' : '○ Archived'}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function ResultItem({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <span style={{ fontSize: '11px', color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', fontWeight: 600 }}>
        {label}
      </span>
      <span style={{ fontSize: '13px', color: '#1F2937', fontFamily: 'Space Mono, monospace', fontWeight: 700 }}>
        {value}
      </span>
    </div>
  );
}

function ThinkingDots() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '16px 0' }}>
      {[0,1,2].map(i => (
        <span key={i} style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#FF3B00', animation: `agentBounce 1.2s ease-in-out ${i*0.2}s infinite` }} />
      ))}
      <span style={{ fontSize: '13px', color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', marginLeft: '8px', letterSpacing: '0.05em' }}>
        Agent reasoning autonomously...
      </span>
    </div>
  );
}

export function AgentChat() {
  const { activeCase } = useCase();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [isWaitingForApproval, setIsWaitingForApproval] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [memoryCases, setMemoryCases] = useState<MemoryCase[]>([]);
  const [sessionId] = useState(
    () => `dg-${activeCase?.id ?? Math.random().toString(36).substring(2, 9)}-${Date.now()}`
  );
  const [chatInput, setChatInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  // Image analysis state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imageContext, setImageContext] = useState('');
  const [isIntimate, setIsIntimate] = useState(false);
  const [isMinor, setIsMinor] = useState(false);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [copiedToClipboard, setCopiedToClipboard] = useState(false);
  const [copiedDmca, setCopiedDmca] = useState(false);
  const [activeTab, setActiveTab] = useState<'complaint' | 'dmca'>('complaint');
  const [expandedSections, setExpandedSections] = useState<{[key: string]: boolean}>({
    details: false,
    evidence: true,
    stopncii: true,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    fetch(`${API}/agent/history/${sessionId}`)
      .then(r => r.json())
      .then(d => {
        if (d.messages?.length > 0) {
          setMessages(d.messages);
          const hasInt = d.messages.some((m: Message) => m.role === 'interrupt' || m.content?.includes(INTERRUPT_MARKER));
          if (hasInt) setIsWaitingForApproval(true);
          setHasRun(true);
        }
      }).catch(() => {});
    refreshMemory();
  }, [sessionId]);

  const refreshMemory = () => {
    fetch(`${API}/agent/memory`)
      .then(r => r.json())
      .then(d => { if (d.cases) setMemoryCases(d.cases); })
      .catch(() => {});
  };

  const addMessages = useCallback((incoming: Message[]) => {
    setMessages(prev => [...prev, ...incoming]);
    const hasInt = incoming.some(m => m.role === 'interrupt' || m.content?.includes(INTERRUPT_MARKER));
    if (hasInt) setIsWaitingForApproval(true);
    if (incoming.some(m => m.role === 'system_override')) setIsWaitingForApproval(false);
    refreshMemory();
  }, []);

  const runAutonomous = async () => {
    setLoading(true); setHasRun(true); setMessages([]); setIsWaitingForApproval(false);
    setMessages([{
      role: 'system',
      content: activeCase
        ? `Autonomous analysis started · Case ${activeCase.id} · Platform: ${activeCase.platformFound ?? 'Unknown'} · Confidence: ${activeCase.scanResult?.confidence ?? 0}%`
        : 'Autonomous analysis started in demo mode.',
    }]);
    try {
      const resp = await fetch(`${API}/agent/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          case_id: activeCase?.id ?? 'demo-case',
          platform: activeCase?.platformFound ?? 'Instagram',
          confidence: activeCase?.scanResult?.confidence ?? 87.4,
          is_intimate: activeCase?.isIntimate ?? false,
          is_minor: activeCase?.isMinor ?? false,
          content_url: activeCase?.contentUrl ?? '',
          user_id: userId,
        }),
      });
      const data = await resp.json();
      if (data.responses) addMessages(data.responses);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: '⚠️ Backend connection failed. Make sure FastAPI is running on port 8000.' }]);
    }
    setLoading(false);
  };

  const handleApproval = async (approved: boolean) => {
    setLoading(true);
    const overrideMsg = `${APPROVAL_PREFIX} The user explicitly ${approved ? 'APPROVED' : 'REJECTED'} the escalation action.`;
    setMessages(prev => [...prev, { role: 'user', content: approved ? '✅ I authorize this action.' : '❌ I reject this action. Cancel.' }]);
    try {
      const resp = await fetch(`${API}/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, message: overrideMsg, user_id: userId }),
      });
      const data = await resp.json();
      if (data.responses) addMessages(data.responses);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: '⚠️ Failed to process decision.' }]);
    }
    setIsWaitingForApproval(false);
    setLoading(false);
  };

  const sendChat = async () => {
    const text = chatInput.trim();
    if (!text || loading) return;
    setChatInput('');
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setLoading(true);
    try {
      const resp = await fetch(`${API}/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, message: text, user_id: userId }),
      });
      const data = await resp.json();
      if (data.responses) addMessages(data.responses);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: '⚠️ Failed to get response. Make sure the backend is running.' }]);
    }
    setLoading(false);
    inputRef.current?.focus();
  };

  const handleChatKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleAnalyzeImage = async () => {
    if (!selectedFile || !imageContext.trim()) {
      alert('Please select an image and provide context');
      return;
    }

    setAnalyzingImage(true);
    setAnalysisResult(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('context', imageContext);
    formData.append('is_intimate', isIntimate.toString());
    formData.append('is_minor', isMinor.toString());
    if (userId) formData.append('user_id', userId);

    try {
      const response = await fetch(`${API}/agent/analyze-image`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      setAnalysisResult(data);
    } catch (error) {
      console.error('Analysis failed:', error);
      alert('Failed to analyze image. Please try again.');
    } finally {
      setAnalyzingImage(false);
    }
  };

  const copyComplaintLetter = () => {
    if (analysisResult?.complaint_letter) {
      navigator.clipboard.writeText(analysisResult.complaint_letter);
      setCopiedToClipboard(true);
      setTimeout(() => setCopiedToClipboard(false), 2000);
    }
  };

  return (
    <div style={{ background: '#FFFFFF', minHeight: '100vh', padding: '80px clamp(24px, 4vw, 80px) 160px' }}>
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>

        {/* HEADER */}
        <div style={{ marginBottom: '48px' }}>
          <div className="dg-badge dg-badge-yellow" style={{ marginBottom: '20px', padding: '10px 20px' }}>
            <Bot size={14} /> AI AGENTIC HUB
          </div>
          <h1 className="dg-heading dg-heading-xl" style={{ marginBottom: '16px' }}>
            AUTONOMOUS LEGAL<br /><span style={{ color: '#FF3B00' }}>CASE ANALYSIS</span>
          </h1>
          <p style={{ color: '#374151', fontSize: '18px', fontFamily: 'Space Grotesk, sans-serif', lineHeight: '1.7', maxWidth: '800px' }}>
            AI-powered ReAct agent searches semantic memory, applies IT Act sections, generates evidence PDFs, drafts DMCA complaints, and requires your approval before escalation.
          </p>
        </div>

        {/* IMAGE ANALYSIS SECTION */}
        <div style={{ marginBottom: '32px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '24px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '20px', fontFamily: 'Space Mono, monospace', color: '#1F2937' }}>
            <Upload size={18} style={{ marginRight: '8px', display: 'inline', verticalAlign: 'middle' }} />
            QUICK IMAGE ANALYSIS
          </h2>
          
          <div style={{ display: 'grid', gap: '20px', gridTemplateColumns: '1fr 1fr' }}>
            {/* File Upload */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: '#374151', fontFamily: 'Space Mono, monospace' }}>
                UPLOAD IMAGE
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                style={{ width: '100%', padding: '12px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '8px', fontSize: '14px' }}
              />
              {selectedFile && (
                <div style={{ marginTop: '8px', fontSize: '12px', color: '#00C896', fontFamily: 'IBM Plex Mono, monospace' }}>
                  ✓ Selected: {selectedFile.name}
                </div>
              )}
            </div>

            {/* Context Input */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: '#374151', fontFamily: 'Space Mono, monospace' }}>
                Image Context
              </label>
              <input
                type="text"
                value={imageContext}
                onChange={(e) => setImageContext(e.target.value)}
                placeholder="Describe the image context..."
                style={{ width: '100%', padding: '12px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '8px', fontSize: '14px', outline: 'none', fontFamily: 'IBM Plex Mono, monospace' }}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#FF3B00'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = '#E5E7EB'; }}
              />
            </div>
          </div>

          {/* Checkboxes */}
          <div style={{ display: 'flex', gap: '24px', marginTop: '16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: '#374151', fontFamily: 'Space Grotesk, sans-serif' }}>
              <input
                type="checkbox"
                checked={isIntimate}
                onChange={(e) => setIsIntimate(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: '#FF3B00' }}
              />
              Intimate/Sensitive Content
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: '#374151', fontFamily: 'Space Grotesk, sans-serif' }}>
              <input
                type="checkbox"
                checked={isMinor}
                onChange={(e) => setIsMinor(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: '#FF3B00' }}
              />
              Involves Minor
            </label>
          </div>

          {/* Analyze Button */}
          <button
            onClick={handleAnalyzeImage}
            disabled={analyzingImage || !selectedFile || !imageContext.trim()}
            style={{
              marginTop: '20px',
              width: '100%',
              padding: '14px 24px',
              borderRadius: '8px',
              background: (analyzingImage || !selectedFile || !imageContext.trim()) ? '#F3F4F6' : '#FF3B00',
              border: (analyzingImage || !selectedFile || !imageContext.trim()) ? '1px solid #E5E7EB' : '1px solid #DC2626',
              color: (analyzingImage || !selectedFile || !imageContext.trim()) ? '#9CA3AF' : 'white',
              fontWeight: 700,
              fontSize: '14px',
              cursor: (analyzingImage || !selectedFile || !imageContext.trim()) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              fontFamily: 'Space Mono, monospace',
              transition: 'all 0.2s',
            }}
          >
            {analyzingImage ? (
              <>
                <span style={{ width: '14px', height: '14px', borderRadius: '50%', border: '2px solid #E5E7EB', borderTopColor: '#FF3B00', animation: 'spin 0.8s linear infinite', display: 'block' }} />
                ANALYZING IMAGE...
              </>
            ) : (
              <>
                <Zap size={18} /> ANALYZE & GENERATE COMPLAINT
              </>
            )}
          </button>
        </div>

        {/* ANALYSIS RESULTS */}
        {analysisResult && (
          <div style={{ marginBottom: '32px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '12px', overflow: 'hidden' }}>
            {/* Header with Key Metrics */}
            <div style={{ padding: '20px 24px', background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={18} color="#00C896" />
                  <span style={{ fontSize: '14px', fontWeight: 700, color: '#1F2937', fontFamily: 'Space Mono, monospace' }}>ANALYSIS RESULTS</span>
                </div>
                <span style={{ fontSize: '11px', color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', background: '#F3F4F6', padding: '4px 10px', borderRadius: '4px' }}>
                  {analysisResult.severity}
                </span>
              </div>
              
              {/* Key Metrics Row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
                <ResultItem label="Platform" value={analysisResult.platform} />
                <ResultItem label="Status" value={analysisResult.status} />
                <ResultItem label="Confidence" value={`${analysisResult.confidence}%`} />
                <ResultItem label="Verdict" value={analysisResult.verdict} />
              </div>
            </div>

            {/* Collapsible Details Section */}
            <div style={{ borderBottom: '1px solid #E5E7EB' }}>
              <button
                onClick={() => setExpandedSections(prev => ({ ...prev, details: !prev.details }))}
                style={{
                  width: '100%',
                  padding: '16px 24px',
                  background: '#FFFFFF',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  fontFamily: 'Space Mono, monospace',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#374151',
                }}
              >
                <span>Detailed Information</span>
                <ChevronDown size={16} style={{ transform: expandedSections.details ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>
              {expandedSections.details && (
                <div style={{ padding: '0 24px 24px 24px', display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                  <ResultItem label="Is Intimate" value={analysisResult.is_intimate ? 'True' : 'False'} />
                  <ResultItem label="Is Minor" value={analysisResult.is_minor ? 'True' : 'False'} />
                  <ResultItem label="Legal Sections" value={analysisResult.legal_sections.toString()} />
                  <ResultItem label="File Hash" value={analysisResult.file_hash.substring(0, 16) + '...'} />
                  <ResultItem label="Content URL" value={analysisResult.content_url} />
                  <ResultItem label="Archived URL" value={analysisResult.archived_url} />
                  {analysisResult.pdf_hash && <ResultItem label="PDF Hash" value={analysisResult.pdf_hash.substring(0, 16) + '...'} />}
                  <ResultItem label="Audit Trail" value={analysisResult.audit_trail} />
                </div>
              )}
            </div>

            {/* Collapsible Evidence Section */}
            <div style={{ borderBottom: '1px solid #E5E7EB' }}>
              <button
                onClick={() => setExpandedSections(prev => ({ ...prev, evidence: !prev.evidence }))}
                style={{
                  width: '100%',
                  padding: '16px 24px',
                  background: '#FFFFFF',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  fontFamily: 'Space Mono, monospace',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#374151',
                }}
              >
                <span>Evidence & Documents</span>
                <ChevronDown size={16} style={{ transform: expandedSections.evidence ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>
              {expandedSections.evidence && (
                <div style={{ padding: '0 24px 24px 24px' }}>
                  {/* Tabs */}
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1px solid #E5E7EB', paddingBottom: '12px' }}>
                    <button
                      onClick={() => setActiveTab('complaint')}
                      style={{
                        padding: '8px 16px',
                        background: activeTab === 'complaint' ? '#FF3B00' : '#F9FAFB',
                        border: activeTab === 'complaint' ? '1px solid #DC2626' : '1px solid #E5E7EB',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: activeTab === 'complaint' ? 'white' : '#6B7280',
                        cursor: 'pointer',
                        fontFamily: 'IBM Plex Mono, monospace',
                        fontWeight: 600,
                      }}
                    >
                      Complaint Letter
                    </button>
                    {analysisResult.dmca_notice && (
                      <button
                        onClick={() => setActiveTab('dmca')}
                        style={{
                          padding: '8px 16px',
                          background: activeTab === 'dmca' ? '#FF3B00' : '#F9FAFB',
                          border: activeTab === 'dmca' ? '1px solid #DC2626' : '1px solid #E5E7EB',
                          borderRadius: '6px',
                          fontSize: '12px',
                          color: activeTab === 'dmca' ? 'white' : '#6B7280',
                          cursor: 'pointer',
                          fontFamily: 'IBM Plex Mono, monospace',
                          fontWeight: 600,
                        }}
                      >
                        DMCA Notice
                      </button>
                    )}
                  </div>

                  {/* Tab Content */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {activeTab === 'complaint' ? (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <h4 style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', margin: 0 }}>
                            COMPLAINT LETTER
                          </h4>
                          <button
                            onClick={copyComplaintLetter}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '6px 12px',
                              background: '#FFFFFF',
                              border: '1px solid #E5E7EB',
                              borderRadius: '4px',
                              fontSize: '11px',
                              color: '#6B7280',
                              cursor: 'pointer',
                              fontFamily: 'IBM Plex Mono, monospace',
                              fontWeight: 600,
                            }}
                          >
                            {copiedToClipboard ? <Check size={12} /> : <Copy size={12} />}
                            {copiedToClipboard ? 'COPIED!' : 'COPY'}
                          </button>
                        </div>
                        <textarea
                          readOnly
                          value={analysisResult.complaint_letter}
                          style={{
                            width: '100%',
                            minHeight: '150px',
                            padding: '12px',
                            background: '#F9FAFB',
                            border: '1px solid #E5E7EB',
                            borderRadius: '6px',
                            fontSize: '12px',
                            color: '#374151',
                            fontFamily: 'IBM Plex Mono, monospace',
                            lineHeight: '1.5',
                            resize: 'vertical',
                          }}
                        />
                      </>
                    ) : (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <h4 style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', margin: 0 }}>
                            DMCA TAKEDOWN NOTICE
                          </h4>
                          <button
                            onClick={() => {
                              if (analysisResult.dmca_notice) {
                                navigator.clipboard.writeText(analysisResult.dmca_notice);
                                setCopiedDmca(true);
                                setTimeout(() => setCopiedDmca(false), 2000);
                              }
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '6px 12px',
                              background: '#FFFFFF',
                              border: '1px solid #E5E7EB',
                              borderRadius: '4px',
                              fontSize: '11px',
                              color: '#6B7280',
                              cursor: 'pointer',
                              fontFamily: 'IBM Plex Mono, monospace',
                              fontWeight: 600,
                            }}
                          >
                            {copiedDmca ? <Check size={12} /> : <Copy size={12} />}
                            {copiedDmca ? 'COPIED!' : 'COPY'}
                          </button>
                        </div>
                        <textarea
                          readOnly
                          value={analysisResult.dmca_notice}
                          style={{
                            width: '100%',
                            minHeight: '150px',
                            padding: '12px',
                            background: '#F9FAFB',
                            border: '1px solid #E5E7EB',
                            borderRadius: '6px',
                            fontSize: '12px',
                            color: '#374151',
                            fontFamily: 'IBM Plex Mono, monospace',
                            lineHeight: '1.5',
                            resize: 'vertical',
                          }}
                        />
                      </>
                    )}

                    {/* Action Buttons */}
                    <div style={{ display: 'grid', gap: '8px', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                      <a
                        href={analysisResult.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '10px 16px',
                          background: '#00C896',
                          border: '1px solid #059669',
                          borderRadius: '6px',
                          color: 'white',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          fontFamily: 'Space Mono, monospace',
                          textDecoration: 'none',
                        }}
                      >
                        <Download size={14} /> Download PDF
                      </a>
                      <a
                        href={analysisResult.report_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '10px 16px',
                          background: '#FF3B00',
                          border: '1px solid #DC2626',
                          borderRadius: '6px',
                          color: 'white',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          fontFamily: 'Space Mono, monospace',
                          textDecoration: 'none',
                        }}
                      >
                        <ExternalLink size={14} /> File Complaint
                      </a>
                      <a
                        href={analysisResult.help_center}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '10px 16px',
                          background: '#FFFFFF',
                          border: '1px solid #E5E7EB',
                          borderRadius: '6px',
                          color: '#6B7280',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          fontFamily: 'Space Mono, monospace',
                          textDecoration: 'none',
                        }}
                      >
                        <ExternalLink size={14} /> Help Center
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Audit Actions */}
            {analysisResult.audit_actions && analysisResult.audit_actions.length > 0 && (
              <div style={{ padding: '16px 24px', background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                <h4 style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', marginBottom: '8px' }}>
                  AUDIT ACTIONS
                </h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {analysisResult.audit_actions.map((action, i) => (
                    <span key={i} style={{ fontSize: '10px', color: '#374151', fontFamily: 'IBM Plex Mono, monospace', padding: '4px 8px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '4px' }}>
                      {i + 1}. {action}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* StopNCII Section */}
            {analysisResult.stopncii_submission && analysisResult.stopncii_submission.error === undefined && (
              <div style={{ padding: '16px 24px', background: '#FEF3C7', display: 'flex', alignItems: 'center', gap: '12px', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Shield size={16} color="#D97706" />
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#92400E', fontFamily: 'Space Mono, monospace' }}>
                      STOPNCII HASH SUBMITTED
                    </div>
                    <div style={{ fontSize: '10px', color: '#92400E', fontFamily: 'IBM Plex Mono, monospace' }}>
                      {analysisResult.stopncii_submission.image_hash.substring(0, 12)}…
                    </div>
                  </div>
                </div>
                <a
                  href={analysisResult.stopncii_submission.stopncii_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    padding: '6px 12px',
                    background: '#FFFFFF',
                    border: '1px solid #D97706',
                    borderRadius: '4px',
                    fontSize: '11px',
                    color: '#D97706',
                    cursor: 'pointer',
                    fontFamily: 'IBM Plex Mono, monospace',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  View Details
                </a>
              </div>
            )}
          </div>
        )}

        {/* MAIN LAYOUT */}
        <div style={{ display: 'grid', gap: '24px', gridTemplateColumns: showMemory ? '1fr 320px' : '1fr' }}>
          
          {/* CHAT PANEL */}
          <div style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '12px', overflow: 'hidden', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 280px)', minHeight: '600px' }}>
            
            {/* Chat Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', background: '#F9FAFB', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: '#FFE600', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Bot size={20} color="#000" />
                </div>
                <div>
                  <div style={{ fontSize: '16px', fontWeight: 700, fontFamily: 'Space Mono, monospace', color: '#1F2937' }}>DeepGuard AI Agent</div>
                  <div style={{ fontSize: '12px', color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace' }}>
                    Session: <span style={{ color: '#FF3B00' }}>{sessionId.substring(0, 16)}…</span>
                    {activeCase && <span style={{ marginLeft: '8px', color: '#00C896' }}>· Case #{activeCase.id.substring(0, 8)}</span>}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {[
                  { icon: <Shield size={12} />, label: 'ReAct', color: '#00C896' },
                  { icon: <Database size={12} />, label: 'Memory', color: '#A855F7' },
                  { icon: <Zap size={12} />, label: 'Auto', color: '#FFE600' },
                ].map((s, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '4px', background: '#FFFFFF', border: '1px solid #E5E7EB', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', color: s.color, fontFamily: 'IBM Plex Mono, monospace', fontWeight: 700 }}>
                    {s.icon} {s.label}
                  </div>
                ))}
                <button
                  onClick={() => { setShowMemory(p => !p); refreshMemory(); }}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', background: showMemory ? '#FF3B00' : '#FFFFFF', border: showMemory ? '1px solid #DC2626' : '1px solid #E5E7EB', padding: '6px 12px', borderRadius: '6px', fontSize: '11px', color: showMemory ? '#FFFFFF' : '#6B7280', fontFamily: 'IBM Plex Mono, monospace', cursor: 'pointer', fontWeight: 700, transition: 'all 0.15s' }}
                >
                  <Eye size={12} /> MEMORY
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px', background: '#FFFFFF' }}>
              {messages.length === 0 && !loading && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center', gap: '24px', padding: '40px' }}>
                  <div style={{ width: '80px', height: '80px', borderRadius: '16px', background: 'linear-gradient(135deg,#FF3B00,#DC2626)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 30px rgba(255,59,0,0.25)' }}>
                    <Bot size={40} color="white" />
                  </div>
                  <div>
                    <p style={{ fontSize: '22px', fontWeight: 700, margin: '0 0 12px', fontFamily: 'Space Mono, monospace', color: '#1F2937' }}>Autonomous Agent Ready</p>
                    <p style={{ fontSize: '15px', color: '#6B7280', margin: 0, maxWidth: '500px', lineHeight: '1.7', fontFamily: 'Space Grotesk, sans-serif' }}>
                      Click <strong style={{ color: '#FF3B00' }}>Start Analysis</strong> — the agent will autonomously search semantic memory, apply legal sections, generate evidence, draft a complaint, then pause for your final approval.
                    </p>
                  </div>
                  <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px 24px', maxWidth: '480px', width: '100%' }}>
                    {[
                      '01 · Search semantic memory for case data',
                      '02 · Apply IT Act sections → write to memory → verify',
                      '03 · Archive URL → write back → verify',
                      '04 · Generate evidence PDF → write URL → verify',
                      '05 · Draft DMCA complaint → write → verify',
                      '06 · Final verification of all fields',
                      '07 · ⚠️ HITL approval gate before escalation',
                    ].map((step, i) => (
                      <p key={i} style={{ fontSize: '12px', color: i === 6 ? '#DC2626' : '#6B7280', fontFamily: 'IBM Plex Mono, monospace', margin: '6px 0', fontWeight: i === 6 ? 700 : 400 }}>{step}</p>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, i) => <Bubble key={i} msg={m} />)}
              {loading && <ThinkingDots />}
              <div ref={bottomRef} />
            </div>

            {/* HITL Panel */}
            {isWaitingForApproval && !loading && (
              <div style={{ padding: '20px 24px', background: '#FEF2F2', borderTop: '1px solid #DC2626' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Shield size={20} color="white" />
                  </div>
                  <div>
                    <p style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 700, color: '#DC2626', fontFamily: 'Space Mono, monospace', letterSpacing: '0.05em' }}>HUMAN AUTHORIZATION REQUIRED</p>
                    <p style={{ margin: 0, fontSize: '13px', color: '#7F1D1D', fontFamily: 'IBM Plex Mono, monospace', lineHeight: '1.6' }}>
                      The agent has completed all preparatory steps and is ready to file a formal legal complaint. Review the draft above — this action is irreversible.
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button onClick={() => handleApproval(true)} style={{ flex: 1, padding: '16px 24px', borderRadius: '8px', background: '#00C896', border: '1px solid #059669', color: 'white', fontWeight: 700, fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', fontFamily: 'Space Mono, monospace', transition: 'all 0.2s' }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 8px 20px rgba(0,200,150,0.3)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = 'none'; }}>
                    <CheckCircle size={18} /> AUTHORIZE & PROCEED
                  </button>
                  <button onClick={() => handleApproval(false)} style={{ flex: 1, padding: '16px 24px', borderRadius: '8px', background: '#DC2626', border: '1px solid #B91C1C', color: 'white', fontWeight: 700, fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', fontFamily: 'Space Mono, monospace', transition: 'all 0.2s' }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 8px 20px rgba(220,38,38,0.3)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = 'none'; }}>
                    <XCircle size={18} /> REJECT — CANCEL
                  </button>
                </div>
              </div>
            )}

            {/* Action Bar */}
            {!isWaitingForApproval && (
              <div style={{ padding: '20px 24px', borderTop: '1px solid #E5E7EB', background: '#F9FAFB', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <input
                    ref={inputRef}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={handleChatKeyDown}
                    placeholder="Ask the agent anything — e.g. 'What legal sections apply?' or 'Show me case details'..."
                    disabled={loading}
                    style={{
                      flex: 1, background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '8px',
                      padding: '14px 18px', color: '#1F2937', fontSize: '14px', outline: 'none',
                      fontFamily: 'IBM Plex Mono, monospace', transition: 'border 0.2s',
                    }}
                    onFocus={(e) => { e.currentTarget.style.borderColor = '#FF3B00'; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = '#E5E7EB'; }}
                  />
                  <button
                    onClick={sendChat}
                    disabled={loading || !chatInput.trim()}
                    style={{
                      padding: '14px 18px', borderRadius: '8px',
                      background: chatInput.trim() && !loading ? '#FF3B00' : '#F3F4F6',
                      border: chatInput.trim() && !loading ? '1px solid #DC2626' : '1px solid #E5E7EB',
                      color: chatInput.trim() && !loading ? 'white' : '#9CA3AF',
                      cursor: chatInput.trim() && !loading ? 'pointer' : 'not-allowed',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'all 0.2s',
                    }}
                  >
                    <Send size={18} />
                  </button>
                </div>
                <button
                  onClick={runAutonomous}
                  disabled={loading}
                  style={{ width: '100%', padding: '14px 24px', borderRadius: '8px', background: loading ? '#F3F4F6' : '#FF3B00', border: loading ? '1px solid #E5E7EB' : '1px solid #DC2626', color: loading ? '#9CA3AF' : 'white', fontWeight: 700, fontSize: '14px', cursor: loading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', fontFamily: 'Space Mono, monospace', transition: 'all 0.2s', boxShadow: loading ? 'none' : '0 4px 14px rgba(255,59,0,0.25)' }}
                  onMouseEnter={(e) => { if (!loading) { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 8px 24px rgba(255,59,0,0.35)'; } }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = loading ? 'none' : '0 4px 14px rgba(255,59,0,0.25)'; }}
                >
                  {loading ? (
                    <><span style={{ width: '14px', height: '14px', borderRadius: '50%', border: '2px solid #E5E7EB', borderTopColor: '#FF3B00', animation: 'spin 0.8s linear infinite', display: 'block' }} /> AGENT RUNNING...</>
                  ) : (
                    <>{hasRun ? <RotateCw size={18} /> : <Zap size={18} />} {hasRun ? 'RE-RUN AUTONOMOUS ANALYSIS' : 'START AUTONOMOUS ANALYSIS'}</>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* MEMORY SIDEBAR */}
          {showMemory && (
            <div style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '12px', overflow: 'hidden', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 280px)', minHeight: '600px' }}>
              <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', background: '#F9FAFB', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Database size={18} color="#A855F7" />
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#1F2937', fontFamily: 'Space Mono, monospace' }}>SEMANTIC MEMORY</span>
                </div>
                <span style={{ fontSize: '11px', color: '#6B7280', fontFamily: 'IBM Plex Mono, monospace', background: '#F3F4F6', padding: '4px 10px', borderRadius: '4px' }}>{memoryCases.length} case(s)</span>
              </div>
              <div style={{ padding: '20px', flex: 1, overflowY: 'auto' }}>
                <MemoryPanel cases={memoryCases} />
              </div>
              <div style={{ padding: '16px 20px', borderTop: '1px solid #E5E7EB', background: '#F9FAFB' }}>
                <button onClick={refreshMemory} style={{ width: '100%', padding: '12px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '8px', color: '#6B7280', fontSize: '12px', cursor: 'pointer', fontFamily: 'IBM Plex Mono, monospace', fontWeight: 700, transition: 'all 0.15s' }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#FF3B00'; (e.currentTarget as HTMLButtonElement).style.color = '#FF3B00'; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#E5E7EB'; (e.currentTarget as HTMLButtonElement).style.color = '#6B7280'; }}>
                  ↻ REFRESH MEMORY
                </button>
              </div>
            </div>
          )}
        </div>

        <style>{`
          @keyframes agentBounce { 0%,80%,100%{transform:translateY(0);opacity:0.4} 40%{transform:translateY(-7px);opacity:1} }
          @keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
          @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        `}</style>
      </div>
    </div>
  );
}
