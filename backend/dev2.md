DEV 2 — Backup + Documentation (Hours 21-23)

21:00 — README.md update:
         □ Setup instructions (dev + production)
         □ API documentation link (/docs)
         □ Architecture overview
         □ Feature list (honest — what works vs planned)
         □ Tech stack table
         □ Team + hackathon context

22:00 — Submission document:
         □ Project description
         □ Problem statement
         □ Solution architecture
         □ Features built (with screenshots)
         □ Tech stack
         □ Live URLs (frontend + backend)
         □ Demo video link

22:30 — Contingency: if Railway fails
         → Deploy to Render.com (same Docker setup)
         → If Render fails → ngrok tunnel to local machine

23:00 — ✅ CHECKPOINT: All documentation complete
DEV 2 — Evidence Agent (Hours 6-10)
6:00 — app/agents/evidence_agent.py

6:15 — Wayback Machine integration:
       POST to https://web.archive.org/save/{url}
       → httpx async call with 30s timeout
       → Extract archived URL from Location header
       → Fallback: construct URL manually if header missing
       → Store archived_url in cases table

6:45 — Evidence PDF template (Jinja2 HTML):
       templates/evidence_report.html:
       ┌─────────────────────────────────────┐
       │  DEEPGUARD AI — EVIDENCE REPORT     │
       │  Case ID: {case_id}                 │
       │  Generated: {timestamp}             │
       ├─────────────────────────────────────┤
       │  DETECTION RESULT                   │
       │  Verdict: DEEPFAKE (87% confidence) │
       │  Layer 1 — Face Inconsistency: 91%  │
       │  Layer 2 — GAN Fingerprint: 82%     │
       │  Layer 3 — Temporal Analysis: 88%   │
       │  Layer 4 — Metadata Forensics: 76%  │
       ├─────────────────────────────────────┤
       │  [HEATMAP IMAGE]                    │
       ├─────────────────────────────────────┤
       │  FILE INTEGRITY                     │
       │  SHA-256: {file_hash}               │
       │  Archived: {archived_url}           │
       │  Archived At: {timestamp}           │
       ├─────────────────────────────────────┤
       │  APPLICABLE LAW                     │
       │  IT Act 2000 §66E — Privacy         │
       │  DPDP Act 2023 §4 — Processing      │
       ├─────────────────────────────────────┤
       │  VICTIM STATEMENT TEMPLATE          │
       │  [auto-filled from case data]       │
       └─────────────────────────────────────┘

7:45 — WeasyPrint PDF generation:
       → Render Jinja2 template with case data
       → Convert HTML → PDF (WeasyPrint)
       → Save to /pdfs/{case_id}/evidence.pdf
       → Compute SHA-256 of PDF itself
       → Store pdf_url in evidence_packages table

8:30 — POST /api/v1/evidence/archive (URL archiving)
       POST /api/v1/evidence/pdf (generate PDF)
       GET  /api/v1/evidence/{case_id}/pdf (download)

9:00 — DMCA notice generation:
       Jinja2 template for DMCA takedown notice:
       → Auto-fill: platform, content URL, victim info,
         file hash, archived URL, legal basis
       → Save as text in evidence_packages.dmca_text

9:30 — Wire Evidence Agent into LangGraph:
       [review interrupt done] → evidence_node
       evidence_node → archives URL → generates PDF → legal_node

10:00 — ✅ CHECKPOINT: Full evidence pipeline
        Test: upload file → detect → archive URL → PDF downloads
        Git commit: "feat: evidence agent + PDF generation"
DEV 2 — Dashboard + Case Page Wiring (Hours 14-18)
14:00 — Wire Dashboard.tsx to real APIs:
         → GET /cases → display case list
         → Case status badges (open/in_progress/resolved)
         → Statistics: total cases, verdicts distribution
         → GET /admin/stats for platform-wide stats

15:00 — Wire CasePage.tsx:
         → Full case details from GET /cases/{id}
         → Scan result with all scores
         → Evidence section: archived URL, PDF download
         → Takedown status tracker
         → FIR complaint status

15:45 — GET /api/v1/admin/stats endpoint:
         Returns: { total_cases, deepfakes_detected,
                   evidence_pdfs_generated, firs_generated,
                   platform_breakdown, verdict_distribution }
         Dashboard shows these as charts (Recharts, already in frontend)

