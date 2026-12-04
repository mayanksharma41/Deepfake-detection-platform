DEV 1 — Auth + Cases + LangGraph Setup

2:00 — Pydantic schemas: auth.py (OTPRequest, OTPVerify, TokenResponse, UserProfile)
2:15 — otp_sessions model + CRUD
2:30 — POST /api/v1/auth/send-otp
       → Generate 6-digit OTP (or return 123456 in demo mode)
       → Store in otp_sessions with 5-min TTL
       → Print to console in demo mode
       → Return: { message: "OTP sent", phone: "..." }

2:45 — POST /api/v1/auth/verify-otp
       → Validate OTP from DB (check expiry, not used)
       → Create or get user record
       → Issue JWT (python-jose)
       → Return: { access_token, user: {...} }

3:00 — POST /api/v1/auth/guest-token
       → Generate UUID token
       → Store with 24h TTL, max_scans=1
       → Return: { guest_token, expires_at }

3:15 — JWT dependency (get_current_user FastAPI dependency)
       Guest token dependency (get_guest_or_user)

3:30 — GET /api/v1/auth/me + PATCH /api/v1/auth/me

3:45 — Test auth flow end-to-end with Bruno/Postman:
       send-otp → verify-otp → get JWT → /me with JWT

4:00 — Pydantic schemas: case.py (CaseCreate, CaseResponse, CaseUpdate)
4:15 — POST /api/v1/cases (create case from triage data)
       → Creates case + initializes case_workflow_state
       → Returns case with workflow state id

