# DeepGuard AI — Project Flow

## Core Purpose

**DeepGuard AI is an end-to-end platform that helps victims of deepfake content in India DETECT, DOCUMENT, and DESTROY non-consensual deepfake material.** It combines AI-powered media analysis, automated legal section matching, evidence report generation, platform-specific takedown guides, and an AI agent with human-in-the-loop escalation — all in one place.

Think of it as a **digital self-defence toolkit** for someone who discovers their face has been put into a fake video and posted online. Instead of being lost and helpless, they get a guided path from "I found a deepfake of myself" → "Here's the proof it's fake" → "Here are the laws that protect you" → "Here's how to get it taken down."

---

## Example Walkthrough

**Scenario:** Priya, a 24-year-old college student, discovers an intimate deepfake video of herself circulating on Instagram.

### Step 1 — Quick Guest Scan (No Signup Required)

Priya visits DeepGuard and lands on the **Home** page (`/`). She clicks "Scan Now" and is taken to the **Guest Scan** page (`/scan`). She uploads the suspicious video. The system gives her a **guest token** (valid for 1 scan, 24 hours) and runs the deepfake detection pipeline:

- **Face Inconsistency Analysis** — detects jawline/hairline/eye artifacts
- **GAN Fingerprint Detection** — identifies AI-generated patterns
- **Temporal Flickering Analysis** — checks lighting inconsistencies across frames
- **Metadata Forensics** — flags stripped or suspicious metadata

**Result:** `DEEPFAKE — 94.7% confidence`. Priya now knows the video is fake.

### Step 2 — Onboarding & Authentication

To take real action, Priya clicks to sign up. She goes to the **Auth** page (`/auth`), enters her phone number, and receives an OTP (demo OTP: `123456`). After verification, she gets a JWT access token and becomes a registered user.

### Step 3 — Create a Case

Priya goes to the **Detect** page (`/detect`) and uploads the media again — this time as a logged-in user. She fills in case details:

- **Platform:** Instagram
- **Content URL:** `https://instagram.com/reel/xyz`
- **Is intimate content:** Yes
- **Involves a minor:** No

A **Case** record is created in the database with status `open`. This case tracks everything from here on.

### Step 4 — Automated Workflow (LangGraph State Machine)

When the case is created, the backend triggers a **LangGraph workflow** — a directed state machine that processes the case through 5 nodes in sequence:

```
triage → detection → evidence → legal → notify
```

| Node | What Happens |
|------|-------------|
| **triage** | Classifies the case, sets status to `triaged` |
| **detection** | Runs deepfake analysis on the uploaded media, sets status to `detection_complete` |
| **evidence** | Collects forensic evidence (heatmaps, frame analysis), generates a PDF report, sets `evidence_collected = true` |
| **legal** | Calls `match_sections()` to determine applicable Indian laws based on case properties (intimate? minor? platform?), sets `legal_reviewed = true` |
| **notify** | Sends notification to the user, sets status to `notification_sent` |

For Priya's case, the **legal node** matches these sections:
- **IT Act 66E** — Violation of privacy (up to 3 years + ₹2L fine)
- **IT Act 67A** — Sexually explicit material (up to 5 years + ₹10L fine)
- **DPDP Act Section 9** — Personal data protection violation
- **IT Rules 2021 Section 4** — Intermediary due diligence (loss of safe harbour)

### Step 5 — Evidence Report

Priya visits the **Evidence** page (`/evidence`) where she can view and download an auto-generated PDF evidence report containing:

- Deepfake verdict and confidence score
- Frame-by-frame analysis with heatmaps
- Applicable legal sections
- Court-admissible forensic documentation

### Step 6 — AI Agent Chat (Human-in-the-Loop)

Priya opens the **Agent Chat** page (`/agent`) and talks to the ReAct AI agent (powered by Gemini via OpenRouter). The agent has 3 tools:

| Tool | Purpose |
|------|---------|
| `legal_analysis_tool` | Matches Indian cyber laws to case properties |
| `knowledge_base_tool` | Looks up platform-specific takedown policies |
| `escalate_takedown_tool` | **HIGH-STAKES** — Files formal complaint, triggers human approval |

