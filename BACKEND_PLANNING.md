# DeepGuard AI - Backend Architecture & Planning Document

**Project:** DeepGuard AI - Deepfake Detection & Takedown Platform  
**Version:** 1.0.0  
**Last Updated:** April 17, 2026  
**Purpose:** Comprehensive backend planning for full-stack implementation

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Current Backend State](#current-backend-state)
3. [Backend Architecture](#backend-architecture)
4. [Database Schema Design](#database-schema-design)
5. [API Endpoints Specification](#api-endpoints-specification)
6. [Authentication & Authorization](#authentication--authorization)
7. [File Upload & Processing](#file-upload--processing)
8. [AI Detection Integration](#ai-detection-integration)
9. [Evidence Generation System](#evidence-generation-system)
10. [Takedown Tracking System](#takedown-tracking-system)
11. [Legal Resources Management](#legal-resources-management)
12. [WhatsApp Bot Integration](#whatsapp-bot-integration)
13. [External Service Integrations](#external-service-integrations)
14. [Security & Privacy](#security--privacy)
15. [Deployment Architecture](#deployment-architecture)
16. [Implementation Phases](#implementation-phases)

---

## Project Overview

### Mission
DeepGuard AI is India's first comprehensive deepfake defense platform that helps victims detect, document, and remove non-consensual deepfake content through AI-powered detection, automated evidence collection, guided platform takedowns, and legal escalation support.

### Core Features
1. **AI-Powered Deepfake Detection** - 4-layer analysis (face inconsistency, GAN fingerprint, temporal flickering, metadata forensics)
2. **Evidence Documentation** - SHA-256 cryptographic seal, Wayback Machine archiving, auto-generated PDF reports
3. **Platform Takedown Guides** - Step-by-step removal workflows for 8+ platforms
4. **Legal Resources** - Indian cyber laws, DMCA notice generator, NGO connections, lawyer network
5. **Case Tracking Dashboard** - Real-time status updates across all platforms
6. **WhatsApp Bot** - 60-second scan capability for mobile users
7. **Guest Mode** - One free scan without account creation

### Technology Stack - Frontend (Current)
- React 18.3.1 with TypeScript, Vite 6.3.5, TailwindCSS 4.1.12, shadcn/ui, React Router 7.13.0

### Technology Stack - Backend (Planned)
- **Framework:** FastAPI 0.115.6
- **Database:** PostgreSQL (primary), Redis (caching)
- **ORM:** SQLAlchemy 2.0+ with async support
- **Authentication:** JWT tokens, OAuth2 (phone-based OTP)
- **File Storage:** AWS S3 or MinIO (self-hosted)
- **ML/AI:** TensorFlow/PyTorch for detection models
- **Queue:** Celery with Redis for background tasks
- **WhatsApp:** Twilio API or Meta Business API
- **PDF Generation:** ReportLab or WeasyPrint
- **Email:** SendGrid or AWS SES

---

## Current Backend State

### Existing Files
```
backend/
├── .env.example          # Environment configuration template
├── .env                   # Actual environment variables (1190 bytes)
└── requirements.txt      # Python dependencies (120 bytes)
```

### Current Dependencies
```
fastapi==0.115.6
uvicorn[standard]==0.32.1
python-dotenv==1.0.1
pydantic==2.10.4
pydantic-settings==2.7.0
httpx==0.28.1
```

### Current State Assessment
- **Status:** Minimal setup, only basic FastAPI dependencies installed
- **Missing:** Database models, API routes, authentication, file handling, ML integration
- **Readiness:** 5% - Needs complete backend implementation

---

## Backend Architecture

### High-Level Architecture
```
Load Balancer → FastAPI Apps (x2) → PostgreSQL + Redis + Celery Workers
                                    ↓
                    ML Service | File Storage (S3) | WhatsApp API
```

### Service Breakdown
1. **API Gateway (FastAPI)** - RESTful API, request validation, auth middleware, rate limiting, CORS
2. **Database Layer (PostgreSQL)** - Users, cases, scan results, takedowns, evidence, legal resources
3. **Cache Layer (Redis)** - Sessions, rate limiting, temporary results, task queues
4. **Background Workers (Celery)** - File processing, AI inference, PDF generation, notifications
5. **ML Service** - 4-layer detection models with GPU acceleration
6. **File Storage (S3/MinIO)** - Encrypted uploads, evidence PDFs, heatmaps
7. **External Integrations** - WhatsApp, email, Wayback Machine, StopNCII.org

---

## Database Schema Design

### Core Tables

#### 1. Users Table
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(15) UNIQUE NOT NULL,
    email VARCHAR(255),
    language VARCHAR(10) DEFAULT 'en',
    state_region VARCHAR(100),
    trusted_contact_name VARCHAR(255),
    trusted_contact_email VARCHAR(255),
    role VARCHAR(20) DEFAULT 'victim',
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP
);
```

#### 2. Cases Table
```sql
CREATE TABLE cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    guest_session_id UUID,
    case_number VARCHAR(20) UNIQUE NOT NULL,
    content_type VARCHAR(20) NOT NULL,
    platform_found VARCHAR(50) NOT NULL,
    infringing_url TEXT,
    is_intimate BOOLEAN DEFAULT FALSE,
    status VARCHAR(30) DEFAULT 'open',
    language VARCHAR(10) DEFAULT 'en',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP
);
```

#### 3. Scan Results Table
```sql
CREATE TABLE scan_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE,
    file_name VARCHAR(255),
    file_size BIGINT,
    file_hash VARCHAR(64) NOT NULL,
    confidence DECIMAL(5,2) NOT NULL,
    verdict VARCHAR(20) NOT NULL,
    layer1_score INTEGER,
    layer2_score INTEGER,
    layer3_score INTEGER,
    layer4_score INTEGER,
    heatmap_url TEXT,
    metadata_analysis JSONB,
    scanned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### 4. Evidence Table
```sql
CREATE TABLE evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE,
    wayback_url TEXT,
    wayback_archived_at TIMESTAMP,
    sha256_seal VARCHAR(64),
    pdf_url TEXT,
    pdf_generated_at TIMESTAMP,
    dmca_notice_text TEXT,
    dmca_sent_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### 5. Takedown Requests Table
```sql
CREATE TABLE takedown_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE,
    platform VARCHAR(50) NOT NULL,
    platform_case_id VARCHAR(255),
    status VARCHAR(30) DEFAULT 'pending',
    submitted_at TIMESTAMP,
    resolved_at TIMESTAMP,
    response_time_hours INTEGER,
    escalation_count INTEGER DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### Additional Tables
- **user_sessions** - JWT token management
- **guest_sessions** - Guest scan credits
- **legal_resources** - Laws, NGO partners, lawyers
- **notifications** - User notifications
- **audit_logs** - Security audit trail

---

## API Endpoints Specification

### Authentication Endpoints
- `POST /api/v1/auth/send-otp` - Send OTP to phone
- `POST /api/v1/auth/verify-otp` - Verify OTP and create session
- `POST /api/v1/auth/guest` - Create guest session
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Invalidate session

### User Management
- `GET /api/v1/users/me` - Get current user profile
- `PATCH /api/v1/users/me` - Update user profile

### Case Management
- `POST /api/v1/cases` - Create new case
- `GET /api/v1/cases` - List user cases
- `GET /api/v1/cases/:id` - Get case details

### File Upload & Scan
- `POST /api/v1/scan/upload` - Upload file for scanning
- `POST /api/v1/scan/url` - Submit URL for scanning
- `GET /api/v1/scan/:id/status` - Get scan progress
- `GET /api/v1/scan/:id/result` - Get scan result

### Evidence Generation
- `POST /api/v1/evidence/:case_id/archive` - Archive to Wayback Machine
- `POST /api/v1/evidence/:case_id/generate-pdf` - Generate evidence PDF
- `POST /api/v1/evidence/:case_id/dmca` - Generate DMCA notice

### Takedown Management
- `POST /api/v1/takedown/:case_id/file` - File takedown request
- `GET /api/v1/takedown/:case_id/status` - Get takedown statuses
- `PUT /api/v1/takedown/:id/status` - Update status (webhook)

### Legal Resources
- `GET /api/v1/legal/laws` - Get applicable Indian laws
- `GET /api/v1/legal/ngo-partners` - Get verified NGOs
- `POST /api/v1/legal/share-with-ngo` - Share case with NGO
- `GET /api/v1/legal/lawyers` - Get lawyer network
- `POST /api/v1/legal/cybercrime-form` - Generate cybercrime form

### Dashboard
- `GET /api/v1/dashboard/stats` - User dashboard statistics

### WhatsApp Bot
- `POST /api/v1/whatsapp/webhook` - Incoming WhatsApp messages
- `POST /api/v1/whatsapp/send-result` - Send scan result via WhatsApp

### Admin
- `GET /api/v1/admin/cases` - List all cases (admin)
- `GET /api/v1/admin/analytics` - Platform analytics

---

## Authentication & Authorization

### Authentication Flow
1. User enters phone number
2. Backend generates 6-digit OTP (5 min expiry)
3. OTP sent via SMS (Twilio/MSG91)
4. User enters OTP
5. Backend verifies OTP
6. JWT access token generated (15 min expiry)
7. Refresh token generated (7 days expiry)
8. Session created in database

### Guest Mode
- Generate guest token (UUID)
- Guest session with 1 scan credit
- Token expires in 24 hours
- Prompt to create account after scan

### Authorization Levels
1. **Guest** - 1 free scan, limited features
2. **Victim** - Full case management, evidence generation
3. **Reporter** - Verification-focused workflow
4. **Admin** - Full platform access, analytics

---

## File Upload & Processing

### File Upload Flow
```
Frontend uploads file → FastAPI validates → Encrypt (AES-256) → Upload to S3 → Store metadata → Trigger background scan
```

### File Storage Strategy
- **Temporary Storage** - Uploaded files (72h auto-delete)
- **Evidence Storage** - PDFs, heatmaps (permanent)
- **Encryption** - AES-256 at rest, TLS 1.3 in transit

### Supported File Types
| Type | Extensions | Max Size |
|------|-----------|----------|
| Video | mp4, mov, avi, mkv, webm | 200MB |
| Image | jpg, jpeg, png, gif, webp | 50MB |
| Audio | mp3, wav, m4a, aac | 50MB |

---

## AI Detection Integration

### 4-Layer Detection Architecture

#### Layer 1: Face Inconsistency Analysis
- **Model:** CNN-based face landmark detector
- **Features:** Eye asymmetry, hairline boundary, jawline irregularity, blink patterns

#### Layer 2: GAN Fingerprint Detection
- **Model:** EfficientNet-B4 classifier
- **Features:** Frequency domain analysis, generator artifacts, upsampling patterns

#### Layer 3: Temporal Flickering Analysis
- **Model:** LSTM + Optical Flow
- **Features:** Frame-to-frame lighting, motion smoothness, flickering patterns

#### Layer 4: Metadata Forensics
- **Model:** Rule-based + ML classifier
- **Features:** Software detection, timestamp consistency, device fingerprinting

### Performance Targets
- **Single Image:** < 2 seconds
- **Video (30s):** < 15 seconds
- **Video (5min):** < 45 seconds
- **Concurrent Scans:** 50 simultaneous

---

## Evidence Generation System

### Evidence Package Components
1. **Wayback Machine Archive** - Automated URL snapshot
2. **SHA-256 Cryptographic Seal** - Court-admissible hash
3. **Evidence PDF** - Auto-generated report with all details
4. **DMCA Notice** - Pre-filled takedown notice template
5. **Cybercrime Form** - Pre-filled government complaint form

### PDF Generation
- Use ReportLab or WeasyPrint
- Include: scan results, heatmap, SHA-256, Wayback URL, legal provisions
- Upload to S3 for permanent storage

---

## Takedown Tracking System

### Supported Platforms
- YouTube, Instagram, TikTok, Pornhub, Google Search, Twitter/X, Telegram, Reddit

### Platform-Specific Workflows
Each platform has unique reporting process with:
- Direct form links
- Step-by-step instructions (Hindi/English)
- Expected response times
- Escalation procedures

### Auto-Escalation
- Track response time per platform
- Auto-escalate if no response within deadline
- Send reminders to user
- Suggest legal escalation after 3 failed attempts

### Resolution Certificate
- Generated when all platforms remove content
- Case archived
- Trusted contact notified
- Optional anonymized case sharing

---

## Legal Resources Management

### Cybercrime Portal Integration
- Pre-fill cybercrime.gov.in form with case data
- Auto-populate evidence PDF URL, SHA-256, applicable sections
- Guide user through submission process

### NGO Partners
- Verified network: iCall, Cyber Peace Foundation, Vandrevala Foundation
- One-click case sharing (with consent)
- Anonymized data only

### Lawyer Network
- Verified cyber law specialists
- Free initial consultation
- 24-hour response time
- DeepGuard referral fee model

---

## WhatsApp Bot Integration

### Bot Flow
```
User sends video → Download media → Create guest session → Submit scan → Run AI detection → Send result (confidence + heatmap) → Prompt to create account
```

### Supported Commands
- Send video/image for scan
- "status <case_number>" for case updates
- Help menu

### Implementation
- Twilio WhatsApp Business API
- Celery for async processing
- Auto-delete guest files after scan

---

## External Service Integrations

### 1. Wayback Machine API
- Archive infringing URLs
- Poll for archive completion
- Store permanent snapshot URL

### 2. StopNCII.org API
- Submit image hashes for cross-platform blocking
- Automatic hash submission for intimate content

### 3. SendGrid/AWS SES
- Transactional emails (OTP, notifications, status updates)
- Template-based emails for legal documents

### 4. Twilio
- SMS OTP delivery
- WhatsApp Business API for bot

---

## Security & Privacy

### Data Protection
- **Encryption:** AES-256 at rest, TLS 1.3 in transit
- **Data Retention:** Files 72h, Evidence 7 years, Audit logs 3 years
- **Access Control:** Role-based, least privilege
- **Compliance:** DPDP Act 2023, IT Act 2000

### Privacy Features
- Explicit consent for data sharing
- Right to deletion
- Anonymized NGO sharing
- Audit logging for all sensitive actions

### Security Measures
- Rate limiting (100 req/min per user)
- Input validation (Pydantic)
- Security headers (CSP, HSTS, X-Frame-Options)
- IP whitelisting for admin endpoints

---

## Deployment Architecture

### Infrastructure
- **Load Balancer:** AWS ALB or Nginx
- **Application:** Kubernetes (EKS/GKE) with 3+ replicas
- **Database:** AWS RDS PostgreSQL (Multi-AZ)
- **Cache:** AWS ElastiCache Redis
- **Storage:** AWS S3 with lifecycle policies
- **ML Service:** AWS SageMaker or on-prem GPU servers
- **Monitoring:** CloudWatch, Prometheus, Grafana

### Docker Configuration
- Multi-stage builds for optimization
- Separate containers for API and workers
- Health checks and readiness probes
- Resource limits and requests

### CI/CD Pipeline
- GitHub Actions for automated testing
- Docker image building and pushing to ECR
- Kubernetes deployment with rolling updates
- Automated rollback on failure

---

## Implementation Phases

### Phase 1: Foundation (Weeks 1-2)
- Set up FastAPI project structure
- Configure PostgreSQL database
- Implement user authentication (OTP)
- Create basic API endpoints
- Set up Redis and Celery

### Phase 2: Core Features (Weeks 3-4)
- File upload and encryption
- Case management system
- Basic scan result storage
- Evidence metadata tracking
- Takedown request creation

### Phase 3: AI Integration (Weeks 5-6)
- Integrate 4-layer detection models
- Set up ML inference service
- Implement heatmap generation
- SHA-256 hash calculation
- Performance optimization

### Phase 4: Evidence Generation (Weeks 7-8)
- Wayback Machine integration
- PDF generation system
- DMCA notice templates
- Cybercrime form pre-filling
- Evidence package assembly

### Phase 5: Takedown Tracking (Weeks 9-10)
- Platform-specific workflows
- Status tracking system
- Auto-escalation logic
- Resolution certificate generation
- Notification system

### Phase 6: Legal Resources (Weeks 11-12)
- Legal resources database
- NGO partner integration
- Lawyer network management
- Case sharing system
- Legal form generation

### Phase 7: WhatsApp Bot (Weeks 13-14)
- Twilio integration
- Bot flow implementation
- Media processing
- Result delivery
- Account creation prompts

### Phase 8: Testing & QA (Weeks 15-16)
- Unit tests
- Integration tests
- Load testing
- Security audit
- User acceptance testing

### Phase 9: Deployment (Weeks 17-18)
- Infrastructure setup
- CI/CD pipeline
- Staging deployment
- Production deployment
- Monitoring setup

### Phase 10: Launch & Support (Weeks 19-20)
- Beta launch
- User feedback collection
- Bug fixes
- Performance optimization
- Full launch

---

## Updated Requirements

### Additional Python Dependencies
```txt
# Existing
fastapi==0.115.6
uvicorn[standard]==0.32.1
python-dotenv==1.0.1
pydantic==2.10.4
pydantic-settings==2.7.0
httpx==0.28.1

# Database
sqlalchemy[asyncio]==2.0.25
asyncpg==0.29.0
alembic==1.13.1

# Authentication & Security
python-jose[cryptography]==3.3.0
passlib[bcrypt]==1.7.4
python-multipart==0.0.6

# Background Tasks
celery[redis]==5.3.6
redis==5.0.1

# File Storage
boto3==1.34.55
cryptography==41.0.7

# ML/AI
torch==2.1.2
torchvision==0.16.2
tensorflow==2.15.0
opencv-python==4.9.0.80
pillow==10.2.0

# PDF Generation
reportlab==4.0.9
weasyprint==60.1

# External APIs
twilio==8.11.0
sendgrid==6.11.0

# Monitoring
prometheus-fastapi-instrumentator==7.0.0

# Utilities
aiofiles==23.2.1
python-dateutil==2.8.2
pytz==2023.3
```

---

## Environment Variables

### Required Variables
```bash
# App
APP_NAME=DeepGuard AI API
APP_ENV=production
APP_VERSION=1.0.0

# Server
HOST=0.0.0.0
PORT=8000
WORKERS=4

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/deepguard
DATABASE_POOL_SIZE=20

# Redis
REDIS_URL=redis://localhost:6379/0

# Security
SECRET_KEY=your-secret-key
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=15
JWT_REFRESH_TOKEN_EXPIRE_DAYS=7

# CORS
ALLOWED_ORIGINS=https://deepguard.ai,https://www.deepguard.ai

# File Storage
S3_BUCKET=deepguard-uploads
S3_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your-access-key
AWS_SECRET_ACCESS_KEY=your-secret-key

# SMS/WhatsApp
TWILIO_ACCOUNT_SID=your-sid
TWILIO_AUTH_TOKEN=your-token
TWILIO_PHONE_NUMBER=+919876543210

# Email
SENDGRID_API_KEY=your-sendgrid-key
FROM_EMAIL=noreply@deepguard.ai

# ML Service
ML_SERVICE_URL=http://ml-service:8001
GPU_ENABLED=true

# External APIs
STOPNCII_API_KEY=your-stopncii-key
```

---

## Conclusion

This document provides a comprehensive blueprint for building the DeepGuard AI backend. The architecture is designed for scalability, security, and compliance with Indian data protection laws. The phased implementation approach allows for incremental development and testing.

**Next Steps:**
1. Review and approve this architecture
2. Set up development environment
3. Begin Phase 1 implementation
4. Establish code review process
5. Set up CI/CD pipeline

**Estimated Timeline:** 20 weeks for full implementation and launch.

---

*Document prepared for DeepGuard AI backend development team*
