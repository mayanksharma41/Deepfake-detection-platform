DEV 3 — Privacy Guardian Middleware + Frontend API Setup

2:00 — app/middleware/privacy_guardian.py:
       FastAPI middleware that runs on EVERY request:
       → Check if route requires consent validation
       → For data-writing routes: verify consent_given in case state
       → Log all data access to audit table
       → Redact PII from logs (phone → last 4 digits only)
       → If consent not given: return 403 with clear message

2:45 — Consent validation dependency:
       get_consent_verified(case_id, db) → bool
       Used as FastAPI Depends() on protected routes

3:00 — Audit log table + logging:
       Every agent action logged:
       { timestamp, user_id, action, resource, outcome }
       No raw file content ever logged

3:30 — Frontend API client setup:
       Create frontend/src/api/client.ts:
       → Base URL from env: VITE_API_BASE_URL
       → Axios/fetch wrapper with JWT auto-attach
       → Error handler (401 → logout, 403 → show consent gate)
       → Response type definitions matching backend schemas

4:00 — Replace AuthContext mock with real API calls:
       → sendOtp() → POST /auth/send-otp
       → verifyOtp() → POST /auth/verify-otp
       → getMe() → GET /auth/me
       → updateProfile() → PATCH /auth/me
       → guestToken() → POST /auth/guest-token
       Store JWT in localStorage as before

4:45 — Replace CaseContext mock with real API calls:
       → createCase() → POST /cases
       → getCases() → GET /cases
       → getCase(id) → GET /cases/{id}
       → updateCase() → PATCH /cases/{id}

5:15 — Human-in-Loop UI panels (React components):
       ConsentGate.tsx — Step 1 interrupt panel
       DetectionReview.tsx — Step 2 interrupt panel
       LegalApproval.tsx — Step 3 interrupt panel
       EscalationChoice.tsx — Step 4 interrupt panel
       Each panel: shows data, Yes/No buttons, calls /workflow/{id}/resume

5:45 — Workflow state polling:
       useWorkflowState(case_id) hook:
       → Polls GET /workflow/{case_id}/state every 3s
       → When awaiting_interrupt !== null → show correct panel
       → When running → show progress indicator
       → When done → navigate to next step

6:00 — ✅ CHECKPOINT: Auth wired to frontend + interrupt UI panels built
       Test: login flow works end-to-end on real browser
       Git commit: "feat: privacy guardian + frontend auth wiring"


       ----------------------------------------------------

       DEV 3 — Detection UI Wiring (Hours 6-10)
6:00 — Wire Detect.tsx to real API:
       → File upload → POST /scans/upload
       → Show upload progress bar
       → Start polling GET /scans/{scan_id} every 3s
       → Show "Analyzing..." spinner with estimated time
       → On result: display verdict, confidence, layer scores
       → Display heatmap image from heatmap_url
       → Show "Review Results" button → trigger interrupt resume

7:00 — Wire GuestScan.tsx:
       → GET /auth/guest-token on load
       → Same upload flow as Detect.tsx
       → After result: prompt to create account for evidence PDF

7:30 — Evidence.tsx UI wiring:
       → Show "Archive URL" button → POST /evidence/archive
       → Show archived URL confirmation
       → Show "Generate Evidence PDF" → POST /evidence/pdf
       → Download button links to /evidence/{case_id}/pdf
       → Show DMCA section with generated text

8:30 — Workflow state display:
       → Progress stepper (Step 1-6 of workflow)
       → Current step highlighted based on workflow state
       → Interrupt panels appear as modal overlays

9:30 — Test complete UI flow:
       Login → Create case → Upload → See results → Evidence PDF

10:00 — ✅ CHECKPOINT: Detection + Evidence fully visible in UI
         Git commit: "feat: detection + evidence UI wired"


         ----------------------------------------------------------

         DEV 3 — Legal Chatbot + Notification Agent (Hours 10-14)
10:00 — Legal Chatbot (Gemini direct, NO RAG):

         System prompt (loaded once at startup):
         """
         You are DeepGuard's legal assistant for Indian cybercrime victims.
         You ONLY answer questions about:
         - IT Act 2000 (sections 43, 66C, 66D, 66E, 67, 67A, 67B)
         - DPDP Act 2023 (sections 4, 9)
         - IPC 354C, 509
         - BNS 2023 (relevant sections)
         - How to file FIR on cybercrime.gov.in
         - How to request content takedowns
         - How to find cyber lawyers in India

         Rules:
         - Always empathetic, never alarming
         - If question is outside scope: redirect to relevant authority
         - Cite specific section numbers always
         - If user language is Hindi: respond in Hindi
         - Never give advice that requires a lawyer's judgment
         - Always add: "This is legal information, not legal advice.
           Consult a qualified cyber lawyer for your specific situation."

         Current case context: {case_summary}
         """

10:45 — POST /api/v1/chat/session (create session, link to case)
         POST /api/v1/chat/{session_id}/message:
         → Append user message to history
         → Build prompt: system + history + new message
         → Gemini Flash API call (streaming)
         → Language detection (langdetect)
         → If Hindi detected: add "respond in Hindi" to prompt
         → Save assistant response to chat_messages
         → Return response + detected language