4:30 — GET /api/v1/cases (list user's cases)
4:45 — GET /api/v1/cases/{case_id} (with all relations)
5:00 — PATCH /api/v1/cases/{case_id} (update status)

5:15 — LangGraph StateGraph definition:
       → Define CaseState TypedDict
       → Define node stubs (triage, detection, evidence, legal, notify)
       → Define edges with interrupt points
       → Wire to case_workflow_state table for persistence

5:45 — POST /api/v1/workflow/{case_id}/start (kicks off graph)
       GET  /api/v1/workflow/{case_id}/state (current state + interrupt)
       POST /api/v1/workflow/{case_id}/resume (user responds to interrupt)

6:00 — ✅ CHECKPOINT: Full auth + cases + workflow skeleton
       Test: create case → workflow starts → paused at consent interrupt
       Git commit: "feat: auth + cases + langgraph skeleton"

       DEV 1 — Legal Agent (Hours 10-14)
10:00 — app/agents/legal_agent.py

10:15 — IT Act section matcher:
         Input: content_type, is_intimate, verdict, platform
         Logic (hardcoded, not AI):
         ┌────────────────────────────────────────────────────┐
         │ is_intimate=True + deepfake → §66E, §67A, DPDP §9 │
         │ is_intimate=False + deepfake → §66C, §66D, §43    │
         │ audio deepfake → §66C (impersonation)             │
         │ any + minor involved → POCSO + NCPCR route        │
         │ platform non-compliant → IT Rules 2021 §4         │
         └────────────────────────────────────────────────────┘
         Returns: { sections: [], descriptions: [], severity: 'high'|'medium' }

11:00 — Legal narrative generator (Gemini Flash):
         Prompt: "You are a legal assistant for Indian cybercrime victims.
         Given: case details, detection result, applicable sections.
         Generate: concise legal complaint narrative (300 words max).
         Format: formal, third-person, include all section numbers.
         Language: {user.language}"
         → Store narrative in case state

11:30 — POST /api/v1/legal/sections (get applicable sections)
         POST /api/v1/legal/narrative (generate legal narrative)
         GET  /api/v1/legal/laws (static law reference data)
         GET  /api/v1/legal/ngos (static NGO directory)

12:00 — Wire Legal Agent into LangGraph:
         evidence_node done → legal_node
         legal_node → sets legal_sections + narrative
         → triggers legal approval interrupt (#3)
         → after approval → notification_node

12:30 — Legal approval interrupt response handling:
         User reviews: "IT Act §66E applies to your case.
         We will include this in your complaint. Approve?"
         → Yes: proceed to notification
         → No: user can edit sections, re-approve
         → Modified sections saved back to state

13:00 — GET /api/v1/legal/cyber-cells?state= (static JSON)
         Pre-seeded cyber_cells table with all 28 states
         → Returns nearest cyber police station address + phone

13:30 — Wire legal sections into evidence PDF:
         Evidence Agent re-generates PDF after legal approval
         with final applicable sections included

14:00 — ✅ CHECKPOINT: Legal agent fully wired in flow
         Test: case reaches legal agent → sections matched →
         approval interrupt → user approves → flow continues
         Git commit: "feat: legal agent + section matching"




         ------------------------\
         DEV 1 — Full Graph Integration + Error Handling (Hours 14-18)
14:00 — Pull all branches, integrate everything

14:30 — End-to-end LangGraph flow test:
         Scenario: Priya's Demo Flow
         1. Guest scan → upload deepfake video
         2. Consent gate ✋ → Priya approves
         3. Detection runs → 87% deepfake verdict
         4. Review interrupt ✋ → Priya confirms
         5. Evidence agent → archives URL → generates PDF
         6. Legal agent → matches §66E, §67A
         7. Legal approval interrupt ✋ → Priya approves
         8. Notification agent → sends email with PDF
         9. FIR complaint generated → PDF downloads
         10. Legal chatbot → "How do I file FIR?" → gets Hindi answer
         Target: complete flow in under 3 minutes demo time

15:30 — Global exception handler:
         → All 500 errors caught + logged
         → User-friendly error messages (not stack traces)
         → Sentry integration (one line setup)

16:00 — Rate limiting:
         → OTP: max 3 per phone per 15 minutes
         → File upload: max 5 per user per hour
         → Chat: max 20 messages per session

16:30 — Input validation hardening:
         → File type: strict MIME check (not just extension)
         → File size: 200MB hard limit
         → Phone: +91 format validation
         → All string inputs: length limits + sanitization

17:00 — Concurrent request safety:
         → Case workflow: only one active workflow per case
         → Detection: prevent duplicate scans of same file hash
         → Check hash before running analysis (de-duplication)

17:30 — Performance check:
         → Detection endpoint: target <60s total
         → PDF generation: target <10s
         → Chat response: target <5s first token

18:00 — ✅ CHECKPOINT: Full end-to-end flow working
         All 4 interrupt points tested
         Git commit: "integration: full workflow E2E working"



         ------------------------------------------------------

         DEV 1 — Backend Deployment (Hours 21-23)

21:00 — Railway.app deployment:
         □ Connect GitHub repo to Railway
         □ Select backend/ as root directory
         □ Set all environment variables in Railway dashboard:
             DATABASE_URL (NeonDB)
             GEMINI_API_KEY
             BREVO_API_KEY
             SECRET_KEY
             DEMO_OTP=123456
             APP_ENV=production
             ALLOWED_ORIGINS=https://[vercel-url]
         □ Railway detects Dockerfile automatically
         □ Click Deploy

21:30 — Wait for deployment + verify:
         □ /health returns 200
         □ /docs loads
         □ /api/v1/auth/send-otp responds

21:45 — Run Alembic migrations on production:
         railway run alembic upgrade head
         OR: connect to Railway shell and run manually

22:00 — Seed production data:
         □ python scripts/seed_db.py (NGOs, lawyers, cyber cells, platform guides)
         □ Create 1 demo user account
         □ Run 1 complete demo case through production system

22:30 — Production smoke test (all critical paths):
         □ Auth flow works on production URL
         □ File upload + detection works
         □ PDF generates and downloads
         □ Email delivered via Brevo
         □ Chat responds correctly

23:00 — ✅ CHECKPOINT: Backend live on production