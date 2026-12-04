# DeepGuard AI - Platform Takedown & Tracker System
## Detailed Implementation Plan

---

## Executive Summary

This document outlines the comprehensive implementation of an automated platform takedown and tracking system for DeepGuard AI. The system follows a 4-component workflow (A-D) with intelligent decision points for platform response handling, ensuring victims can efficiently report, track, and escalate deepfake content across multiple platforms.

---

## System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     USER INTERFACE (React)                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │ Auto-Detect│ │Guided Report│ │StopNCII  │ │Live Tracker│     │
│  │  (URL Input)│ │  (Step-by-Step)│ │(Hash Submit)│ │(Dashboard) │    │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘       │
└───────┼────────────┼────────────┼────────────┼─────────────────┘
        │            │            │            │
        ▼            ▼            ▼            ▼
┌─────────────────────────────────────────────────────────────────┐
│                    BACKEND API (FastAPI)                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │/takedown/    │  │/takedown/    │  │/takedown/    │          │
│  │detect-platform│ │create-report │ │submit-hash   │          │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘          │
│         │                  │                  │                  │
│  ┌──────┴──────┐  ┌───────┴──────┐  ┌───────┴──────┐          │
│  │Platform     │  │Reporting     │  │StopNCII      │          │
│  │Detector     │  │Service       │  │Integration   │          │
│  └─────────────┘  └──────────────┘  └──────────────┘          │
│         │                  │                  │                  │
│         └──────────────────┼──────────────────┘                  │
│                            ▼                                     │
│  ┌──────────────────────────────────────────────────┐          │
│  │            TAKEDOWN WORKFLOW ENGINE                │          │
│  │  (Status Tracking, Escalation, Decision Logic)    │          │
│  └───────────────────────┬──────────────────────────┘          │
└──────────────────────────┼─────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    DATABASE (PostgreSQL)                        │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │Cases     │  │Takedown  │  │Platform  │  │Escalation│       │
│  │          │  │Reports   │  │Responses │  │          │       │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘       │
└─────────────────────────────────────────────────────────────────┘
```

---

## Component A: Platform Auto-Detection

### Purpose
Automatically identify the platform from a user-submitted URL and load platform-specific removal processes.

### Technical Implementation

#### 1. Platform Detection Service
**File:** `backend/app/services/platform_detector.py`

```python
class PlatformDetector:
    """Detects platform from URL using pattern matching"""
    
    PLATFORM_PATTERNS = {
        "youtube": [r"youtube\.com", r"youtu\.be"],
        "instagram": [r"instagram\.com"],
        "tiktok": [r"tiktok\.com"],
        "pornhub": [r"pornhub\.com"],
        "twitter": [r"twitter\.com", r"x\.com"],
        "telegram": [r"telegram\.org", r"t\.me"],
        "reddit": [r"reddit\.com"],
        "google": [r"google\.", r"google\.com"],
        "facebook": [r"facebook\.com", r"fb\.com"],
        "snapchat": [r"snapchat\.com"],
    }
    
    def detect_platform(self, url: str) -> PlatformInfo:
        """Parse URL and return platform info"""
        
    def get_platform_config(self, platform_id: str) -> PlatformConfig:
        """Return platform-specific configuration"""
