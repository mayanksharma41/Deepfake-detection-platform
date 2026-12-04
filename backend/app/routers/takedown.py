"""
takedown.py — Takedown System API Router

Provides API endpoints for platform detection, reporting, tracking, and decision handling.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.services.platform_detector import (
    PlatformDetector,
    PlatformDetectionRequest,
    PlatformDetectionResponse,
)
from app.services.reporting_service import (
    ReportingService,
    CreateReportRequest,
    UpdateReportStatusRequest,
    NavigationGuideRequest,
)
from app.services.stopncii_service import (
    StopNCIIService,
    SubmitHashRequest,
    UpdateHashStatusRequest,
)
from app.services.tracker_service import (
    TrackerService,
    TrackerFilters,
)
from app.services.decision_engine import (
    DecisionEngine,
    EvaluateResponseRequest,
    CreateEscalationRequest,
    UpdateEscalationRequest,
)


router = APIRouter(prefix="/api/v1/takedown", tags=["takedown"])


# ============================================
# PLATFORM DETECTION ENDPOINTS
# ============================================

@router.post("/detect-platform", response_model=PlatformDetectionResponse)
async def detect_platform(
    request: PlatformDetectionRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Detect platform from URL and return platform configuration.
    
    Auto-detects platform (YouTube, Instagram, TikTok, etc.) from a URL
    and returns the platform's specific removal process and configuration.
    """
    detector = PlatformDetector(db)
    platform = await detector.detect_platform(request.url)
    
    if not platform:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Platform not detected from URL"
        )
    
    return PlatformDetectionResponse(**platform)


@router.get("/platforms")
async def list_platforms(db: AsyncSession = Depends(get_db)):
    """
    List all supported platforms.
    """
    detector = PlatformDetector(db)
    platforms = await detector.list_all_platforms()
    return {"platforms": platforms}


@router.get("/platforms/{platform_id}")
async def get_platform_config(
    platform_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get platform configuration by ID.
    """
    detector = PlatformDetector(db)
    platform = await detector.get_platform_config(platform_id)
    
    if not platform:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Platform {platform_id} not found"
        )
    
    return platform


# ============================================
# REPORTING ENDPOINTS
# ============================================

@router.post("/reports")
async def create_takedown_report(
    request: CreateReportRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Create a new takedown report.
    
    Links a takedown report to a case and initializes the reporting process.
    """
    service = ReportingService(db)
    try:
        report = await service.create_takedown_report(
            case_id=request.case_id,
            platform_id=request.platform_id,
            content_url=request.content_url,
            user_notes=request.user_notes
        )
        return report
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create report: {str(e)}"
        )


@router.get("/reports/{report_id}")
async def get_takedown_report(
    report_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get takedown report by ID with full details.
    """
    service = ReportingService(db)
    report = await service.get_takedown_report(report_id)
    
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report {report_id} not found"
        )
    
    return report


@router.get("/reports/case/{case_id}")
async def get_case_reports(
    case_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get all takedown reports for a case.
    """
    service = ReportingService(db)
    reports = await service.get_case_reports(case_id)
    return {"reports": reports}


@router.patch("/reports/{report_id}/status")
async def update_report_status(
    report_id: str,
    request: UpdateReportStatusRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Update takedown report status.
    
    Used to update status when platform responds or user takes action.
    """
    service = ReportingService(db)
    try:
        report = await service.update_report_status(
            report_id=report_id,
            status=request.status,
            platform_ticket_id=request.platform_ticket_id,
            notes=request.notes
        )
        return report
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update status: {str(e)}"
        )


@router.get("/navigation/{platform_id}")
async def get_navigation_guide(
    platform_id: str,
    language: str = "en",
    db: AsyncSession = Depends(get_db)
):
    """
    Get step-by-step navigation guide for a platform.
    
    Returns navigation steps with screenshot references in specified language.
    """
    service = ReportingService(db)
    try:
        guide = await service.get_navigation_guide(platform_id, language)
        return guide
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )


@router.get("/template/{platform_id}")
async def get_reporting_template(
    platform_id: str,
    case_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get pre-filled report template for a platform.
    
    Generates a template with case data pre-filled for the platform's reporting form.
    """
    service = ReportingService(db)
    try:
        # Get case data (simplified - in production, fetch from Case model)
        case_data = {"case_id": case_id}  # Placeholder
        template = await service.get_reporting_template(platform_id, case_data)
        return template
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )


# ============================================
# STOPNCII ENDPOINTS
# ============================================

@router.post("/stopncii/submit")
async def submit_stopncii_hash(
    request: SubmitHashRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Submit image hash to StopNCII.org.
    
    For intimate content, generates a hash and prepares submission to StopNCII
    for cross-platform blocking.
    """
    service = StopNCIIService(db)
    try:
        result = await service.submit_hash(
            case_id=request.case_id,
            image_url=request.image_url
        )
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to submit hash: {str(e)}"
        )


@router.get("/stopncii/status/{submission_id}")
async def get_stopncii_status(
    submission_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get StopNCII submission status.
    """
    service = StopNCIIService(db)
    status = await service.check_hash_status(submission_id)
    
    if not status:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Submission {submission_id} not found"
        )
    
    return status


@router.get("/stopncii/case/{case_id}")
async def get_case_stopncii_submissions(
    case_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get all StopNCII submissions for a case.
    """
    service = StopNCIIService(db)
    submissions = await service.get_case_submissions(case_id)
    return {"submissions": submissions}


@router.patch("/stopncii/status/{submission_id}")
async def update_stopncii_status(
    submission_id: str,
    request: UpdateHashStatusRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Update StopNCII submission status.
    
    Typically called from StopNCII webhook when hash is verified/blocked.
    """
    service = StopNCIIService(db)
    try:
        result = await service.update_submission_status(
            submission_id=submission_id,
            status=request.status,
            stopncii_case_id=request.stopncii_case_id,
            cross_platform_blocked=request.cross_platform_blocked,
            error_message=request.error_message
        )
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update status: {str(e)}"
        )


# ============================================
# TRACKER ENDPOINTS
# ============================================

@router.get("/tracker/reports")
async def get_tracker_reports(
    user_id: str,
    status_filter: str = None,
    platform_filter: str = None,
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db)
):
    """
    Get takedown reports for tracker dashboard.
    
    Returns reports with status, next action, and urgency for the flight-tracker style dashboard.
    """
    service = TrackerService(db)
    
    if user_id:
        reports = await service.get_user_reports(user_id)
    else:
        reports = await service.get_all_reports(
            status_filter=status_filter,
            platform_filter=platform_filter,
            limit=limit,
            offset=offset
        )
    
    return {"reports": reports}