11:30 — SSE streaming endpoint for chat:
         GET /api/v1/chat/{session_id}/stream
         → Server-Sent Events for real-time token streaming
         → Frontend shows typing animation as tokens arrive

12:00 — app/agents/notification_agent.py:
         Brevo email integration:
         → Email templates (Jinja2 HTML):
           Template 1: Case created confirmation
           Template 2: Detection complete (with verdict + heatmap attached)
           Template 3: Evidence PDF ready (PDF attached)
           Template 4: FIR complaint ready (PDF attached)
           Template 5: 24hr follow-up (content still live)

12:45 — POST /api/v1/notify/email (send specific notification)
         Notification Agent runs after approval interrupt:
         → Sends evidence PDF to user email
         → Sends FIR complaint PDF to user email
         → Schedules T+24h follow-up flag in DB

13:15 — Wire Notification Agent into LangGraph:
         [legal approval done] → notification_node
         notification_node → sends emails → updates case status
         → sets notification_sent = true in state
         → case status changes to 'in_progress'

13:45 — Wire chat UI in Legal.tsx:
         → Chat window component
         → Message input + send button
         → SSE streaming for real-time responses
         → Show "Relevant law: IT Act §66E" chips on responses
         → "File FIR Now" button injected into specific responses

14:00 — ✅ CHECKPOINT: Chatbot + notifications working
         Test: chat session → Hindi message → Hindi response
         Test: Brevo email delivered with PDF attached
         Git commit: "feat: legal chatbot + notification agent"


         --------------------------------------------

         DEV 3 — Frontend Polish + Interrupt Flow UI (Hours 14-18)
14:00 — Interrupt panel UX polish:

         Consent Gate (Panel 1):
         ┌──────────────────────────────────────────┐
         │  🔒 Before We Analyze Your Content       │
         │                                          │
         │  DeepGuard will:                        │
         │  ✓ Analyze your file using Gemini AI    │
         │  ✓ Store results for 30 days max        │
         │  ✓ Never share your data without consent│
         │                                          │
         │  Legal basis: DPDP Act 2023             │
         │                                          │
         │  [Decline]          [I Consent — Begin] │
         └──────────────────────────────────────────┘

         Detection Review (Panel 2):
         ┌──────────────────────────────────────────┐
         │  🧠 Analysis Complete                    │
         │  Verdict: DEEPFAKE (87% confidence)     │
         │  [Heatmap image displayed]               │
         │                                          │
         │  Does this match what you experienced?  │
         │  [Not quite — add context]  [Yes, proceed]│
         └──────────────────────────────────────────┘

         Legal Approval (Panel 3):
         ┌──────────────────────────────────────────┐
         │  ⚖️  Applicable Law Found                │
         │  IT Act §66E — Violation of privacy     │
         │  DPDP Act 2023 §9 — Sensitive data      │
         │                                          │
         │  We will include these sections in your │
         │  official complaint. Review and approve: │
         │  [Edit Sections]      [Approve & Continue]│
         └──────────────────────────────────────────┘

         Escalation (Panel 4 — shown if content still live at 24h):
         ┌──────────────────────────────────────────┐
         │  📡 Content Still Live After 24 Hours    │
         │                                          │
         │  Choose next step:                      │
         │  [A] Send formal DMCA notice            │
         │  [B] Connect with cyber lawyer          │
         │  [C] File police complaint (I4C)        │
         └──────────────────────────────────────────┘

15:30 — Loading states and error states for every API call:
         → Skeleton loaders on all data-dependent components
         → Error toast notifications (react-hot-toast or sonner)
         → Retry buttons on failed API calls
         → Offline detection banner

16:30 — Mobile responsiveness check:
         → All interrupt panels mobile-friendly
         → PDF download works on mobile
         → Chat interface usable on mobile

17:15 — Demo flow setup:
         → Seed 1 complete demo case in DB (pre-run all steps)
         → Quick demo: show completed case with all artifacts
         → Evidence PDF downloadable from demo case
         → Chat pre-loaded with 3 relevant Q&A exchanges

18:00 — ✅ CHECKPOINT: UI polished + demo case ready
         Git commit: "feat: interrupt UI polish + demo case seeded"


         ------------------------------------------------------------



         DEV 3 — Frontend Deployment (Hours 21-23)

21:00 — Vercel deployment:
         □ Connect GitHub repo to Vercel
         □ Select frontend/ as root directory
         □ Set environment variables:
             VITE_API_BASE_URL=https://[railway-backend-url]
         □ Deploy

21:30 — Verify Vercel deployment:
         □ Frontend loads correctly
         □ API calls reach backend (check network tab)
         □ Auth flow works end-to-end on production

22:00 — CORS verification:
         □ Backend ALLOWED_ORIGINS updated with Vercel URL
         □ No CORS errors in browser console
         □ Re-deploy backend if CORS update needed

22:30 — Full production end-to-end test:
         □ Login on production Vercel URL
         □ Upload file → detection runs
         □ Evidence PDF downloads
         □ Chat works
         □ Email received

23:00 — ✅ CHECKPOINT: Frontend live, full system working