```

#### 2. Platform Configuration Database
**New Table:** `platform_configs`

```sql
CREATE TABLE platform_configs (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    base_url_patterns TEXT[] NOT NULL,
    removal_method VARCHAR(100) NOT NULL,
    expected_response_hours INTEGER,
    is_urgent BOOLEAN DEFAULT FALSE,
    reporting_form_url TEXT,
    escalation_email TEXT,
    legal_escalation_url TEXT,
    navigation_steps JSONB,  -- Step-by-step instructions
    hindi_labels JSONB,      -- Hindi translations
    created_at TIMESTAMP DEFAULT NOW()
);
```

#### 3. API Endpoint
**Endpoint:** `POST /api/v1/takedown/detect-platform`

**Request:**
```json
{
  "url": "https://instagram.com/reel/xyz123"
}
```

**Response:**
```json
{
  "platform_id": "instagram",
  "platform_name": "Instagram",
  "removal_method": "Non-Consensual Intimacy Report",
  "expected_response_hours": 72,
  "is_urgent": false,
  "reporting_form_url": "https://help.instagram.com/...",
  "navigation_steps": [
    {"step": 1, "en": "Tap three dots", "hi": "तीन बिंदु टैप करें"},
    ...
  ]
}
```

### Implementation Order
1. Create `platform_configs` table and seed with 8+ platforms
2. Implement `PlatformDetector` service
3. Add API endpoint for platform detection
4. Update frontend Takedown.tsx to use API instead of static data

---

## Component B: Step-by-Step Guided Reporting

### Purpose
Provide platform-specific, guided reporting with navigation paths, annotated screenshots, pre-filled templates, and time estimates.

### Technical Implementation

#### 1. Reporting Service
**File:** `backend/app/services/reporting_service.py`

```python
class ReportingService:
    """Manages takedown report creation and tracking"""
    
    def create_takedown_report(self, case_id: str, platform_id: str) -> TakedownReport:
        """Create a new takedown report linked to a case"""
        
    def get_reporting_template(self, platform_id: str, case_data: dict) -> ReportTemplate:
        """Generate pre-filled report template for the platform"""
        
    def get_navigation_guide(self, platform_id: str, language: str) -> NavigationGuide:
        """Return step-by-step navigation with screenshot references"""