@router.get("/tracker/reports/{report_id}")
async def get_tracker_report_status(
    report_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get detailed report status for tracker.
    
    Returns report with next action calculation and deadline information.
    """
    service = TrackerService(db)
    report = await service.get_report_status(report_id)
    
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report {report_id} not found"
        )
    
    return report


@router.get("/tracker/case/{case_id}")
async def get_case_tracker_reports(
    case_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get all takedown reports for a case with tracker info.
    """
    service = TrackerService(db)
    reports = await service.get_case_reports(case_id)
    return {"reports": reports}


# ============================================
# DECISION & ESCALATION ENDPOINTS
# ============================================

@router.post("/decision/evaluate")
async def evaluate_platform_response(
    request: EvaluateResponseRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Evaluate platform response and determine next action.
    
    Handles the decision point logic for different platform responses:
    - removed: Generate certificate, resolve case
    - no_response: Trigger escalation reminder
    - rejected: Show appeal process, activate legal escalation
    """
    engine = DecisionEngine(db)
    try:
        result = await engine.evaluate_platform_response(
            report_id=request.report_id,
            response_type=request.response_type,
            response_text=request.response_text
        )
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to evaluate response: {str(e)}"
        )


@router.post("/escalate")
async def create_escalation(
    request: CreateEscalationRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Create an escalation for a report.
    
    Manually create an escalation when platform doesn't respond or rejects report.
    """
    engine = DecisionEngine(db)
    try:
        escalation = await engine.create_escalation(
            report_id=request.report_id,
            escalation_type=request.escalation_type,
            notes=request.notes
        )
        return escalation
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create escalation: {str(e)}"
        )


@router.get("/escalations/{escalation_id}")
async def get_escalation(
    escalation_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get escalation by ID.
    """
    engine = DecisionEngine(db)
    escalation = await engine.get_escalation(escalation_id)
    
    if not escalation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Escalation {escalation_id} not found"
        )
    
    return escalation


@router.patch("/escalations/{escalation_id}")
async def update_escalation_status(
    escalation_id: str,
    request: UpdateEscalationRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Update escalation status.
    """
    engine = DecisionEngine(db)
    try:
        escalation = await engine.update_escalation_status(
            escalation_id=escalation_id,
            status=request.status,
            notes=request.notes
        )
        return escalation
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update escalation: {str(e)}"
        )


@router.get("/escalations/report/{report_id}")
async def get_report_escalations(
    report_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get all escalations for a report.
    """
    engine = DecisionEngine(db)
    escalations = await engine.get_report_escalations(report_id)
    return {"escalations": escalations}


@router.get("/appeal-guide/{platform_id}")
async def get_appeal_guide(
    platform_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Get appeal guidance for a platform.
    
    Returns step-by-step appeal process when platform rejects a report.
    """
    # For now, return the navigation guide as appeal guide
    # In production, this could have specific appeal steps
    service = ReportingService(db)
    try:
        guide = await service.get_navigation_guide(platform_id, "en")
        return {
            "platform_id": platform_id,
            "appeal_steps": guide.get("steps", []),
            "legal_escalation_url": guide.get("reporting_form_url"),
            "additional_resources": [
                "Contact cybercrime helpline: 1930",
                "File complaint at cybercrime.gov.in",
                "Consult with legal counsel"
            ]
        }
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
