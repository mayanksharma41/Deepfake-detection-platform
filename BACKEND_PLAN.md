# DeepGuard AI — Backend Planning Document

> **Status:** Planning Phase  
> **Version:** 0.1.0  
> **Last Updated:** 2026-04-17  
> **Author:** Backend Architecture Team  
> **Frontend Stack:** React 18 + TypeScript + Vite + TailwindCSS (see `/frontend`)  
> **Backend Stack (Planned):** FastAPI + PostgreSQL (NeonDB) + AI/ML Services  

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Current State of the Frontend](#2-current-state-of-the-frontend)
3. [Data Models & Entities](#3-data-models--entities)
4. [Backend Architecture Design](#4-backend-architecture-design)
5. [API Endpoints Reference](#5-api-endpoints-reference)
6. [AI / ML Pipeline](#6-ai--ml-pipeline)
7. [Database Schema (PostgreSQL / NeonDB)](#7-database-schema-postgresqlneondb)
8. [Authentication & Security](#8-authentication--security)
9. [File Handling & Storage](#9-file-handling--storage)
10. [Third-Party Integrations](#10-third-party-integrations)
11. [Environment Variables](#11-environment-variables)
12. [Directory Structure (Planned)](#12-directory-structure-planned)
13. [Phase-wise Implementation Plan](#13-phase-wise-implementation-plan)
14. [Testing Strategy](#14-testing-strategy)
15. [Deployment Strategy](#15-deployment-strategy)
16. [Open Questions & Decisions](#16-open-questions--decisions)

---

## 1. Project Overview

### What is DeepGuard?

**DeepGuard** is an AI-powered deepfake detection and content takedown platform designed specifically for India. Its mission is to help victims of non-consensual deepfake content detect, document, and remove such material in a legally compliant way.

### Mission Statement

> Protect digital identity in India and beyond. Detect AI-manipulated media, generate court-admissible evidence, and guide victims through platform takedowns and legal escalation.

### Key Capabilities (from frontend analysis)

| Capability | Frontend (Current) | Backend (Needed) |
|---|---|---|
| Deepfake Detection | ✅ Simulated (random scores) | ❌ Real AI inference needed |
| User Authentication | ✅ Mock (localStorage) | ❌ Phone OTP + JWT needed |
| Case Management | ✅ In-memory (Context API) | ❌ Persistent DB needed |
| Evidence PDF Generation | ✅ Stubbed (fake PDF button) | ❌ Real PDF rendering needed |
| URL Archiving (Wayback) | ✅ Stubbed (2.8s timeout) | ❌ Real Wayback API integration |
| DMCA Notice Drafting | ✅ Template only | ❌ Auto-fill from case data |
| WhatsApp Bot | ✅ "Coming Soon" banner | ❌ Twilio/WhatsApp Cloud API |
| Search Delisting | ✅ Stubbed (2.5s timeout) | ❌ Google/Bing API submission |
| NGO / Lawyer Connect | ✅ Static data | ❌ Dynamic directory + contact |
| Email Notifications | ❌ Not built | ❌ Brevo integration planned |

---

## 2. Current State of the Frontend

### Tech Stack

| Layer | Technology |
|---|---|
| Framework | React 18.3.1 + TypeScript |
| Build Tool | Vite 6.3.5 |
| Styling | TailwindCSS 4.1.12 + Custom CSS |
| Routing | React Router 7.13.0 |
| UI Components | Radix UI + shadcn/ui |
| Icons | Lucide React 0.487.0 |
| Animation | Framer Motion (motion) 12.23.24 |
| Charts | Recharts 2.15.2 |
| Forms | React Hook Form 7.55.0 |

### Existing Frontend Routes

```
/           → Home.tsx          — Landing page
/scan       → GuestScan.tsx     — 1 free scan (no login)
/auth       → AuthPage.tsx      — Phone OTP + Profile setup
/onboard    → Onboard.tsx       — Triage questionnaire (3 questions) + Checkin + Tour
/detect     → Detect.tsx        — AI analysis upload (Step 3 of 6)
/evidence   → Evidence.tsx      — Evidence package builder (Step 4 of 6)
/takedown   → Takedown.tsx      — Platform takedown guides (Step 5 of 6)
/legal      → Legal.tsx         — Legal escalation (Step 6 of 6)
/dashboard  → Dashboard.tsx     — Case tracker & stats
/case/:id   → CasePage.tsx      — Individual case detail view
```

### User Roles (from `AuthContext.tsx`)

```typescript
type Role = "victim" | "reporter" | "admin";
```

### Current Mock Data Points

The frontend uses two React Contexts with **mock data**. These must be replaced by real API calls:

#### AuthContext — User Object
```typescript
interface User {
  id: string;
  email?: string;
  phone?: string;           // Primary identifier (+91 format)
  language: "en" | "hi";   // English or Hindi
  state_region?: string;    // Indian state (from list of 31 states/UTs)
  trusted_contact_email?: string;
  trusted_contact_name?: string;
  role: "victim" | "reporter" | "admin";
}
```
**Tokens stored in localStorage:**
- `dg_token` — JWT for authenticated users
- `dg_user` — User object JSON
- `dg_guest` — Guest token for 1-scan access

#### CaseContext — Core Domain Models
```typescript
interface ScanResult {
  id: string;
  confidence: number;               // 0–100 float (deepfake probability)
  verdict: "deepfake" | "authentic" | "uncertain";
  layer1: number;                   // Face Inconsistency score
  layer2: number;                   // GAN Fingerprint score
  layer3: number;                   // Temporal Flickering score
  layer4: number;                   // Metadata Forensics score
  heatmapUrl?: string;              // URL to generated heatmap image
  fileHash?: string;                // SHA-256 of uploaded file
  scannedAt: string;                // ISO timestamp
}

interface TakedownStatus {
  platform: string;
  status: "pending" | "submitted" | "removed" | "rejected";
  submittedAt?: string;
  resolvedAt?: string;
}

interface Case {
  id: string;
  contentType: "video" | "image" | "audio";
  platformFound: string;            // where content was found (instagram, youtube, etc.)
  isIntimate: boolean;              // sensitive content flag (affects legal path)
  status: "open" | "in_progress" | "resolved";
  scanResult?: ScanResult;
  evidenceArchived?: boolean;
  evidencePdfUrl?: string;
  dmcaDrafted?: boolean;
  takedowns: TakedownStatus[];
  createdAt: string;
}
```

### User Journey (6-Step Workflow)

```
[STEP 1] / (Home / Auth)
    ↓
[STEP 2] /onboard (Triage: contentType, platform, isIntimate)
    ↓
[STEP 3] /detect (File upload or URL → AI Analysis)
    ↓
[STEP 4] /evidence (Archive URL + SHA-256 + PDF + DMCA notice)
    ↓
[STEP 5] /takedown (Platform-specific report guides)
    ↓
[STEP 6] /legal (Cybercrime portal, NGO, Lawyer, Search delist, Resolution)
```

---

## 3. Data Models & Entities

These are the core database entities required for the backend.

### 3.1 User

```
users
├── id                      UUID PRIMARY KEY
├── phone                   VARCHAR(15) UNIQUE NOT NULL     -- +91XXXXXXXXXX
├── email                   VARCHAR(255) UNIQUE
├── language                ENUM('en', 'hi') DEFAULT 'en'
├── state_region            VARCHAR(100)
├── trusted_contact_name    VARCHAR(255)
├── trusted_contact_email   VARCHAR(255)
├── role                    ENUM('victim', 'reporter', 'admin') DEFAULT 'victim'
├── is_verified             BOOLEAN DEFAULT FALSE
├── otp                     VARCHAR(6)
├── otp_expires_at          TIMESTAMP
├── created_at              TIMESTAMP DEFAULT NOW()
└── updated_at              TIMESTAMP DEFAULT NOW()
```

### 3.2 Case

```
cases
├── id                      UUID PRIMARY KEY
├── user_id                 UUID REFERENCES users(id)        -- NULL if guest
├── guest_token             VARCHAR(64)                      -- for unauthenticated scans
├── content_type            ENUM('video', 'image', 'audio') NOT NULL
├── platform_found          VARCHAR(100) NOT NULL
├── is_intimate             BOOLEAN DEFAULT FALSE
├── status                  ENUM('open', 'in_progress', 'resolved') DEFAULT 'open'
├── evidence_archived       BOOLEAN DEFAULT FALSE
├── evidence_pdf_url        TEXT
├── dmca_drafted            BOOLEAN DEFAULT FALSE
├── archived_url            TEXT                             -- Wayback Machine URL
├── created_at              TIMESTAMP DEFAULT NOW()
└── updated_at              TIMESTAMP DEFAULT NOW()
```

### 3.3 Scan Result

```
scan_results
├── id                      UUID PRIMARY KEY
├── case_id                 UUID REFERENCES cases(id) UNIQUE
├── file_hash               CHAR(64) NOT NULL                -- SHA-256
├── file_url                TEXT                             -- S3/Cloud storage URL
├── file_size_bytes         BIGINT
├── mime_type               VARCHAR(100)
├── confidence              FLOAT NOT NULL                   -- 0.0–100.0
├── verdict                 ENUM('deepfake', 'authentic', 'uncertain') NOT NULL
├── layer1_score            FLOAT                            -- Face Inconsistency
├── layer2_score            FLOAT                            -- GAN Fingerprint
├── layer3_score            FLOAT                            -- Temporal Flickering
├── layer4_score            FLOAT                            -- Metadata Forensics
├── heatmap_url             TEXT                             -- Generated heatmap
├── raw_model_output        JSONB                            -- Full model metadata
├── scanned_at              TIMESTAMP DEFAULT NOW()
└── model_version           VARCHAR(50)                      -- Track model updates
```

### 3.4 Takedown Status

```
takedowns
├── id                      UUID PRIMARY KEY
├── case_id                 UUID REFERENCES cases(id)
├── platform                VARCHAR(100) NOT NULL             -- youtube, instagram, etc.
├── status                  ENUM('pending', 'submitted', 'removed', 'rejected') DEFAULT 'pending'
├── content_url             TEXT                              -- infringing URL
├── submission_reference    VARCHAR(255)                      -- ticket/ref number
├── submitted_at            TIMESTAMP
├── resolved_at             TIMESTAMP
└── created_at              TIMESTAMP DEFAULT NOW()
```

### 3.5 Evidence Package

```
evidence_packages
├── id                      UUID PRIMARY KEY
├── case_id                 UUID REFERENCES cases(id) UNIQUE
├── pdf_url                 TEXT                              -- S3 URL for evidence PDF
├── dmca_text               TEXT                              -- Full DMCA notice
├── sha256_hash             CHAR(64)                          -- File hash
├── archived_url            TEXT                              -- Wayback Machine snap
├── archived_at             TIMESTAMP
├── pdf_generated_at        TIMESTAMP
├── dmca_sent_at            TIMESTAMP
└── created_at              TIMESTAMP DEFAULT NOW()
```

### 3.6 OTP Sessions (Ephemeral)

```
otp_sessions
├── id                      UUID PRIMARY KEY
├── phone                   VARCHAR(15) NOT NULL
├── otp_code                VARCHAR(6) NOT NULL
├── expires_at              TIMESTAMP NOT NULL
├── is_used                 BOOLEAN DEFAULT FALSE
└── created_at              TIMESTAMP DEFAULT NOW()
```

---

## 4. Backend Architecture Design

### 4.1 High-Level Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                        CLIENTS                               │
│  React Frontend (Vite)  │  WhatsApp Bot  │  Admin Dashboard  │
└────────────┬─────────────┴───────┬────────┴────────┬─────────┘
             │                     │                  │
             ▼                     ▼                  ▼
┌──────────────────────────────────────────────────────────────┐
│                    FastAPI Backend (Python)                   │
│    /api/v1/auth   /api/v1/cases   /api/v1/scans              │
│    /api/v1/evidence   /api/v1/takedowns   /api/v1/legal       │
└──────────┬───────────────┬──────────────────┬────────────────┘
           │               │                  │
           ▼               ▼                  ▼
    ┌─────────────┐  ┌───────────┐  ┌────────────────────┐
    │  PostgreSQL  │  │  File     │  │   AI/ML Services   │
    │  (NeonDB)    │  │  Storage  │  │  (EfficientNet /   │
    │              │  │  (S3 /    │  │  Gemini Vision /   │
    │  - users     │  │  R2 /     │  │  Custom Model)     │
    │  - cases     │  │  Supabase)│  │                    │
    │  - scans     │  └───────────┘  └────────────────────┘
    │  - takedowns │
    │  - evidence  │
    └─────────────┘
           │
           ▼
    ┌───────────────────────────────────────────────┐
    │             External Services                  │
    │  Twilio (OTP SMS)  │  Brevo (Email)           │
    │  Wayback Machine   │  Google/Bing API         │
    │  WhatsApp Cloud    │  cybercrime.gov.in       │
    └───────────────────────────────────────────────┘
```

### 4.2 Framework: FastAPI

**Why FastAPI:**
- Already chosen (see `backend/requirements.txt`)
- Async support — critical for AI inference (can take 15–45s)
- Auto-generated OpenAPI docs (Swagger UI at `/docs`)
- Native Pydantic v2 for data validation
- Python ecosystem — best for ML/AI integrations

### 4.3 Current Backend Files (Skeleton Only)

```
backend/
├── .env              ← Has NeonDB URL, basic config, CORS settings
├── .env.example      ← Template for .env
└── requirements.txt  ← Only 6 packages (FastAPI skeleton, no logic yet)
```

**Current `requirements.txt`:**
```
fastapi==0.115.6
uvicorn[standard]==0.32.1
python-dotenv==1.0.1
pydantic==2.10.4
pydantic-settings==2.7.0
httpx==0.28.1
```

---

## 5. API Endpoints Reference

### 5.1 Authentication (`/api/v1/auth`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/auth/send-otp` | Send 6-digit OTP to Indian phone number | ❌ Public |
| `POST` | `/auth/verify-otp` | Verify OTP, return JWT + refresh token | ❌ Public |
| `POST` | `/auth/guest-token` | Issue limited guest token (1 scan) | ❌ Public |
| `GET` | `/auth/me` | Get current authenticated user profile | ✅ JWT |
| `PATCH` | `/auth/me` | Update profile (language, state, trusted contact) | ✅ JWT |
| `POST` | `/auth/logout` | Invalidate refresh token | ✅ JWT |
| `POST` | `/auth/refresh` | Refresh JWT with valid refresh token | ✅ Refresh |

**`POST /auth/send-otp` Request:**
```json
{
  "phone": "+919876543210",
  "language": "en"
}
```

**`POST /auth/verify-otp` Response:**
```json
{
  "access_token": "eyJhbGci...",
  "refresh_token": "drt_...",
  "token_type": "bearer",
  "expires_in": 3600,
  "user": {
    "id": "uuid",
    "phone": "+919876543210",
    "role": "victim",
    "is_new_user": true
  }
}
```

---

### 5.2 Cases (`/api/v1/cases`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/cases` | Create a new case (from triage answers) | Guest or JWT |
| `GET` | `/cases` | List all cases for authenticated user | ✅ JWT |
| `GET` | `/cases/{case_id}` | Get single case with all relations | Guest or JWT |
| `PATCH` | `/cases/{case_id}` | Update case status/fields | ✅ JWT |
| `DELETE` | `/cases/{case_id}` | Soft-delete a case | ✅ JWT |

**`POST /cases` Request:**
```json
{
  "content_type": "video",
  "platform_found": "instagram",
  "is_intimate": false
}
```

**`POST /cases` Response:**
```json
{
  "id": "case-uuid-here",
  "content_type": "video",
  "platform_found": "instagram",
  "is_intimate": false,
  "status": "open",
  "takedowns": [],
  "created_at": "2026-04-17T09:45:00Z"
}
```

---

### 5.3 Scan / Detection (`/api/v1/scans`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/scans/upload` | Upload file, start async AI analysis | Guest or JWT |
| `POST` | `/scans/url` | Submit URL for analysis | Guest or JWT |
| `GET` | `/scans/{scan_id}` | Poll scan status (pending/running/done) | Guest or JWT |
| `GET` | `/scans/{scan_id}/heatmap` | Get heatmap image URL | Guest or JWT |
| `GET` | `/cases/{case_id}/scan` | Get scan result for a specific case | Guest or JWT |

**`POST /scans/upload` Request (multipart/form-data):**
```
file: <binary>
case_id: "uuid" (optional)
```

**`POST /scans/upload` Response (async job):**
```json
{
  "scan_id": "scan-uuid",
  "case_id": "case-uuid",
  "status": "pending",
  "estimated_time_seconds": 45,
  "message": "Analysis started. Poll /scans/{scan_id} for results."
}
```

**`GET /scans/{scan_id}` Response (done):**
```json
{
  "id": "scan-uuid",
  "case_id": "case-uuid",
  "status": "done",
  "confidence": 87.4,
  "verdict": "deepfake",
  "layer1_score": 91.0,
  "layer2_score": 82.0,
  "layer3_score": 88.0,
  "layer4_score": 76.0,
  "file_hash": "a3f5d8e2c1b94067...",
  "heatmap_url": "https://cdn.deepguard.ai/heatmaps/scan-uuid.png",
  "scanned_at": "2026-04-17T09:46:30Z",
  "model_version": "efficientnet-b4-v1.2"
}
```

---

### 5.4 Evidence (`/api/v1/evidence`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/evidence/archive` | Archive a URL via Wayback Machine API | Guest or JWT |
| `POST` | `/evidence/pdf` | Generate evidence PDF for a case | Guest or JWT |
| `GET` | `/evidence/{case_id}/pdf` | Download evidence PDF | Guest or JWT |
| `POST` | `/evidence/dmca` | Generate/save DMCA notice text | Guest or JWT |
| `POST` | `/evidence/dmca/send` | Send DMCA notice via email | ✅ JWT |
| `GET` | `/evidence/{case_id}` | Get full evidence package for a case | Guest or JWT |

**`POST /evidence/archive` Request:**
```json
{
  "case_id": "case-uuid",
  "url": "https://instagram.com/p/abc123"
}
```

**`POST /evidence/archive` Response:**
```json
{
  "archived_url": "https://web.archive.org/web/20260417/https://instagram.com/p/abc123",
  "snapshot_timestamp": "2026-04-17T09:47:00Z",
  "status": "success"
}
```

**`POST /evidence/pdf` Request:**
```json
{
  "case_id": "case-uuid"
}
```

**`POST /evidence/pdf` Response:**
```json
{
  "pdf_url": "https://cdn.deepguard.ai/evidence/case-uuid-evidence.pdf",
  "pdf_size_bytes": 245678,
  "generated_at": "2026-04-17T09:48:00Z"
}
```

---

### 5.5 Takedowns (`/api/v1/takedowns`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/takedowns` | Create takedown record for a platform | ✅ JWT |
| `GET` | `/takedowns?case_id={}` | List takedowns for a case | ✅ JWT |
| `PATCH` | `/takedowns/{id}` | Update takedown status | ✅ JWT |
| `GET` | `/takedowns/guides` | Get platform-specific takedown guides | ❌ Public |
| `GET` | `/takedowns/guides/{platform}` | Get guide for specific platform | ❌ Public |

**Supported Platforms:** `youtube`, `instagram`, `tiktok`, `google`, `pornhub`, `twitter`, `facebook`, `telegram`, `whatsapp`, `other`

**`POST /takedowns` Request:**
```json
{
  "case_id": "case-uuid",
  "platform": "instagram",
  "content_url": "https://instagram.com/p/abc123"
}
```

---

### 5.6 Legal (`/api/v1/legal`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/legal/ngos` | List NGO partners with contact info | ❌ Public |
| `GET` | `/legal/lawyers` | List verified cyber lawyers | ❌ Public |
| `POST` | `/legal/share-case` | Share case summary with NGO/lawyer | ✅ JWT |
| `POST` | `/legal/cybercrime-prefill` | Generate pre-filled cybercrime complaint | ✅ JWT |
| `POST` | `/legal/delist/google` | Submit Google content removal request | ✅ JWT |
| `POST` | `/legal/delist/bing` | Submit Bing content removal request | ✅ JWT |
| `POST` | `/legal/resolution` | Mark case as resolved, issue certificate | ✅ JWT |
| `GET` | `/legal/laws` | Get applicable Indian law references | ❌ Public |

---

### 5.7 Admin (`/api/v1/admin`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/admin/stats` | Platform-wide statistics | ✅ Admin |
| `GET` | `/admin/users` | List all users | ✅ Admin |
| `GET` | `/admin/cases` | List all cases with filters | ✅ Admin |
| `PATCH` | `/admin/takedowns/{id}` | Update takedown status | ✅ Admin |
| `DELETE` | `/admin/users/{id}` | Deactivate a user account | ✅ Admin |

---

## 6. AI / ML Pipeline

### 6.1 Detection Methods (4-Layer Analysis)

The frontend describes 4 detection layers. Each layer's backend implementation:

| Layer | Frontend Label | Backend Implementation |
|---|---|---|
| Layer 1 | Face Inconsistency | FaceForensics++ model or MediaPipe + EfficientNet |
| Layer 2 | GAN Fingerprint | EfficientNet-B4 binary classifier (fake/real) |
| Layer 3 | Temporal Flickering | 3D CNN or optical flow analysis (video only) |
| Layer 4 | Metadata Forensics | ExifTool + custom header analysis |

### 6.2 Model Options

| Option | Pros | Cons | Recommended? |
|---|---|---|---|
| **EfficientNet-B4** (custom trained) | High accuracy (96.4% claimed), full control | Requires GPU, training data | ✅ Layer 2 |
| **Google Gemini Vision API** | Zero infrastructure, fast, multimodal | API costs, no heatmap | ✅ Quick MVP |
| **FaceForensics++ pretrained** | Academic standard, open source | Complex setup, video only | ✅ Layer 1 |
| **Hugging Face `prithivMLmods/Deep-Fake-Detector-Model`** | Ready to use, free | Less accurate | ⚠️ Fallback |
| **Intel FakeCatcher** | Real-time, photoplethysmography | Hardware dependent | ❌ Skip |

### 6.3 Recommended: Hybrid Pipeline (MVP)

```
Upload File
     │
     ▼
┌─────────────────────────────────────┐
│  1. File validation & hash (SHA-256) │
│  2. Virus/NSFW pre-screen           │
└───────────────┬─────────────────────┘
                │
                ▼
┌─────────────────────────────────────────────────────┐
│            Parallel Analysis (async tasks)           │
│                                                      │
│  Layer 1: MediaPipe face landmarks + EfficientNet   │
│  Layer 2: EfficientNet-B4 GAN classifier            │
│  Layer 3: Frame diff optical flow (video only)      │
│  Layer 4: ExifTool metadata parser                  │
└───────────────┬─────────────────────────────────────┘
                │
                ▼
┌─────────────────────────────────────┐
│  Ensemble: Weighted average          │
│  Confidence = 0.35×L1 + 0.35×L2    │
│           + 0.20×L3 + 0.10×L4      │
│  Verdict: deepfake (≥70%) |         │
│           uncertain (40–70%) |      │
│           authentic (≤40%)          │
└───────────────┬─────────────────────┘
                │
                ▼
┌─────────────────────────────────────┐
│  Heatmap generation (Grad-CAM)      │
│  Store result in DB                 │
│  Return scan_id to client          │
└─────────────────────────────────────┘
```

### 6.4 Async Job Queue

Since AI inference takes 15–45 seconds, all scan jobs must be offloaded to a background queue:

- **Option A:** `fastapi-background-tasks` (simple, no Redis needed — MVP)
- **Option B:** Celery + Redis (production grade)
- **Option C:** FastAPI + `asyncio` with polling endpoint (current recommendation for MVP)

**Polling Pattern:**
```
POST /scans/upload → { scan_id, status: "pending" }
    Client polls every 3s:
GET /scans/{scan_id} → { status: "running" | "done" | "failed" }
```

### 6.5 Gemini Vision API (Quick MVP Path)

For an MVP without training custom models, use Gemini Vision:

```python
import google.generativeai as genai

async def analyze_with_gemini(file_path: str) -> dict:
    model = genai.GenerativeModel("gemini-2.0-flash")
    with open(file_path, "rb") as f:
        image_data = f.read()
    
    response = model.generate_content([
        "Analyze this media for deepfake indicators. Return JSON: "
        "{ confidence: 0-100, verdict: deepfake|authentic|uncertain, "
        "face_score: 0-100, gan_score: 0-100, temporal_score: 0-100, "
        "metadata_score: 0-100, reasoning: string }",
        {"mime_type": "image/jpeg", "data": image_data}
    ])
    return parse_gemini_response(response.text)
```

---

## 7. Database Schema (PostgreSQL/NeonDB)

### 7.1 Connection

```
DATABASE_URL=postgresql://user:password@localhost:5432/neondb?sslmode=require
```

**NeonDB** is already configured in `backend/.env`. It is a serverless PostgreSQL — perfect for this use case.

### 7.2 ORM Choice

**Recommendation: SQLAlchemy 2.0 (Async) + Alembic**

```
pip install sqlalchemy[asyncio] asyncpg alembic psycopg2-binary
```

### 7.3 Complete SQL Schema

```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- USERS
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone VARCHAR(15) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    language VARCHAR(5) DEFAULT 'en' CHECK (language IN ('en', 'hi')),
    state_region VARCHAR(100),
    trusted_contact_name VARCHAR(255),
    trusted_contact_email VARCHAR(255),
    role VARCHAR(20) DEFAULT 'victim' CHECK (role IN ('victim', 'reporter', 'admin')),
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- OTP SESSIONS
CREATE TABLE otp_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone VARCHAR(15) NOT NULL,
    otp_code VARCHAR(6) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    is_used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- CASES
CREATE TABLE cases (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    guest_token VARCHAR(64),
    content_type VARCHAR(20) NOT NULL CHECK (content_type IN ('video', 'image', 'audio')),
    platform_found VARCHAR(100) NOT NULL,
    is_intimate BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
    evidence_archived BOOLEAN DEFAULT FALSE,
    evidence_pdf_url TEXT,
    dmca_drafted BOOLEAN DEFAULT FALSE,
    archived_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- SCAN RESULTS
CREATE TABLE scan_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE UNIQUE,
    file_hash CHAR(64) NOT NULL,
    file_url TEXT,
    file_size_bytes BIGINT,
    mime_type VARCHAR(100),
    confidence FLOAT NOT NULL,
    verdict VARCHAR(20) NOT NULL CHECK (verdict IN ('deepfake', 'authentic', 'uncertain')),
    layer1_score FLOAT,
    layer2_score FLOAT,
    layer3_score FLOAT,
    layer4_score FLOAT,
    heatmap_url TEXT,
    raw_model_output JSONB,
    model_version VARCHAR(50),
    scanned_at TIMESTAMPTZ DEFAULT NOW()
);

-- TAKEDOWNS
CREATE TABLE takedowns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE,
    platform VARCHAR(100) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'removed', 'rejected')),
    content_url TEXT,
    submission_reference VARCHAR(255),
    submitted_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- EVIDENCE PACKAGES
CREATE TABLE evidence_packages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE UNIQUE,
    pdf_url TEXT,
    dmca_text TEXT,
    sha256_hash CHAR(64),
    archived_url TEXT,
    archived_at TIMESTAMPTZ,
    pdf_generated_at TIMESTAMPTZ,
    dmca_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- NOTIFICATIONS LOG
CREATE TABLE notification_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    type VARCHAR(50) NOT NULL,   -- 'otp', 'trusted_contact', 'case_update'
    channel VARCHAR(20) NOT NULL, -- 'sms', 'email', 'whatsapp'
    recipient VARCHAR(255) NOT NULL,
    status VARCHAR(20) DEFAULT 'sent',
    sent_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_cases_user_id ON cases(user_id);
CREATE INDEX idx_cases_guest_token ON cases(guest_token);
CREATE INDEX idx_takedowns_case_id ON takedowns(case_id);
CREATE INDEX idx_scan_results_case_id ON scan_results(case_id);
CREATE INDEX idx_otp_phone ON otp_sessions(phone);
```

---

## 8. Authentication & Security

### 8.1 Auth Flow

```
Phone Number Input (frontend)
        ↓
POST /auth/send-otp
        ↓
Backend → Twilio SMS API → User phone (6-digit OTP, 5-min TTL)
        ↓
POST /auth/verify-otp (OTP + phone)
        ↓
Backend validates OTP from DB → Issues JWT (1hr) + Refresh token (30d)
        ↓
Frontend stores in localStorage (dg_token, dg_user)
```

### 8.2 JWT Configuration

```python
# JWT payload structure
{
    "sub": "user-uuid",
    "phone": "+919876543210",
    "role": "victim",
    "iat": 1234567890,
    "exp": 1234571490   # 1 hour
}
```

### 8.3 Guest Token

For the `/scan` (GuestScan) route — 1 free scan without registration:

```python
# Guest token: short-lived UUID in DB, 1 scan quota
guest_token = secrets.token_urlsafe(32)
# Stored with: { token, scans_used: 0, max_scans: 1, expires_at: +24h }
```

### 8.4 Security Headers & CORS

```python
# Currently configured in .env
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000

# Production will add:
ALLOWED_ORIGINS=https://deepguard.ai,https://www.deepguard.ai
```

### 8.5 File Security

- **Upload limit:** 200MB (matches frontend UI)
- **Accepted MIME types:** `video/mp4`, `video/mov`, `video/avi`, `image/jpeg`, `image/png`, `image/gif`, `audio/mpeg`, `audio/wav`
- **Virus scanning:** ClamAV or VirusTotal API before processing
- **Auto-deletion:** Files auto-deleted 72 hours after scan (as shown in UI)
- **Encryption at rest:** AES-256 on cloud storage
- **File hash:** SHA-256 generated before any processing

---

## 9. File Handling & Storage

### 9.1 Upload Flow

```
Client → POST /scans/upload (multipart)
       → FastAPI validates file type/size
       → Compute SHA-256 hash
       → Check for duplicate hash (de-duplication)
       → Stream to cloud storage (temp location)
       → Queue background AI analysis job
       → Return scan_id immediately
```

### 9.2 Storage Options

| Option | Cost | Ease | Recommended? |
|---|---|---|---|
| **Cloudflare R2** | Free 10GB/month | Easy | ✅ MVP |
| **AWS S3** | $0.023/GB | Easy | ✅ Production |
| **Supabase Storage** | 1GB free | Easiest | ⚠️ Small scale |
| **Local disk** | Free | Simple | ❌ No (no persistence) |

### 9.3 File Lifecycle

```
t=0:        File uploaded → stored at /tmp/uploads/{scan_id}
            or cloud: /scans/pending/{scan_id}/{filename}
t=0–45s:    AI analysis runs
t=45s:      Results stored in DB
            File moved to: /scans/done/{case_id}/{filename}
            Heatmap saved at: /heatmaps/{scan_id}.png
t=72h:      Cron job deletes raw upload
            Heatmap retained for evidence PDF
t=∞:        Evidence PDF permanently stored if user downloads
```

---

## 10. Third-Party Integrations

### 10.1 SMS OTP — Twilio (or MSG91)

| Feature | Details |
|---|---|
| OTP Length | 6 digits |
| TTL | 5 minutes |
| Rate Limit | 3 OTPs per phone per 15 minutes |
| Template | "Your DeepGuard verification code is {otp}. Valid for 5 minutes. Do not share." |

```python
# Twilio
from twilio.rest import Client
client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
message = client.messages.create(
    body=f"Your DeepGuard OTP is {otp}. Valid 5 min. Do not share.",
    from_="+1XXXXXXXXXX",
    to=phone_number
)

# MSG91 (India-first, cheaper)
# https://msg91.com/help/MSG91/how-to-send-otp-using-node
```

### 10.2 Email — Brevo (Sendinblue)

```
Already planned: "Brevo Email" comment in backend/.env
```

Email triggers:
- Welcome email after registration
- Trusted contact notification (case created, status updates)
- Resolution certificate email
- DMCA notice copy to victim

```python
import sib_api_v3_sdk
from sib_api_v3_sdk.rest import ApiException

def send_email(to_email, subject, html_content):
    config = sib_api_v3_sdk.Configuration()
    config.api_key["api-key"] = BREVO_API_KEY
    api_instance = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(config))
    send_smtp_email = sib_api_v3_sdk.SendSmtpEmail(
        to=[{"email": to_email}],
        subject=subject,
        html_content=html_content,
        sender={"name": "DeepGuard", "email": "noreply@deepguard.ai"}
    )
    api_instance.send_transac_email(send_smtp_email)
```

### 10.3 Wayback Machine (Internet Archive)

```python
import httpx

async def archive_url(url: str) -> str:
    """Submit URL to Wayback Machine and return archived URL"""
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://web.archive.org/save/",
            data={"url": url},
            timeout=30
        )
    # Returns Location header with archived URL
    archived_url = response.headers.get("Location")
    if not archived_url:
        archived_url = f"https://web.archive.org/web/{datetime.now().strftime('%Y%m%d%H%M%S')}/{url}"
    return archived_url
```

### 10.4 Google Gemini API (for AI inference)

```
GEMINI_API_KEY=your_gemini_api_key_here  (commented in .env)
```

```python
pip install google-generativeai
```

### 10.5 Evidence PDF Generation

```python
# Option A: WeasyPrint (HTML → PDF)
pip install weasyprint

# Option B: ReportLab (native PDF)
pip install reportlab

# Option C: Jinja2 + WeasyPrint (recommended)
# Render HTML template → convert to PDF → upload to cloud storage
```

**PDF Contents (from frontend `Evidence.tsx`):**
- Detection result + confidence score
- Per-layer breakdown (Layer 1–4 scores)
- SHA-256 file hash
- Heatmap screenshot
- Archived URL (Wayback Machine)
- Metadata analysis
- Victim statement template
- Applicable legal provisions (IT Act 66E, 67, 67A; DPDP Act 2023 § 4, § 9)
- Bilingual (Hindi/English)

### 10.6 WhatsApp Bot (Planned)

```
Frontend shows "Coming Soon" banner on Detect page
```

```python
# Twilio WhatsApp or WhatsApp Cloud API
# Flow:
# 1. User forwards video to WhatsApp number
# 2. Bot downloads media
# 3. Runs AI analysis (same pipeline as web)
# 4. Replies with: score + verdict + heatmap image
# Within 60 seconds per frontend UI promise
```

---

## 11. Environment Variables

Full `.env` for production backend:

```env
# ── App ──────────────────────────────────────
APP_NAME=DeepGuard AI API
APP_ENV=production
APP_VERSION=0.1.0

# ── Server ───────────────────────────────────
HOST=0.0.0.0
PORT=8000

# ── CORS ─────────────────────────────────────
ALLOWED_ORIGINS=https://deepguard.ai,https://www.deepguard.ai

# ── Security ─────────────────────────────────
SECRET_KEY=<openssl rand -hex 32>
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
REFRESH_TOKEN_EXPIRE_DAYS=30
GUEST_TOKEN_EXPIRE_HOURS=24

# ── Database ─────────────────────────────────
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/neondb?ssl=require

# ── File Storage ─────────────────────────────
STORAGE_PROVIDER=cloudflare_r2          # cloudflare_r2 | aws_s3 | local
STORAGE_BUCKET=deepguard-files
CLOUDFLARE_R2_ACCOUNT_ID=
CLOUDFLARE_R2_ACCESS_KEY_ID=
CLOUDFLARE_R2_SECRET_ACCESS_KEY=
CDN_BASE_URL=https://cdn.deepguard.ai

# ── AI / ML ──────────────────────────────────
GEMINI_API_KEY=your_gemini_api_key_here
MODEL_PATH=/app/models/efficientnet_b4_deepfake.pth
MODEL_VERSION=efficientnet-b4-v1.2
FILE_AUTO_DELETE_HOURS=72
MAX_FILE_SIZE_MB=200

# ── SMS / OTP ────────────────────────────────
SMS_PROVIDER=twilio                     # twilio | msg91
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=+1XXXXXXXXXX
OTP_EXPIRE_MINUTES=5
OTP_RATE_LIMIT_PER_15_MIN=3

# ── Email (Brevo) ────────────────────────────
BREVO_API_KEY=
FROM_EMAIL=noreply@deepguard.ai
FROM_NAME=DeepGuard

# ── WhatsApp ─────────────────────────────────
WHATSAPP_PROVIDER=twilio
WHATSAPP_NUMBER=+91XXXXXXXXXX

# ── External APIs ────────────────────────────
WAYBACK_MACHINE_API_KEY=             # Optional (public API available)
VIRUSTOTAL_API_KEY=                  # File scanning

# ── Monitoring ───────────────────────────────
SENTRY_DSN=
```

---

## 12. Directory Structure (Planned)

```
backend/
├── .env
├── .env.example
├── requirements.txt
├── alembic.ini                          # DB migrations config
├── Dockerfile
├── main.py                              # FastAPI app entrypoint
│
├── alembic/
│   └── versions/                        # Migration files
│
├── app/
│   ├── __init__.py
│   ├── config.py                        # Pydantic Settings (env vars)
│   ├── database.py                      # Async SQLAlchemy engine + session
│   │
│   ├── models/                          # SQLAlchemy ORM models
│   │   ├── user.py
│   │   ├── case.py
│   │   ├── scan_result.py
│   │   ├── takedown.py
│   │   ├── evidence.py
│   │   └── otp_session.py
│   │
│   ├── schemas/                         # Pydantic request/response schemas
│   │   ├── auth.py
│   │   ├── case.py
│   │   ├── scan.py
│   │   ├── evidence.py
│   │   ├── takedown.py
│   │   └── legal.py
│   │
│   ├── routers/                         # FastAPI route handlers
│   │   ├── auth.py
│   │   ├── cases.py
│   │   ├── scans.py
│   │   ├── evidence.py
│   │   ├── takedowns.py
│   │   ├── legal.py
│   │   └── admin.py
│   │
│   ├── services/                        # Business logic layer
│   │   ├── auth_service.py              # OTP, JWT, token management
│   │   ├── scan_service.py              # File upload, AI inference orchestration
│   │   ├── evidence_service.py          # PDF gen, Wayback archive, DMCA
│   │   ├── notification_service.py      # Email (Brevo), SMS (Twilio)
│   │   ├── legal_service.py             # NGO share, cybercrime prefill
│   │   └── storage_service.py           # Cloud file upload/delete
│   │
│   ├── ml/                              # AI/ML inference code
│   │   ├── pipeline.py                  # Orchestrates 4-layer analysis
│   │   ├── layer1_face.py               # Face inconsistency (MediaPipe)
│   │   ├── layer2_gan.py                # GAN fingerprint (EfficientNet)
│   │   ├── layer3_temporal.py           # Temporal flickering (video)
│   │   ├── layer4_metadata.py           # Metadata forensics (ExifTool)
│   │   ├── heatmap.py                   # Grad-CAM heatmap generation
│   │   └── gemini_fallback.py           # Gemini Vision API as fallback
│   │
│   ├── utils/
│   │   ├── file_utils.py                # Hash, MIME validation, auto-delete
│   │   ├── pdf_generator.py             # WeasyPrint evidence PDF
│   │   ├── dmca_template.py             # DMCA notice generation
│   │   └── security.py                  # JWT helpers, password utils
│   │
│   └── middleware/
│       ├── auth_middleware.py            # JWT validation
│       └── rate_limiter.py              # OTP rate limiting
│
├── models/                              # AI model weights (gitignored)
│   └── .gitkeep
│
├── tests/
│   ├── test_auth.py
│   ├── test_scans.py
│   ├── test_evidence.py
│   └── test_cases.py
│
└── scripts/
    ├── seed_db.py                       # Seed NGO/lawyer data
    └── cleanup_files.py                 # 72h auto-delete cron
```

---

## 13. Phase-wise Implementation Plan

### Phase 1: Foundation (Week 1–2) — Core Backend Skeleton

**Goal:** Running FastAPI with DB connections, auth, and basic case CRUD.

- [ ] Initialize FastAPI app with proper folder structure
- [ ] Setup SQLAlchemy async with NeonDB (already have URL)
- [ ] Create Alembic migrations for all 6 tables
- [ ] Implement `POST /auth/send-otp` (with Twilio or mock for dev)
- [ ] Implement `POST /auth/verify-otp` + JWT issuance
- [ ] Implement `GET /auth/me` + `PATCH /auth/me`
- [ ] Implement Guest Token system
- [ ] Implement `POST /cases` + `GET /cases` + `GET /cases/{id}`
- [ ] Add CORS middleware (from existing `.env` config)
- [ ] Wire up frontend `AuthContext` to real API endpoints

**Packages to add:**
```
sqlalchemy[asyncio]==2.0.x
asyncpg
alembic
passlib[bcrypt]
python-jose[cryptography]
twilio
```

---

### Phase 2: File Upload & AI Inference (Week 3–4)

**Goal:** Real file upload, SHA-256, and working AI scan.

- [ ] Implement `POST /scans/upload` with multipart file handling
- [ ] SHA-256 hash computation before upload
- [ ] File type validation (MIME check)
- [ ] Cloud storage integration (Cloudflare R2 or S3)
- [ ] Async scan job with polling (`GET /scans/{scan_id}`)
- [ ] Integrate Gemini Vision API as MVP inference engine
- [ ] Return real confidence + per-layer scores
- [ ] Heatmap generation (placeholder image initially)
- [ ] **Replace frontend `generateResult()` mock with real API call**

**Packages to add:**
```
python-multipart
boto3 (or cloudflare-python)
google-generativeai
Pillow
```

---

### Phase 3: Evidence Package (Week 5)

**Goal:** Real PDF generation, Wayback archiving, DMCA notices.

- [ ] Wayback Machine URL archiving (`POST /evidence/archive`)
- [ ] Evidence PDF generation with WeasyPrint
  - Detection results, heatmap, SHA-256, legal sections
  - Bilingual (English primary, Hindi secondary)
- [ ] Upload PDF to cloud storage, return URL
- [ ] DMCA notice auto-generation with case data
- [ ] `POST /evidence/dmca/send` via Brevo email
- [ ] **Wire up Evidence.tsx buttons to real API**

**Packages to add:**
```
weasyprint
jinja2
brevo-python
```

---

### Phase 4: Notifications & Legal (Week 6)

**Goal:** Email notifications, legal service integrations.

- [ ] Brevo email service (OTP backup, trusted contact alerts)
- [ ] Trusted contact notification on case creation
- [ ] Case status update emails
- [ ] NGO directory API (`GET /legal/ngos`)
- [ ] Lawyer directory API (`GET /legal/lawyers`)
- [ ] Share case summary with NGO (`POST /legal/share-case`)
- [ ] Cybercrime complaint pre-fill generator
- [ ] Google/Bing delist request submission stubs
- [ ] Resolution certificate generation
- [ ] **Wire up Legal.tsx to real API**

---

### Phase 5: WhatsApp Bot & Polish (Week 7–8)

**Goal:** WhatsApp integration, admin panel, security hardening.

- [ ] WhatsApp Cloud API webhook setup
- [ ] Bot flow: receive media → analyze → reply with result
- [ ] Admin endpoints (`/admin/*`)
- [ ] Rate limiting (OTP, upload, scans)
- [ ] File auto-deletion cron job (72hr)
- [ ] Sentry error monitoring
- [ ] API documentation review (FastAPI Swagger)
- [ ] Load testing

---

## 14. Testing Strategy

### 14.1 Unit Tests

```python
# tests/test_auth.py
async def test_send_otp_valid_phone():
    response = await client.post("/api/v1/auth/send-otp", json={"phone": "+919876543210"})
    assert response.status_code == 200
    assert "message" in response.json()

async def test_verify_otp_correct():
    # Override OTP in test DB
    response = await client.post("/api/v1/auth/verify-otp", json={
        "phone": "+919876543210",
        "otp": "123456"
    })
    assert response.status_code == 200
    assert "access_token" in response.json()
```

### 14.2 Integration Tests

- Full auth flow (send OTP → verify → get user)
- Case creation → scan → evidence → takedown flow
- File upload with various MIME types and sizes
- Guest token quota enforcement (max 1 scan)

### 14.3 AI Model Tests

- Test images: known deepfakes from FaceForensics++ dataset
- Accuracy threshold: ≥85% on test set
- Latency: ≤45s for video, ≤10s for image

---

## 15. Deployment Strategy

### 15.1 Recommended Stack

| Component | Service |
|---|---|
| **Frontend** | Vercel (already optimized for Vite/React) |
| **Backend API** | Railway.app or Render.com (simple FastAPI deploy) |
| **Database** | NeonDB (already configured) ✅ |
| **File Storage** | Cloudflare R2 (free 10GB/month) |
| **AI Inference** | Modal.com (GPU serverless) or Replicate.com |
| **SMS** | Twilio / MSG91 |
| **Email** | Brevo ✅ (planned) |
| **Monitoring** | Sentry + Grafana |

### 15.2 Docker Setup

```dockerfile
# Dockerfile
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 15.3 Frontend → Backend Connection

Update frontend `.env`:
```env
VITE_API_BASE_URL=https://api.deepguard.ai
```

All context API calls in frontend will be replaced:

```typescript
// Before (mock):
const createCase = (data) => {
  const newCase = { id: `case-${Date.now()}`, ...data };
  setCases(prev => [newCase, ...prev]);
  return newCase;
};

// After (real API):
const createCase = async (data) => {
  const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/cases`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  const newCase = await res.json();
  setCases(prev => [newCase, ...prev]);
  return newCase;
};
```

---

## 16. Open Questions & Decisions

### Critical Decisions

| # | Question | Options | Status |
|---|---|---|---|
| 1 | **AI Model Source** | Train custom EfficientNet vs Gemini API vs Hugging Face | ⚠️ Decide before Phase 2 |
| 2 | **SMS Provider** | Twilio (global) vs MSG91 (India, cheaper) | ⚠️ Decide before Phase 1 |
| 3 | **File Storage** | Cloudflare R2 vs S3 vs Supabase Storage | ⚠️ Decide before Phase 2 |
| 4 | **WhatsApp** | Twilio WhatsApp vs WhatsApp Cloud API (Meta) | ⚠️ Decide before Phase 5 |
| 5 | **PDF Generation** | WeasyPrint vs ReportLab vs Puppeteer | ⚠️ Decide before Phase 3 |
| 6 | **GPU Inference** | Modal.com vs Replicate vs RunPod vs self-host | ⚠️ Decide before Phase 2 |
| 7 | **Admin Dashboard** | Separate app vs backend-only API vs use existing frontend | ⚠️ TBD |

### Security Questions

| # | Question | Notes |
|---|---|---|
| 1 | NSFW pre-screening of uploads | Protect backend team from viewing intimate content |
| 2 | File encryption before analysis | Who holds encryption keys? |
| 3 | Data retention policy | 72h for files (per UI), what about DB records? |
| 4 | Guest scan abuse prevention | Rate limit by IP? Device fingerprint? |
| 5 | DPDP Act 2023 compliance | Do we need a Data Protection Officer? |

### Legal Questions

| # | Question | Notes |
|---|---|---|
| 1 | Are evidence PDFs legally admissible without a digital signature? | Need lawyer input |
| 2 | Can we store intimate content on servers (even temporarily)? | DPDP Act 2023 § 9 |
| 3 | Liability for false positives (authentic content flagged as deepfake) | Disclaimer needed |
| 4 | Cybercrime complaint form auto-fill — can we legally do this? | May need e-signature |

---

## Summary

DeepGuard's backend requires building from scratch on top of the FastAPI skeleton already present in `backend/`. The frontend is well-designed with clear mock interfaces that map directly to the API contracts defined in this document.

**Immediate next steps:**
1. Install SQLAlchemy, asyncpg, alembic, passlib, python-jose
2. Create DB models and run initial migration on NeonDB
3. Build auth endpoints (OTP + JWT)
4. Replace frontend mock context with real API calls

**Critical dependency:** AI inference model selection (Gemini API recommended for MVP speed).

---

*Generated by scanning the full DeepGuard_Ai codebase on 2026-04-17.*  
*Frontend: `frontend/src/app/` — 10 pages, 2 contexts, 10 routes*  
*Backend: `backend/` — skeleton only (3 files, no logic)*