```

#### 2. Takedown Report Database Model
**New Table:** `takedown_reports`

```sql
CREATE TABLE takedown_reports (
    id VARCHAR(36) PRIMARY KEY,
    case_id VARCHAR(36) NOT NULL REFERENCES cases(id),
    platform_id VARCHAR(50) NOT NULL REFERENCES platform_configs(id),
    content_url TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',  -- pending, submitted, under_review, resolved, rejected
    submitted_at TIMESTAMP,
    platform_response_at TIMESTAMP,
    platform_ticket_id TEXT,
    evidence_report_url TEXT,
    report_template_json JSONB,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

#### 3. Navigation Steps with Screenshots
**New Table:** `platform_screenshots`

```sql
CREATE TABLE platform_screenshots (
    id VARCHAR(36) PRIMARY KEY,
    platform_id VARCHAR(50) REFERENCES platform_configs(id),
    step_number INTEGER NOT NULL,
    screenshot_url TEXT NOT NULL,
    annotation_text TEXT,
    hotspots JSONB,  -- Clickable areas on screenshot
    created_at TIMESTAMP DEFAULT NOW()
);
```

#### 4. API Endpoints

**Endpoint:** `POST /api/v1/takedown/reports`
```json
{
  "case_id": "uuid",
  "platform_id": "instagram",
  "content_url": "https://instagram.com/reel/xyz"
}
```

**Endpoint:** `GET /api/v1/takedown/reports/{id}`
- Returns full report with navigation steps

**Endpoint:** `GET /api/v1/takedown/navigation/{platform_id}`
- Returns step-by-step guide with screenshot URLs

### Implementation Order
1. Create `takedown_reports` table
2. Implement `ReportingService`
3. Add API endpoints for report creation and retrieval
4. Store navigation steps and screenshot references in database
5. Update frontend to display guided reporting with screenshots
6. Add Hindi/English language toggle support

---

## Component C: StopNCII Hash Submission

### Purpose
For intimate/sexual content, automatically submit image hashes to StopNCII.org to enable cross-platform blocking.

### Technical Implementation

#### 1. StopNCII Integration Service
**File:** `backend/app/services/stopncii_service.py`

```python
class StopNCIIService:
    """Integrates with StopNCII.org for hash submission"""
    
    async def submit_hash(self, case_id: str, image_url: str) -> StopNCIIResponse:
        """Submit image hash to StopNCII database"""
        
    def check_hash_status(self, hash_id: str) -> HashStatus:
        """Check status of submitted hash"""
        
    def generate_perceptual_hash(self, image_data: bytes) -> str:
        """Generate perceptual hash using ImageHash library"""
```

#### 2. Hash Submission Database Model
**New Table:** `stopncii_submissions`

```sql
CREATE TABLE stopncii_submissions (
    id VARCHAR(36) PRIMARY KEY,
    case_id VARCHAR(36) NOT NULL REFERENCES cases(id),
    takedown_report_id VARCHAR(36) REFERENCES takedown_reports(id),
    image_hash VARCHAR(64) NOT NULL,  -- SHA-256 or perceptual hash
    stopncii_case_id TEXT,
    status VARCHAR(50) DEFAULT 'pending',  -- pending, submitted, verified, blocked
    submitted_at TIMESTAMP,
    verified_at TIMESTAMP,
    cross_platform_blocked BOOLEAN DEFAULT FALSE,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);
```

#### 3. Integration with StopNCII API

**Note:** StopNCII.org may not have a public API. Alternative approaches:
- Direct users to StopNCII.org with pre-filled information
- Use email-based submission
- Partner with StopNCII for API access

**Fallback Implementation:**
```python
async def submit_hash(self, case_id: str, image_url: str):
    """Generate hash and prepare submission data"""
    # 1. Download image
    # 2. Generate perceptual hash
    # 3. Store in database
    # 4. Provide user with direct link to StopNCII with pre-filled form
    return {
        "hash": "abc123...",
        "stopncii_url": "https://stopncii.org/submit?hash=...",
        "status": "ready_for_submission"
    }
```

#### 4. API Endpoints

**Endpoint:** `POST /api/v1/takedown/stopncii/submit`
```json
{
  "case_id": "uuid",
  "image_url": "https://..."
}
```

**Endpoint:** `GET /api/v1/takedown/stopncii/status/{submission_id}`

### Implementation Order
1. Research StopNCII.org API availability
2. Create `stopncii_submissions` table
3. Implement hash generation using `ImageHash` library
4. Build StopNCII service (with fallback if no API)
5. Add API endpoints
6. Update frontend to show hash submission status
7. Add cross-platform blocking status tracking

---

## Component D: Progress Tracker Dashboard

### Purpose
Flight-tracker style dashboard showing all active reports with platform name, date filed, current status, and next required action.

### Technical Implementation

#### 1. Tracker Service
**File:** `backend/app/services/tracker_service.py`

```python
class TrackerService:
    """Manages takedown report tracking and status updates"""
    
    def get_user_reports(self, user_id: str) -> List[TakedownReport]:
        """Get all takedown reports for a user"""
        
    def get_report_status(self, report_id: str) -> ReportStatus:
        """Get detailed status including next action"""
        
    def update_report_status(self, report_id: str, status: str, notes: str = None):
        """Update report status from platform response"""
        
    def get_next_action(self, report: TakedownReport) -> NextAction:
        """Calculate next required action based on status and timeline"""
```

#### 2. Status Tracking Logic

**Status Flow:**
```
pending → submitted → under_review → resolved
                    ↘ rejected → appeal_pending → appeal_submitted
                    ↘ no_response → escalation_pending → escalation_submitted
```

**Next Action Calculation:**
```python
def get_next_action(report):
    hours_since_submission = (now - report.submitted_at).total_seconds() / 3600
    platform = get_platform_config(report.platform_id)
    
    if report.status == 'pending':
        return NextAction(action="submit_report", urgency="high")
    
    elif report.status == 'submitted':
        if hours_since_submission > platform.expected_response_hours:
            return NextAction(action="escalate", urgency="high")
        else:
            return NextAction(action="wait", urgency="normal")
    
    elif report.status == 'under_review':
        return NextAction(action="wait", urgency="normal")
    
    elif report.status == 'rejected':
        return NextAction(action="appeal", urgency="high")
    
    elif report.status == 'resolved':
        return NextAction(action="download_certificate", urgency="low")
```

#### 3. API Endpoints

**Endpoint:** `GET /api/v1/takedown/tracker/reports`
```json
[
  {
    "id": "uuid",
    "platform_name": "Instagram",
    "platform_color": "#E1306C",
    "filed_date": "2026-04-08",
    "status": "under_review",
    "status_display": "Under Review",
    "next_action": "Follow up if no response by Apr 11",
    "urgency": "normal",
    "ticket_id": "IG-123456"
  }
]
```

**Endpoint:** `PATCH /api/v1/takedown/reports/{id}/status`
```json
{
  "status": "resolved",
  "platform_ticket_id": "IG-123456",
  "notes": "Content removed successfully"
}
```

#### 4. Frontend Dashboard UI
**Features:**
- Card-based layout for each report
- Color-coded status indicators
- Countdown timers for response deadlines
- Next action prominently displayed
- Filter by status/platform
- Sort by date/urgency

### Implementation Order
1. Implement `TrackerService`
2. Add status update API endpoint
3. Build dashboard UI components
4. Add real-time status polling or WebSocket
5. Implement next action calculation logic
6. Add filtering and sorting

---

## Decision Point: Platform Response Handling

### Purpose
Intelligent decision logic to handle different platform responses and trigger appropriate actions.

### Technical Implementation

#### 1. Decision Engine
**File:** `backend/app/services/decision_engine.py`

```python
class DecisionEngine:
    """Handles platform response decisions"""
    
    def evaluate_platform_response(self, report: TakedownReport, response: PlatformResponse) -> Decision:
        """Evaluate platform response and determine next action"""
        
    def handle_content_removed(self, report: TakedownReport):
        """Generate removal certificate, mark case resolved"""
        
    def handle_no_response(self, report: TakedownReport):
        """Trigger escalation reminder, unlock escalation options"""
        
    def handle_rejection(self, report: TakedownReport):
        """Show guided appeal process, activate legal escalation"""
```

#### 2. Platform Response Database Model
**New Table:** `platform_responses`

```sql
CREATE TABLE platform_responses (
    id VARCHAR(36) PRIMARY KEY,
    takedown_report_id VARCHAR(36) NOT NULL REFERENCES takedown_reports(id),
    response_type VARCHAR(50) NOT NULL,  -- removed, no_response, rejected
    response_text TEXT,
    response_timestamp TIMESTAMP,
    decision VARCHAR(50),  -- resolve, escalate, appeal
    escalation_triggered BOOLEAN DEFAULT FALSE,
    appeal_guided BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);
```

#### 3. Escalation Database Model
**New Table:** `escalations`

```sql
CREATE TABLE escalations (
    id VARCHAR(36) PRIMARY KEY,
    takedown_report_id VARCHAR(36) NOT NULL REFERENCES takedown_reports(id),
    escalation_type VARCHAR(50) NOT NULL,  -- internal_escalation, legal_escalation
    status VARCHAR(50) DEFAULT 'pending',
    escalated_to TEXT,  -- Email or department
    escalation_date TIMESTAMP,
    resolved_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);
```

#### 4. Decision Logic Flow

```
Platform Response Received
         │
         ▼
┌─────────────────┐
│ Response Type?  │
└────────┬────────┘
         │
    ┌────┴────┬────────────┐
    ▼         ▼            ▼
┌──────┐  ┌──────┐   ┌──────────┐
│Removed│  │No    │   │Rejected  │
│      │  │Response│  │          │
└──┬───┘  └──┬───┘   └────┬─────┘
   │         │            │
   ▼         ▼            ▼
Generate  Trigger      Show Appeal
Certificate Escalation  + Legal
          Reminder     Escalation
   │         │            │
   └─────────┴────────────┘
             │
             ▼
      Update Report Status
```

#### 5. API Endpoints

**Endpoint:** `POST /api/v1/takedown/decision/evaluate`
```json
{
  "report_id": "uuid",
  "response_type": "removed",
  "response_text": "Content has been removed"
}
```

**Endpoint:** `POST /api/v1/takedown/escalate`
```json
{
  "report_id": "uuid",
  "escalation_type": "legal_escalation",
  "notes": "Platform rejected without valid reason"
}
```

### Implementation Order
1. Create `platform_responses` and `escalations` tables
2. Implement `DecisionEngine` service
3. Add decision evaluation API endpoint
4. Add escalation API endpoint
5. Implement removal certificate generation
6. Build appeal guidance UI
7. Add escalation workflow in LangGraph

---

## Notification System (WhatsApp/Email Alerts)

### Purpose
Automatically send status updates and reminders via email and WhatsApp.

### Technical Implementation

#### 1. Notification Service
**File:** `backend/app/services/notification_service.py`

```python
class NotificationService:
    """Sends notifications via email and WhatsApp"""
    
    async def send_status_update(self, report: TakedownReport):
        """Send status update notification"""
        
    async def send_escalation_reminder(self, report: TakedownReport):
        """Send reminder when deadline passed"""
        
    async def send_rejection_alert(self, report: TakedownReport):
        """Send alert when platform rejects report"""
        
    async def send_resolution_certificate(self, report: TakedownReport):
        """Send certificate when content removed"""
```

#### 2. Notification Templates

**Email Templates:**
- Status update (submitted, under_review, resolved)
- Escalation reminder (deadline passed)
- Rejection alert with appeal guidance
- Resolution certificate

**WhatsApp Messages:**
- Short status updates
- Deadline reminders
- Action required alerts

#### 3. Integration

**Email:** Use existing `triggerEmail` function or upgrade to SendGrid/SES
**WhatsApp:** Use Twilio WhatsApp Business API or similar

#### 4. Notification Triggers

```python
NOTIFICATION_TRIGGERS = {
    "report_submitted": "status_update",
    "status_changed": "status_update",
    "deadline_passed": "escalation_reminder",
    "report_rejected": "rejection_alert",
    "content_removed": "resolution_certificate"
}
```

### Implementation Order
1. Implement `NotificationService`
2. Create email templates
3. Integrate Twilio for WhatsApp (optional)
4. Add notification triggers in status update logic
5. Add user notification preferences

---

## Complete User Flow

### Step 1: User Submits URL
```
User → Paste URL → Platform Auto-Detection (Component A)
```

### Step 2: Guided Reporting
```
User → View Platform Steps → Follow Navigation → Submit Report (Component B)
```

### Step 3: StopNCII Hash (if intimate content)
```
System → Detect Intimate Content → Generate Hash → Submit to StopNCII (Component C)
```

### Step 4: Progress Tracking
```
User → View Dashboard → Monitor Status → Receive Updates (Component D)
```

### Step 5: Platform Response Decision
```
Platform → Responds → Decision Engine Evaluates → Action Taken
```

### Step 6: Escalation (if needed)
```
User → Escalate Report → Legal Path Activated → Follow-up
```

---

## Database Schema Summary

### New Tables Required

1. **platform_configs** - Platform configurations and reporting instructions
2. **takedown_reports** - Takedown report tracking
3. **platform_screenshots** - Screenshot references for guided reporting
4. **stopncii_submissions** - StopNCII hash submissions
5. **platform_responses** - Platform response tracking
6. **escalations** - Escalation records

### Existing Tables to Extend

1. **cases** - Add takedown-related fields (if not already present)
2. **users** - Add notification preferences

---

## API Endpoints Summary

### Platform Detection
- `POST /api/v1/takedown/detect-platform` - Detect platform from URL
- `GET /api/v1/takedown/platforms` - List all supported platforms

### Reporting
- `POST /api/v1/takedown/reports` - Create takedown report
- `GET /api/v1/takedown/reports/{id}` - Get report details
- `GET /api/v1/takedown/navigation/{platform_id}` - Get navigation guide
- `GET /api/v1/takedown/template/{platform_id}` - Get report template

### StopNCII
- `POST /api/v1/takedown/stopncii/submit` - Submit hash
- `GET /api/v1/takedown/stopncii/status/{id}` - Get submission status

### Tracker
- `GET /api/v1/takedown/tracker/reports` - Get user's reports
- `PATCH /api/v1/takedown/reports/{id}/status` - Update report status

### Decision & Escalation
- `POST /api/v1/takedown/decision/evaluate` - Evaluate platform response
- `POST /api/v1/takedown/escalate` - Escalate report
- `GET /api/v1/takedown/appeal-guide/{platform_id}` - Get appeal guidance

---

## Frontend Components Required

1. **PlatformDetector** - URL input with auto-detection
2. **GuidedReporting** - Step-by-step reporting with screenshots
3. **StopNCIIWidget** - Hash submission status
4. **TrackerDashboard** - Flight-tracker style dashboard
5. **ReportCard** - Individual report card component
6. **DecisionModal** - Platform response decision UI
7. **EscalationForm** - Escalation submission form
8. **AppealGuide** - Guided appeal process

---

## Implementation Priority Order

### Phase 1: Foundation (Week 1)
1. Create database schema (all new tables)
2. Implement platform detector service
3. Seed platform configurations
4. Add platform detection API endpoint

### Phase 2: Reporting (Week 2)
1. Implement reporting service
2. Add takedown report creation API
3. Build guided reporting UI
4. Add navigation steps with screenshots

### Phase 3: StopNCII (Week 2-3)
1. Research StopNCII API
2. Implement hash generation
3. Build StopNCII service
4. Add hash submission API
5. Create StopNCII UI widget

### Phase 4: Tracking (Week 3)
1. Implement tracker service
2. Add tracker API endpoints
3. Build dashboard UI
4. Implement status polling

### Phase 5: Decision Engine (Week 4)
1. Implement decision engine
2. Add decision evaluation API
3. Create escalation tables
4. Build decision UI components

### Phase 6: Notifications (Week 4-5)
1. Implement notification service
2. Create email templates
3. Add WhatsApp integration (optional)
4. Wire up notification triggers

### Phase 7: Testing & Polish (Week 5-6)
1. End-to-end testing
2. User acceptance testing
3. Performance optimization
4. Documentation

---

## Security Considerations

1. **Rate Limiting:** Prevent abuse of takedown reporting
2. **Authentication:** All endpoints require valid JWT
3. **Data Privacy:** Encrypt sensitive URLs and personal data
4. **Audit Logging:** Log all takedown actions
5. **CSRF Protection:** Protect form submissions

---

## Performance Considerations

1. **Caching:** Cache platform configurations
2. **Async Processing:** Use background tasks for hash generation
3. **Database Indexing:** Index frequently queried fields
4. **Pagination:** Paginate tracker results
5. **WebSocket:** Consider WebSocket for real-time updates

---

## Monitoring & Analytics

1. Track takedown success rates by platform
2. Monitor average response times
3. Track escalation rates
4. Measure user engagement with guided reporting
5. Monitor StopNCII submission success

---

## Success Metrics

1. **Takedown Success Rate:** % of reports resulting in content removal
2. **Average Resolution Time:** Time from submission to resolution
3. **User Completion Rate:** % of users who complete guided reporting
4. **Escalation Rate:** % of reports requiring escalation
5. **Cross-Platform Block Rate:** % of StopNCII hashes successfully blocked

---

## Conclusion

This implementation plan provides a comprehensive roadmap for building a robust, automated platform takedown and tracking system. The 4-component architecture (A-D) ensures a smooth user experience from URL submission to content removal, with intelligent decision points for handling platform responses.

The system prioritizes user guidance, automation, and transparency, empowering victims to efficiently remove deepfake content across multiple platforms while maintaining legal compliance and data privacy.