**Conversation flow:**

1. Priya: *"What laws apply to my case?"*
   → Agent calls `legal_analysis_tool(is_intimate=True, is_minor=False, platform="instagram")`
   → Returns applicable sections (66E, 67A, DPDP-9, IT-Rules-4)

2. Priya: *"How do I take this down from Instagram?"*
   → Agent calls `knowledge_base_tool(query="instagram")`
   → Returns Instagram's deepfake reporting policy + escalation path

3. Priya: *"File a complaint against this"*
   → Agent calls `escalate_takedown_tool(platform="instagram", ...)`
   → **⚠️ INTERRUPT** — The system pauses and asks Priya to confirm: *"This is an irreversible legal action. Please confirm to proceed."*
   → Priya sends: `"USER OVERRIDE APPLIED: APPROVED"`
   → Agent proceeds with filing the formal cybercrime complaint

This **human-in-the-loop (HITL)** mechanism ensures no irreversible legal action is taken without explicit user confirmation.

### Step 7 — Platform Takedown Guide

Priya visits the **Takedown** page (`/takedown`) which provides step-by-step removal guides for:

- **YouTube** — Privacy/DMCA forms, 24-72hr response
- **Instagram** — Non-consensual intimacy reporting, 48-72hr response
- **TikTok** — Deepfake-specific reporting, 24-48hr response
- **Google Search** — Outdated content removal, 3-7 days
- **Pornhub** — NCII reporting

Each guide includes direct form links, expected response times, and escalation procedures.

### Step 8 — Legal Resources

The **Legal** page (`/legal`) provides comprehensive information on:

- **IT Act 2000** — Sections 66E, 67, 67A
- **DPDP Act 2023** — Sections 4, 9
- **IPC Section 509** — Insulting modesty
- **DMCA notice generator**
- **Cybercrime helpline: 1930** (24/7)
- **NGO contacts** — Cyber Peace Foundation, Akancha Against Harassment

### Step 9 — Dashboard & Case Tracking

The **Dashboard** page (`/dashboard`) shows Priya all her cases with statuses. She can click into a specific case at `/case/:id` to see full details, workflow progress, and evidence.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                      │
│  Home → GuestScan → Auth → Detect → Evidence →          │
│  Takedown → Legal → Dashboard → CasePage → AgentChat    │
│  (React 18 + TypeScript + TailwindCSS + shadcn/ui)      │
└──────────────────────────┬──────────────────────────────┘
                           │ HTTP (REST API)
                           ▼