16:30 — Wire Takedown.tsx:
         → POST /api/v1/takedowns (log takedown submission)
         → PATCH /api/v1/takedowns/{id} (update status)
         → GET /api/v1/takedowns/guides/{platform} (static JSON guides)
         Platform guides as static JSON for: youtube, instagram,
         facebook, twitter, telegram, pornhub, whatsapp

17:15 — Static data seeding:
         → seed_ngos.py: 10 real Indian NGOs with contact info
         → seed_lawyers.py: 5 cyber lawyer profiles
         → seed_platforms.py: takedown guide JSON for 7 platforms
         → seed_cyber_cells.py: all 28 states

18:00 — ✅ CHECKPOINT: Dashboard fully wired
         Git commit: "feat: dashboard + case page wired"
DEV 2 — End-to-End Test Suite (Hours 18-21)
18:00 — Manual test script (Postman collection export):
         Test 1: Full authenticated user flow
         Test 2: Guest scan flow
         Test 3: Detection with known deepfake image
         Test 4: Evidence PDF generation + download
         Test 5: FIR complaint generation
         Test 6: Legal chatbot (English + Hindi)
         Test 7: Workflow interrupt + resume at each checkpoint
         Test 8: Brevo email received with PDF attached
         Test 9: Error handling (wrong file type, too large, etc.)
         Test 10: Rate limiting (3 OTPs in 15 min = 4th rejected)

19:30 — Bug fix session:
         Fix any critical failures from test suite
         Priority: anything that breaks the demo flow

20:30 — Performance tuning:
         → Confirm Gemini detection <60s for typical image
         → Confirm PDF generation <10s
         → Confirm chat response <5s

21:00 — ✅ CHECKPOINT: Test suite complete, critical bugs fixed
         Git commit: "test: manual test suite + bug fixes"
DEV 2 — FIR Complaint Generator (Hours 10-14)
10:00 — app/services/fir_service.py

10:15 — FIR complaint data builder:
         Input: case_id (pulls all related data)
         Output structured FIR data:
         {
           complainant_name, phone, state,
           incident_description,
           applicable_sections: ['66E', '67'],
           evidence_references: [sha256, archived_url, pdf_url],
           cyber_cell: { address, phone },
           platform_details: { name, content_url },
           submission_instructions: [step-by-step]
         }

11:00 — FIR PDF template (Jinja2):
         Bilingual (English primary):
         ┌────────────────────────────────────────┐
         │  CYBERCRIME COMPLAINT                  │
         │  (As per IT Act 2000 and DPDP 2023)    │
         ├────────────────────────────────────────┤
         │  Complainant Details: [auto-filled]    │
         │  Incident Description: [generated]     │
         │  Applicable Sections: [matched]        │
         │  Evidence Reference: SHA-256 [hash]    │
         │  Evidence PDF: [url]                   │
         │  Archived Proof: [wayback url]         │
         ├────────────────────────────────────────┤
         │  NEAREST CYBER CELL                    │
         │  [state-based lookup]                  │
         ├────────────────────────────────────────┤
         │  HOW TO SUBMIT THIS COMPLAINT          │
         │  Step 1: Visit cybercrime.gov.in       │
         │  Step 2: Click "File a Complaint"      │
         │  Step 3: Select "Women/Child"          │
         │  [annotated steps with screenshots]    │
         └────────────────────────────────────────┘

12:00 — POST /api/v1/fir/generate (build + save complaint)
         GET  /api/v1/fir/{case_id} (retrieve complaint)
         GET  /api/v1/fir/{case_id}/pdf (download complaint PDF)
         GET  /api/v1/fir/cyber-cells?state= (nearest cell)
         PATCH /api/v1/fir/{case_id} (add reference number after submission)

13:00 — Seed cyber_cells table:
         All 28 state cyber cells + union territories
         Data: state, city, address, phone, email, hours

13:30 — Test FIR generation:
         Create case → run detection → FIR generates with all data
         PDF downloads with complaint filled

14:00 — ✅ CHECKPOINT: FIR generator working
         Git commit: "feat: fir complaint generator"