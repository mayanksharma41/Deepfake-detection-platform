# DeepGuard AI - Backend Implementation Plan
**Comprehensive Backend Architecture for Audio Deepfake Detection, Legal Assistant, Blockchain Evidence Vault, Cybercrime Integration, and Source Tracing**

---

## Assumptions Made

Since specific requirements weren't provided, I've made these assumptions for a realistic MVP:

- **Cloud Provider**: AWS (widely available in India, good GPU options)
- **Budget**: Moderate ($200-500/month for MVP)
- **ML Approach**: Pre-trained models initially, custom training for v2
- **LLM**: OpenAI GPT-4o for accuracy (can swap to open-source)
- **Blockchain**: Polygon Mumbai testnet (free) → mainnet later
- **Database**: PostgreSQL + MongoDB + Pinecone (vector DB)
- **Authentication**: JWT with email/password
- **Cybercrime API**: Web scraping + form automation (no official API access)
- **Timeline**: 24-30 hours of development time
- **MVP Strategy**: All features with basic functionality, enhanced in v2

---

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Technology Stack](#technology-stack)
3. [Database Schema](#database-schema)
4. [API Endpoints](#api-endpoints)
5. [Implementation Timeline](#implementation-timeline)
6. [Cost Estimates](#cost-estimates)

Detailed implementation guides for each feature are in separate files:
- `AUDIO_DETECTION_GUIDE.md` - Voice/Audio Deepfake Detection
- `LEGAL_CHATBOT_GUIDE.md` - AI-Powered Legal Assistant
- `BLOCKCHAIN_GUIDE.md` - Immutable Evidence Vault
- `CYBERCRIME_GUIDE.md` - Cybercrime.gov.in Integration
- `SOURCE_ATTRIBUTION_GUIDE.md` - Deepfake Source Tracing

---

## System Architecture

### High-Level Architecture

```
Frontend (React) → API Gateway (FastAPI) → Microservices → ML/LLM/Blockchain → Data Layer
```

**Services:**
1. **API Gateway** - Authentication, rate limiting, request routing
2. **Audio/Video Detection Service** - GPU-accelerated ML inference
3. **Legal AI Chatbot Service** - RAG with Pinecone + OpenAI
4. **Blockchain Service** - Polygon smart contract interactions
5. **Cybercrime Integration Service** - Form automation & tracking

**Data Layer:**
- PostgreSQL (Users, Cases, Detection Results)
- MongoDB (Evidence Reports, Chat History)
- Pinecone (Vector embeddings for RAG)
- S3/MinIO (File storage)
- Redis (Caching)

---

## Technology Stack

### Backend Framework
- **FastAPI** 0.115.6 - Async API framework
- **Uvicorn** 0.32.1 - ASGI server
- **SQLAlchemy** 2.0+ - Async ORM for PostgreSQL
- **Motor** 3.3+ - Async MongoDB driver
- **Pydantic** 2.10.4 - Data validation

### Machine Learning
- **PyTorch** 2.1+ - ML framework with GPU support
- **Librosa** 0.10+ - Audio processing
- **OpenCV** 4.8+ - Video/image processing
- **Wav2Vec 2.0** - Audio deepfake detection
- **EfficientNet** - Video deepfake detection (existing)

### AI/LLM
- **OpenAI GPT-4o** - LLM for legal chatbot
- **Pinecone** - Vector database for RAG
- **text-embedding-3-small** - Embeddings
- **Llama 3 70B** - Alternative self-hosted option

### Blockchain
- **Polygon Mumbai** - Testnet (free) → Mainnet
- **Web3.py** 6.11+ - Python Ethereum library
- **Solidity** 0.8.20+ - Smart contracts
- **IPFS** - Decentralized file storage

### Databases
- **PostgreSQL** 15+ - Relational data
- **MongoDB** 6.0+ - Document storage
- **Pinecone** - Vector embeddings
- **Redis** 7.0+ - Caching

### Infrastructure
- **Docker** - Containerization
- **Docker Compose** - Local development
- **Nginx** - Reverse proxy
- **AWS** - Production cloud provider

---

## Database Schema

### PostgreSQL Tables

```sql
-- Users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    phone VARCHAR(20),
    language VARCHAR(10) DEFAULT 'en',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Cases
CREATE TABLE cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    case_number VARCHAR(50) UNIQUE NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    media_type VARCHAR(20) NOT NULL,
    file_url VARCHAR(500),
    file_hash VARCHAR(64) NOT NULL,
    file_size BIGINT,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Detection Results
CREATE TABLE detection_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id),
    verdict VARCHAR(20) NOT NULL,
    confidence DECIMAL(5,2) NOT NULL,
    face_inconsistency_score DECIMAL(5,2),
    gan_fingerprint_score DECIMAL(5,2),
    audio_spectral_score DECIMAL(5,2),
    voice_biometric_score DECIMAL(5,2),
    source_attribution JSONB,
    heatmap_url VARCHAR(500),
    waveform_url VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Blockchain Evidence
CREATE TABLE blockchain_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id),
    transaction_hash VARCHAR(66) UNIQUE NOT NULL,
    network VARCHAR(20) NOT NULL,
    contract_address VARCHAR(42) NOT NULL,
    token_id BIGINT,
    ipfs_hash VARCHAR(64),
    metadata JSONB,
    qr_code_url VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Cybercrime Complaints
CREATE TABLE cybercrime_complaints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id),
    complaint_number VARCHAR(50) UNIQUE,
    complaint_status VARCHAR(50) DEFAULT 'submitted',
    portal_reference VARCHAR(100),
    submitted_at TIMESTAMP,
    response_data JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### MongoDB Collections

```javascript
// Evidence Reports
{
  case_id: UUID,
  user_id: UUID,
  report_type: String,
  content: { summary, detection_details, legal_provisions },
  attachments: [{ type, url, hash }],
  archived_urls: [{ platform, original_url, archived_url }],
  generated_at: Date
}

// Chat History
{
  user_id: UUID,
  session_id: UUID,
  language: String,
  messages: [{ role, content, timestamp, citations }],
  context: { topic, case_id, legal_domain },
  created_at: Date
}

// Legal Documents (for RAG)
{
  title: String,
  content: String,
  source: String,
  section: String,
  language: String,
  embedding: Array,
  metadata: { jurisdiction, last_updated }
}
```

---

## API Endpoints

### Base URL
- Development: `http://localhost:8000/api/v1`
- Production: `https://api.deepguard.ai/api/v1`

### Authentication
```
POST   /auth/register
POST   /auth/login
POST   /auth/logout
GET    /auth/me
```

### Detection
```
POST   /detect/upload
POST   /detect/video/analyze
POST   /detect/audio/analyze          (NEW)
POST   /detect/image/analyze
POST   /detect/source/attribution     (NEW)
GET    /detect/results/{case_id}
GET    /detect/history
```

### Evidence & Blockchain
```
POST   /evidence/generate-pdf
POST   /evidence/archive-url
POST   /blockchain/store-evidence     (NEW)
GET    /blockchain/verify/{tx_hash}
POST   /blockchain/mint-nft
GET    /blockchain/status/{case_id}
```

### Legal Chatbot (NEW)
```
POST   /chatbot/session
POST   /chatbot/message
GET    /chatbot/history/{session_id}
GET    /chatbot/languages
POST   /chatbot/query-legal
```

### Cybercrime Integration (NEW)
```
POST   /cybercrime/prefill-fir
POST   /cybercrime/submit-fir
GET    /cybercrime/status/{complaint_number}
POST   /cybercrime/escalate
GET    /cybercrime/portal-status
```

---

## Implementation Timeline

### 24-Hour Breakdown

**Hours 1-2: Project Setup & Infrastructure**
- FastAPI project structure
- PostgreSQL, MongoDB, Redis setup
- Docker Compose configuration
- Environment variables
- S3/MinIO file storage

**Hours 3-4: Database Schema & Models**
- Create PostgreSQL tables
- SQLAlchemy async models
- MongoDB collections
- Database migrations (Alembic)
- Seed data

**Hours 5-6: Authentication & User Management**
- JWT authentication
- User registration/login
- Password hashing
- Email verification
- Profile management

**Hours 7-8: File Upload & Storage**
- File upload endpoint
- S3/MinIO integration
- File validation
- SHA-256 hashing
- Case creation

**Hours 9-10: Video Deepfake Detection**
- Integrate existing frontend logic
- ML model loading
- Video frame extraction
- Face analysis
- Result storage

**Hours 11-12: Audio Deepfake Detection (NEW)**
- Audio preprocessing
- Wav2Vec 2.0 integration
- MFCC/spectral features
- Voice biometrics
- Waveform visualization

**Hours 13-14: Legal Chatbot (NEW)**
- OpenAI integration
- Legal document ingestion
- Pinecone vector DB
- RAG query service
- Multi-language support
- Chat session management

**Hours 15-16: Blockchain Evidence Vault (NEW)**
- Solidity smart contract
- Deploy to Polygon Mumbai
- IPFS integration
- Blockchain service
- QR code generation
- Evidence storage

**Hours 17-18: Cybercrime Integration (NEW)**
- Form scraping service
- Pre-fill form endpoint
- Playwright automation
- Status tracking
- PDF generation

**Hours 19-20: Source Tracing (NEW)**
- GAN fingerprint extraction
- Deepfake tool database
- Source attribution
- Pattern matching
- Attribution reports

**Hours 21-22: API Integration & Testing**
- Connect all services
- Error handling
- Logging/monitoring
- Integration tests
- Endpoint testing

**Hours 23-24: Documentation & Deployment**
- API documentation (Swagger)
- Deployment scripts
- CI/CD pipeline
- Staging deployment
- Final testing

---

## Cost Estimates

### Monthly Costs (AWS)

| Service | Specification | Cost (USD) |
|---------|---------------|------------|
| ECS Fargate | 2 vCPU, 4GB RAM, 24/7 | $70 |
| RDS PostgreSQL | db.t3.micro | $15 |
| MongoDB (self-hosted) | EC2 t3.small | $20 |
| ElastiCache Redis | cache.t3.micro | $12 |
| S3 Storage | 100GB | $2.30 |
| CloudFront | CDN | $10 |
| Load Balancer | ALB | $18 |
| GPU Instance (ml.g4dn.xlarge) | On-demand for ML | $0.526/hour |
| OpenAI API | GPT-4o + embeddings | $50-100 |
| Pinecone | Vector DB | $70 |
| **Total (without GPU)** | | **~$217/month** |
| **Total (with GPU 100hrs/mo)** | | **~$270/month** |

### Blockchain Costs

- **Polygon Mumbai Testnet**: FREE
- **Polygon Mainnet**: ~$0.01-0.10 per transaction
- **IPFS (Pinata)**: Free tier (1GB) or $5/month

### Additional Costs

- **Domain**: $12/year
- **SSL Certificate**: FREE (Let's Encrypt)
- **Monitoring**: Datadog $15/month (optional)

---

## Updated Backend Requirements

Add to `backend/requirements.txt`:

```txt
# Core
fastapi==0.115.6
uvicorn[standard]==0.32.1
python-dotenv==1.0.1
pydantic==2.10.4
pydantic-settings==2.7.0
httpx==0.28.1

# Database
sqlalchemy[asyncio]==2.0.23
asyncpg==0.29.0
alembic==1.13.0
motor==3.3.2
redis==5.0.1

# Authentication
python-jose[cryptography]==3.3.0
passlib[bcrypt]==1.7.4
python-multipart==0.0.6

# ML/AI
torch==2.1.0
transformers==4.35.0
librosa==0.10.0
soundfile==0.12.1
opencv-python==4.8.1.78
scipy==1.11.4
scikit-learn==1.3.2
scikit-image==0.22.0
numpy==1.24.3

# LLM/RAG
openai==1.6.0
langchain==0.1.0
langchain-openai==0.0.2
langchain-community==0.0.10
pinecone-client==2.2.4
langdetect==1.0.9

# Blockchain
web3==6.11.0
ipfshttpclient==0.7.0

# Cybercrime Integration
playwright==1.40.0
beautifulsoup4==4.12.2
aiohttp==3.9.0
selenium==4.15.0

# Utilities
qrcode==7.4.2
pillow==10.1.0
matplotlib==3.8.2
pandas==2.1.3
aiofiles==23.2.1

# Monitoring
prometheus-client==0.19.0
```

---

## Environment Variables

Add to `backend/.env`:

```bash
# App
APP_NAME=DeepGuard AI API
APP_ENV=development
APP_VERSION=0.1.0

# Server
HOST=127.0.0.1
PORT=8000

# CORS
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000

# Security
SECRET_KEY=your_secret_key_here
ENCRYPTION_KEY=your_encryption_key_here

# Database
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/deepguard
MONGODB_URL=mongodb://localhost:27017
REDIS_URL=redis://localhost:6379

# S3/MinIO
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=us-east-1
S3_BUCKET=deepguard-evidence
MINIO_ENDPOINT=localhost:9000

# OpenAI
OPENAI_API_KEY=your_openai_api_key

# Pinecone
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_ENVIRONMENT=us-east-1-aws
PINECONE_INDEX=legal-documents-embeddings

# Blockchain
POLYGON_RPC_URL=https://rpc-mumbai.maticvigil.com
BLOCKCHAIN_PRIVATE_KEY=your_private_key
CONTRACT_ADDRESS=your_contract_address
IPFS_URL=https://ipfs.infura.io:5001

# Cybercrime
CYBERCRIME_BASE_URL=https://cybercrime.gov.in
```

---

## Next Steps

1. **Review this plan** and adjust assumptions based on your requirements
2. **Answer the clarifying questions** I asked earlier for a more tailored plan
3. **Set up the backend project structure** using the provided timeline
4. **Implement features sequentially** following the 24-hour breakdown
5. **Deploy to staging** for testing before production

---

## Detailed Implementation Guides

See these files for detailed implementation of each feature:

- **AUDIO_DETECTION_GUIDE.md** - Complete guide for audio deepfake detection
- **LEGAL_CHATBOT_GUIDE.md** - Multi-language legal assistant implementation
- **BLOCKCHAIN_GUIDE.md** - Evidence vault smart contracts & integration
- **CYBERCRIME_GUIDE.md** - Cybercrime.gov.in form automation
- **SOURCE_ATTRIBUTION_GUIDE.md** - GAN fingerprinting & source tracing

---

**Created**: 2026-04-17
**Version**: 1.0
**Status**: Draft - Pending Review