┌─────────────────────────────────────────────────────────┐
│                 BACKEND (FastAPI + Python)               │
│                                                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐ │
│  │ /auth    │  │ /cases   │  │ /workflow │  │ /legal │ │
│  │ OTP login│  │ CRUD     │  │ LangGraph │  │ Laws   │ │
│  │ Guest    │  │ cases    │  │ state     │  │ Match  │ │
│  └──────────┘  └──────────┘  └──────────┘  └────────┘ │
│                                                         │
│  ┌──────────┐  ┌──────────────────────────────────────┐ │
│  │ /agent   │  │         AI Agents                    │ │
│  │ Chat     │  │  ReAct Agent (Gemini via OpenRouter) │ │
│  │ endpoint │  │  + legal_analysis_tool               │ │
│  └──────────┘  │  + knowledge_base_tool               │ │
│                │  + escalate_takedown_tool (HITL)     │ │
│                │  Legal Agent (match_sections +        │ │
│                │    generate_legal_narrative)         │ │
│                └──────────────────────────────────────┘ │
│                                                         │
│  ┌──────────────────────────────────────────────────┐   │
│  │  LangGraph Workflow                              │   │
│  │  triage → detection → evidence → legal → notify  │   │
│  └──────────────────────────────────────────────────┘   │
│                                                         │
│  ┌────────────────┐  ┌─────────────┐  ┌──────────────┐  │
│  │ SQLite (async) │  │ JWT Auth    │  │ Rate Limiting │  │
│  │ Users, Cases,  │  │ + Guest     │  │ OTP: 3/15min  │  │
│  │ OTP Sessions   │  │ Tokens      │  │ Upload: 5/hr  │  │
│  └────────────────┘  └─────────────┘  └──────────────┘  │
└─────────────────────────────────────────────────────────┘
```

---

## API Endpoints Summary

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `POST` | `/api/v1/auth/send-otp` | Send OTP to phone (rate-limited 3/15min) |
| `POST` | `/api/v1/auth/verify-otp` | Verify OTP, return JWT token |
| `POST` | `/api/v1/auth/guest-token` | Get guest token (1 scan, 24hr) |
| `GET` | `/api/v1/auth/me` | Get current user profile |
| `POST` | `/api/v1/cases` | Create a new case |
| `GET` | `/api/v1/cases` | List user's cases |
| `GET` | `/api/v1/cases/{id}` | Get specific case |
| `PATCH` | `/api/v1/cases/{id}` | Update case |
| `POST` | `/api/v1/workflow/{id}/start` | Start LangGraph workflow |
| `GET` | `/api/v1/workflow/{id}/state` | Get workflow state |
| `POST` | `/api/v1/workflow/{id}/resume` | Resume after HITL interrupt |
| `POST` | `/api/v1/legal/sections` | Match applicable legal sections |
| `POST` | `/api/v1/legal/narrative` | Generate legal complaint narrative |
| `GET` | `/api/v1/legal/laws` | Get all law definitions |
| `GET` | `/api/v1/legal/ngos` | Get NGO contacts |
| `POST` | `/api/v1/agent/chat` | Chat with ReAct AI agent |
| `GET` | `/health` | Health check |

---

## Frontend Routes

| Route | Page | Purpose |
|-------|------|---------|
| `/` | Home | Landing page with features, stats, how-it-works |
| `/scan` | GuestScan | Quick deepfake scan without signup |
| `/onboard` | Onboard | Onboarding flow for new users |
| `/auth` | AuthPage | Phone OTP login / signup |
| `/detect` | Detect | Full deepfake detection with case creation |
| `/evidence` | Evidence | View/download PDF evidence reports |
| `/takedown` | Takedown | Platform-specific content removal guides |
| `/legal` | Legal | Indian cyber laws, FAQs, DMCA generator |
| `/dashboard` | Dashboard | User's case overview |
| `/case/:id` | CasePage | Individual case detail view |
| `/agent` | AgentChat | AI agent conversation with HITL |

---

## Key Design Decisions

- **Brutalist UI** — Bold yellow/orange/black palette, Space Grotesk + IBM Plex Mono fonts. Designed to feel urgent and empowering, not clinical.
- **Guest-first** — Anyone can scan media without creating an account (1 free scan via guest token). This lowers the barrier for victims in distress.
- **Human-in-the-loop** — The AI agent cannot file legal complaints or initiate takedowns without explicit user approval. The `escalate_takedown_tool` triggers an interrupt that requires `"USER OVERRIDE APPLIED: APPROVED"`.
- **India-focused legal** — Legal section matching is hardcoded to Indian law (IT Act 2000, DPDP 2023, POCSO, IPC). The `legal_constants.py` file contains all section definitions.
- **Demo mode** — When no OpenRouter API key is set, the system runs in demo mode with simulated AI responses, so the UI is fully testable without backend ML services.
- **LangGraph workflow** — The case processing pipeline is a state machine (`triage → detection → evidence → legal → notify`) built with LangGraph, designed to be extensible with conditional edges and interrupt nodes.

---

## Data Model

```
User
 ├── id (UUID, PK)
 ├── phone (unique, indexed)
 ├── full_name
 ├── email (unique)
 ├── role (default: "user")
 └── cases → [Case]

OTPSession
 ├── id (UUID, PK)
 ├── phone (indexed)
 ├── otp
 └── expires_at

Case
 ├── id (UUID, PK)
 ├── user_id (FK → User, nullable)
 ├── guest_id (indexed, nullable)
 ├── status (default: "open")
 ├── platform
 ├── content_url
 ├── is_intimate (bool)
 ├── is_minor (bool)
 ├── description
 ├── consent_given (bool, nullable)
 ├── workflow_state_id (unique, nullable)
 ├── created_at
 └── updated_at
```
