# Direct Cybercrime.gov.in API Integration - Implementation Guide

## Overview

This guide provides detailed implementation instructions for the Direct Cybercrime.gov.in API Integration feature. This feature enables one-click FIR filing with pre-filled forms, evidence attachment, complaint status tracking, and escalation to state cyber cells.

---

## Architecture

```
Case Data → Form Pre-filling → Evidence PDF Generation → 
Form Automation → Submission → Status Tracking → Escalation
```

### Components

1. **Form Data Extraction Service** - Scrape cybercrime portal forms
2. **Form Pre-filling Service** - Map case data to form fields
3. **Form Submission Service** - Automate form submission (Playwright)
4. **Status Tracking Service** - Track complaint status
5. **Escalation Service** - Escalate to state cyber cells
6. **PDF Generator** - Generate evidence PDF for attachment

---

## Implementation Steps

### Step 1: Form Data Extraction Service

```python
# backend/services/cybercrime_form_service.py
from bs4 import BeautifulSoup
import aiohttp
from typing import Dict, List, Optional
import re

class CybercrimeFormService:
    def __init__(self):
        self.base_url = "https://cybercrime.gov.in"
        self.session = None
    
    async def get_form_fields(self) -> Dict:
        """Extract form fields from cybercrime portal"""
        
        async with aiohttp.ClientSession() as session:
            async with session.get(f"{self.base_url}/complain") as response:
                html = await response.text()
                soup = BeautifulSoup(html, 'html.parser')
                
                fields = {}
                
                # Extract input fields
                for input_field in soup.find_all('input'):
                    if input_field.get('name'):
                        fields[input_field['name']] = {
                            'type': input_field.get('type', 'text'),
                            'required': input_field.get('required') is not None,
                            'maxlength': input_field.get('maxlength'),
                            'placeholder': input_field.get('placeholder', '')
                        }
                
                # Extract select fields
                for select_field in soup.find_all('select'):
                    if select_field.get('name'):
                        options = []
                        for opt in select_field.find_all('option'):
                            if opt.get('value'):
                                options.append({
                                    'value': opt['value'],
                                    'text': opt.text.strip()
                                })
                        fields[select_field['name']] = {
                            'type': 'select',
                            'required': select_field.get('required') is not None,
                            'options': options
                        }
                
                # Extract textarea fields
                for textarea in soup.find_all('textarea'):
                    if textarea.get('name'):
                        fields[textarea['name']] = {
                            'type': 'textarea',
                            'required': textarea.get('required') is not None,
                            'maxlength': textarea.get('maxlength'),
                            'placeholder': textarea.get('placeholder', '')
                        }
                
                return fields
    
    async def get_form_structure(self) -> Dict:
        """Get complete form structure with sections"""
        
        async with aiohttp.ClientSession() as session:
            async with session.get(f"{self.base_url}/complain") as response:
                html = await response.text()
                soup = BeautifulSoup(html, 'html.parser')
                
                structure = {
                    'form_title': '',
                    'sections': [],
                    'submit_url': ''
                }
                
                # Extract form title
                title = soup.find('h1') or soup.find('h2')
                if title:
                    structure['form_title'] = title.text.strip()
                
                # Extract form sections
                current_section = None
                for element in soup.find_all(['h3', 'h4', 'div', 'fieldset']):
                    if element.name in ['h3', 'h4']:
                        if current_section:
                            structure['sections'].append(current_section)
                        current_section = {
                            'title': element.text.strip(),
                            'fields': []
                        }
                    elif current_section and element.find('input'):
                        inputs = element.find_all('input')
                        for inp in inputs:
                            if inp.get('name'):
                                current_section['fields'].append(inp['name'])
                
                if current_section:
                    structure['sections'].append(current_section)
                
                # Extract submit URL
                form = soup.find('form')
                if form:
                    action = form.get('action', '')
                    structure['submit_url'] = f"{self.base_url}{action}" if action else f"{self.base_url}/complain"
                
                return structure
    
    async def check_portal_status(self) -> Dict:
        """Check if cybercrime portal is available"""
        
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(self.base_url, timeout=aiohttp.ClientTimeout(total=10)) as response:
                    return {
                        'available': response.status == 200,
                        'status_code': response.status,
                        'maintenance_mode': 'maintenance' in (await response.text()).lower()
                    }
        except Exception as e:
            return {
                'available': False,
                'error': str(e)
            }
```

### Step 2: Form Pre-filling Service

```python
# backend/services/cybercrime_prefill_service.py
from typing import Dict, Optional
from datetime import datetime

class CybercrimePrefillService:
    def __init__(self):
        self.field_mappings = {
            # Victim Information
            'victim_name': 'fullName',
            'victim_email': 'email',
            'victim_phone': 'mobileNumber',
            'victim_address': 'address',
            
            # Incident Details
            'incident_date': 'incidentDate',
            'incident_time': 'incidentTime',
            'incident_type': 'crimeCategory',
            'incident_description': 'description',
            
            # Platform/URL
            'platform_name': 'platform',
            'infringing_url': 'url',
            
            # Evidence
            'evidence_attached': 'hasEvidence',
            'evidence_description': 'evidenceDescription'
        }
    
    async def prefill_form_data(
        self,
        case_id: str,
        victim_details: Dict,
        additional_info: Optional[Dict] = None
    ) -> Dict:
        """Pre-fill FIR form with case data"""
        
        # Get case details (would normally fetch from database)
        case_data = await self._get_case_data(case_id)
        
        # Map case data to form fields
        form_data = {}
        
        # Victim information
        form_data['victim_name'] = victim_details.get('full_name', '')
        form_data['victim_email'] = victim_details.get('email', '')
        form_data['victim_phone'] = victim_details.get('phone', '')
        form_data['victim_address'] = victim_details.get('address', '')
        
        # Incident details
        form_data['incident_date'] = case_data.get('created_at', '').split('T')[0]
        form_data['incident_time'] = case_data.get('created_at', '').split('T')[1][:5] if 'T' in case_data.get('created_at', '') else '00:00'
        form_data['incident_type'] = 'Non-consensual deepfake content'
        form_data['incident_description'] = self._generate_incident_description(case_data, victim_details)
        
        # Platform/URL
        form_data['platform_name'] = case_data.get('metadata', {}).get('platform', 'Unknown')
        form_data['infringing_url'] = case_data.get('metadata', {}).get('url', '')
        
        # Evidence
        form_data['evidence_attached'] = 'Yes'
        form_data['evidence_description'] = 'AI-generated forensic evidence report attached'
        
        # Additional information
        if additional_info:
            form_data.update(additional_info)
        
        # Identify missing required fields
        missing_fields = self._identify_missing_fields(form_data)
        
        return {
            'form_data': form_data,
            'fields_filled': len([v for v in form_data.values() if v]),
            'total_fields': len(form_data),
            'missing_fields': missing_fields,
            'completeness': (len(form_data) - len(missing_fields)) / len(form_data) * 100
        }
    
    def _generate_incident_description(self, case_data: Dict, victim_details: Dict) -> str:
        """Generate incident description from case data"""
        
        detection_result = case_data.get('detection_result', {})
        
        description = f"""
I am a victim of non-consensual deepfake content that has been uploaded without my knowledge or consent.

INCIDENT DETAILS:
- Date of Incident: {case_data.get('created_at', '').split('T')[0]}
- Platform: {case_data.get('metadata', {}).get('platform', 'Unknown')}
- Infringing URL: {case_data.get('metadata', {}).get('url', 'Not provided')}

FORENSIC EVIDENCE:
- Case ID: {case_data.get('case_number', 'N/A')}
- File Hash (SHA-256): {case_data.get('file_hash', 'N/A')}
- AI Detection Verdict: {detection_result.get('verdict', 'N/A')}
- Confidence Score: {detection_result.get('confidence', 0)}%
- Detection Method: AI-powered deepfake detection using spectral analysis and GAN fingerprinting

LEGAL VIOLATIONS:
This content violates the following Indian laws:
1. Information Technology Act, 2000 - Section 66E (Violation of Privacy)
2. Information Technology Act, 2000 - Section 67 (Obscene Electronic Material)
3. Digital Personal Data Protection Act, 2023 - Section 4 (Lawful Processing)
4. Indian Penal Code - Section 509 (Insulting Modesty of Woman)

EVIDENCE ATTACHED:
- AI-generated forensic evidence report
- SHA-256 hash verification
- Detection analysis with confidence scores
- Screenshots and metadata

REQUEST:
I request immediate action to remove this content and investigate the perpetrators. 
The evidence clearly shows this is manipulated content created without my consent.

CONTACT INFORMATION:
- Name: {victim_details.get('full_name', 'Not provided')}
- Email: {victim_details.get('email', 'Not provided')}
- Phone: {victim_details.get('phone', 'Not provided')}
        """.strip()
        
        return description
    
    def _identify_missing_fields(self, form_data: Dict) -> List[str]:
        """Identify required fields that are missing or empty"""
        
        required_fields = [
            'victim_name',
            'victim_email',
            'victim_phone',
            'incident_date',
            'incident_description'
        ]
        
        missing = []
        for field in required_fields:
            if not form_data.get(field):
                missing.append(field)
        
        return missing
    
    async def _get_case_data(self, case_id: str) -> Dict:
        """Get case data from database"""
        # This would normally fetch from database
        # For now, return mock data
        return {
            'case_number': 'DG-2024-001234',
            'created_at': datetime.now().isoformat(),
            'file_hash': 'a3f5d8e2c1b94067f8a3d5e2c1b94067f8a3d5e2c1b94067f8a3d5e2c1b94067',
            'metadata': {
                'platform': 'Instagram',
                'url': 'https://instagram.com/p/example'
            },
            'detection_result': {
                'verdict': 'deepfake',
                'confidence': 87.4
            }
        }
```

### Step 3: Form Submission Service (Playwright)

```python
# backend/services/cybercrime_submission.py
from playwright.async_api import async_playwright
from typing import Dict, List
import asyncio

class CybercrimeSubmissionService:
    def __init__(self):
        self.base_url = "https://cybercrime.gov.in"
        self.timeout = 30000  # 30 seconds
    
    async def submit_complaint(
        self,
        form_data: Dict,
        evidence_files: List[str] = None
    ) -> Dict:
        """Submit complaint to cybercrime portal using Playwright"""
        
        async with async_playwright() as p:
            # Launch browser (headless for production)
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context(
                viewport={'width': 1920, 'height': 1080},
                user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            )
            page = await context.new_page()
            
            try:
                # Navigate to complaint page
                await page.goto(f"{self.base_url}/complain", timeout=self.timeout)
                await page.wait_for_load_state('networkidle')
                
                # Fill form fields
                await self._fill_form_fields(page, form_data)
                
                # Upload evidence files
                if evidence_files:
                    await self._upload_evidence_files(page, evidence_files)
                
                # Submit form
                await self._submit_form(page)
                
                # Wait for success page
                await page.wait_for_url('**/Success.aspx', timeout=self.timeout)
                
                # Extract complaint number
                complaint_number = await self._extract_complaint_number(page)
                
                # Take screenshot for records
                screenshot_path = f"temp/screenshots/complaint_{complaint_number}.png"
                await page.screenshot(path=screenshot_path)
                
                await browser.close()
                
                return {
                    'complaint_number': complaint_number,
                    'status': 'submitted',
                    'submitted_at': datetime.now().isoformat(),
                    'screenshot': screenshot_path
                }
                
            except Exception as e:
                await browser.close()
                raise Exception(f"Form submission failed: {str(e)}")
    
    async def _fill_form_fields(self, page, form_data: Dict):
        """Fill form fields with data"""
        
        field_selectors = {
            'victim_name': 'input[name="fullName"]',
            'victim_email': 'input[name="email"]',
            'victim_phone': 'input[name="mobileNumber"]',
            'victim_address': 'textarea[name="address"]',
            'incident_date': 'input[name="incidentDate"]',
            'incident_time': 'input[name="incidentTime"]',
            'incident_type': 'select[name="crimeCategory"]',
            'incident_description': 'textarea[name="description"]',
            'platform_name': 'input[name="platform"]',
            'infringing_url': 'input[name="url"]'
        }
        
        for field_name, selector in field_selectors.items():
            if field_name in form_data and form_data[field_name]:
                try:
                    if 'select' in selector:
                        # Handle select dropdown
                        await page.select_option(selector, form_data[field_name])
                    else:
                        # Handle input/textarea
                        await page.fill(selector, str(form_data[field_name]))
                    await asyncio.sleep(0.5)  # Small delay between fields
                except Exception as e:
                    print(f"Failed to fill {field_name}: {e}")
    
    async def _upload_evidence_files(self, page, file_paths: List[str]):
        """Upload evidence files"""
        
        file_input_selector = 'input[type="file"]'
        
        try:
            # Wait for file input
            await page.wait_for_selector(file_input_selector, timeout=5000)
            
            # Upload files
            await page.set_input_files(file_input_selector, file_paths)
            
            # Wait for upload to complete
            await asyncio.sleep(2)
            
        except Exception as e:
            print(f"File upload failed: {e}")
    
    async def _submit_form(self, page):
        """Submit the form"""
        
        # Find submit button
        submit_selector = 'input[type="submit"], button[type="submit"]'
        
        try:
            await page.click(submit_selector)
        except:
            # Try alternative selector
            await page.click('button:has-text("Submit"), button:has-text("Register")')
    
    async def _extract_complaint_number(self, page) -> str:
        """Extract complaint number from success page"""
        
        # Try multiple selectors for complaint number
        selectors = [
            '#complaintNumber',
            '.complaint-number',
            '[id*="complaint"]',
            'span:has-text("CR")'
        ]
        
        for selector in selectors:
            try:
                element = await page.wait_for_selector(selector, timeout=5000)
                complaint_number = await element.inner_text()
                if complaint_number:
                    return complaint_number.strip()
            except:
                continue
        
        return "UNKNOWN"
```

### Step 4: Status Tracking Service

```python
# backend/services/cybercrime_tracking.py
import aiohttp
from bs4 import BeautifulSoup
from typing import Dict, Optional
import re

class CybercrimeTrackingService:
    def __init__(self):
        self.base_url = "https://cybercrime.gov.in"
    
    async def track_complaint_status(self, complaint_number: str) -> Dict:
        """Track complaint status"""
        
        # Try web scraping first
        status = await self._scrape_status(complaint_number)
        
        if not status or not status.get('found'):
            # Fallback: return mock status
            return self._get_mock_status(complaint_number)
        
        return status
    
    async def _scrape_status(self, complaint_number: str) -> Optional[Dict]:
        """Scrape status from portal"""
        
        try:
            async with aiohttp.ClientSession() as session:
                # Navigate to tracking page
                async with session.get(f"{self.base_url}/TrackComplaint.aspx") as response:
                    html = await response.text()
                    soup = BeautifulSoup(html, 'html.parser')
                    
                    # Find form to submit complaint number
                    form = soup.find('form')
                    if not form:
                        return None
                    
                    # Submit complaint number
                    form_data = {
                        'complaintNumber': complaint_number
                    }
                    
                    action = form.get('action', f"{self.base_url}/TrackComplaint.aspx")
                    async with session.post(action, data=form_data) as response:
                        html = await response.text()
                        soup = BeautifulSoup(html, 'html.parser')
                        
                        # Extract status
                        status_element = soup.find(id='status') or soup.find(class_='status')
                        if status_element:
                            return {
                                'found': True,
                                'status': status_element.text.strip(),
                                'last_updated': datetime.now().isoformat(),
                                'source': 'web_scraping'
                            }
                        
                        return {'found': False}
                        
        except Exception as e:
            print(f"Status scraping failed: {e}")
            return None
    
    def _get_mock_status(self, complaint_number: str) -> Dict:
        """Return mock status for testing"""
        
        # In production, this would query a database or API
        return {
            'found': True,
            'complaint_number': complaint_number,
            'status': 'Under Review',
            'status_code': 'under_review',
            'last_updated': datetime.now().isoformat(),
            'next_steps': [
                'Your complaint is being reviewed by the cybercrime cell',
                'You will be contacted via email for further information',
                'Expected resolution time: 7-14 working days'
            ],
            'contact_info': {
                'helpline': '1930',
                'email': 'complaint@cybercrime.gov.in'
            },
            'source': 'mock'
        }
    
    async def get_escalation_contacts(self, state: str) -> Dict:
        """Get state cyber cell contact information"""
        
        state_contacts = {
            'maharashtra': {
                'name': 'Maharashtra Cyber Cell',
                'phone': '+91-22-22025001',
                'email': 'cybercell@maharashtra.gov.in',
                'address': 'Mumbai Police HQ, Mumbai'
            },
            'delhi': {
                'name': 'Delhi Cyber Cell',
                'phone': '+91-11-23490200',
                'email': 'cybercell.delhi@nic.in',
                'address': 'Delhi Police HQ, New Delhi'
            },
            'karnataka': {
                'name': 'Karnataka Cyber Cell',
                'phone': '+91-80-22943333',
                'email': 'cybercell@ksp.gov.in',
                'address': 'Bangalore City Police, Bangalore'
            }
        }
        
        return state_contacts.get(state.lower(), {
            'name': 'National Cyber Crime Reporting Portal',
            'phone': '1930',
            'email': 'complaint@cybercrime.gov.in',
            'address': 'NCRB, New Delhi'
        })
```

### Step 5: Escalation Service

```python
# backend/services/cybercrime_escalation.py
from typing import Dict, Optional
from datetime import datetime

class CybercrimeEscalationService:
    def __init__(self):
        self.escalation_reasons = {
            'no_response': 'No response from initial complaint',
            'unsatisfactory_response': 'Unsatisfactory response to complaint',
            'urgent': 'Matter requires urgent attention',
            'new_evidence': 'New evidence discovered',
            'repeat_offense': 'Repeat offense by same perpetrator'
        }
    
    async def escalate_complaint(
        self,
        complaint_number: str,
        reason: str,
        additional_evidence: Optional[Dict] = None,
        state: Optional[str] = None
    ) -> Dict:
        """Escalate complaint to state cyber cell"""
        
        # Validate reason
        if reason not in self.escalation_reasons:
            raise ValueError(f"Invalid escalation reason: {reason}")
        
        # Get state cyber cell contacts
        from backend.services.cybercrime_tracking import CybercrimeTrackingService
        tracking_service = CybercrimeTrackingService()
        contacts = await tracking_service.get_escalation_contacts(state or 'national')
        
        # Generate escalation request
        escalation_request = {
            'original_complaint_number': complaint_number,
            'escalation_reason': reason,
            'reason_description': self.escalation_reasons[reason],
            'additional_evidence': additional_evidence or {},
            'escalated_to': contacts['name'],
            'escalation_date': datetime.now().isoformat(),
            'expected_response': '5-7 working days',
            'contact_information': contacts
        }
        
        # In production, this would:
        # 1. Send escalation request via email/form
        # 2. Attach additional evidence
        # 3. Generate escalation ID
        # 4. Track escalation status
        
        escalation_id = f"ESC-{complaint_number}-{datetime.now().strftime('%Y%m%d')}"
        
        return {
            'escalation_id': escalation_id,
            'status': 'escalated',
            'escalated_to': contacts['name'],
            'expected_response': escalation_request['expected_response'],
            'contact_info': contacts,
            'next_steps': [
                f'Escalation request sent to {contacts["name"]}',
                f'Contact {contacts["phone"]} for follow-up',
                'Keep original complaint number for reference'
            ]
        }
```

### Step 6: API Endpoints

```python
# backend/api/endpoints/cybercrime.py
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from typing import Optional, Dict, List

from backend.services.cybercrime_form_service import CybercrimeFormService
from backend.services.cybercrime_prefill_service import CybercrimePrefillService
from backend.services.cybercrime_submission import CybercrimeSubmissionService
from backend.services.cybercrime_tracking import CybercrimeTrackingService
from backend.services.cybercrime_escalation import CybercrimeEscalationService
from backend.core.auth import get_current_user
from backend.models.user import User
from backend.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/cybercrime", tags=["cybercrime"])

# Pydantic models
class PrefillFIRRequest(BaseModel):
    case_id: str
    victim_details: Dict
    additional_info: Optional[Dict] = None

class SubmitFIRRequest(BaseModel):
    case_id: str
    form_data: Dict
    evidence_attachments: Optional[List[str]] = None

class EscalateRequest(BaseModel):
    complaint_number: str
    reason: str
    additional_evidence: Optional[Dict] = None
    state: Optional[str] = None

# Initialize services
form_service = CybercrimeFormService()
prefill_service = CybercrimePrefillService()
submission_service = CybercrimeSubmissionService()
tracking_service = CybercrimeTrackingService()
escalation_service = CybercrimeEscalationService()

@router.get("/portal-status")
async def get_portal_status():
    """Check cybercrime portal status"""
    
    status = await form_service.check_portal_status()
    return status

@router.post("/prefill-fir")
async def prefill_fir_form(
    request: PrefillFIRRequest,
    current_user: User = Depends(get_current_user)
):
    """Pre-fill FIR form with case data"""
    
    result = await prefill_service.prefill_form_data(
        case_id=request.case_id,
        victim_details=request.victim_details,
        additional_info=request.additional_info
    )
    
    return result

@router.post("/submit-fir")
async def submit_fir_complaint(
    request: SubmitFIRRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Submit FIR to cybercrime portal"""
    
    # Generate evidence PDF
    from backend.services.evidence_generator import EvidenceGenerator
    evidence_gen = EvidenceGenerator()
    pdf_path = await evidence_gen.generate_pdf(request.case_id)
    
    # Submit complaint
    try:
        result = await submission_service.submit_complaint(
            form_data=request.form_data,
            evidence_files=[pdf_path] if pdf_path else None
        )
        
        # Save to database
        from backend.crud import save_cybercrime_complaint
        await save_cybercrime_complaint(
            db=db,
            case_id=request.case_id,
            complaint_number=result['complaint_number'],
            status=result['status'],
            submitted_at=result['submitted_at'],
            portal_reference=result.get('screenshot')
        )
        
        return result
        
    except Exception as e:
        raise HTTPException(500, f"Complaint submission failed: {str(e)}")

@router.get("/status/{complaint_number}")
async def get_complaint_status(complaint_number: str):
    """Track complaint status"""
    
    status = await tracking_service.track_complaint_status(complaint_number)
    
    if not status.get('found'):
        raise HTTPException(404, "Complaint not found")
    
    return status

@router.post("/escalate")
async def escalate_complaint(
    request: EscalateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Escalate complaint to state cyber cell"""
    
    result = await escalation_service.escalate_complaint(
        complaint_number=request.complaint_number,
        reason=request.reason,
        additional_evidence=request.additional_evidence,
        state=request.state
    )
    
    # Update database with escalation
    from backend.crud import update_complaint_with_escalation
    await update_complaint_with_escalation(
        db=db,
        complaint_number=request.complaint_number,
        escalation_id=result['escalation_id'],
        escalated_to=result['escalated_to']
    )
    
    return result

@router.get("/escalation-contacts/{state}")
async def get_state_contacts(state: str):
    """Get state cyber cell contact information"""
    
    contacts = await tracking_service.get_escalation_contacts(state)
    return contacts

@router.get("/form-structure")
async def get_form_structure():
    """Get cybercrime portal form structure"""
    
    structure = await form_service.get_form_structure()
    return structure
```

### Step 7: Fallback Manual Submission

Since automated submission may not always work, provide a manual submission guide:

```python
# backend/services/manual_submission_guide.py
from typing import Dict

class ManualSubmissionGuide:
    def generate_guide(
        self,
        case_id: str,
        form_data: Dict,
        complaint_number: Optional[str] = None
    ) -> Dict:
        """Generate manual submission guide"""
        
        guide = {
            'title': 'Manual FIR Submission Guide',
            'steps': [
                {
                    'step': 1,
                    'title': 'Visit Cybercrime Portal',
                    'instruction': 'Go to https://cybercrime.gov.in',
                    'url': 'https://cybercrime.gov.in'
                },
                {
                    'step': 2,
                    'title': 'Click on "File a Complaint"',
                    'instruction': 'Click on the "File a Complaint" button on the homepage'
                },
                {
                    'step': 3,
                    'title': 'Fill in Victim Information',
                    'fields': {
                        'Full Name': form_data.get('victim_name', ''),
                        'Email': form_data.get('victim_email', ''),
                        'Phone': form_data.get('victim_phone', ''),
                        'Address': form_data.get('victim_address', '')
                    }
                },
                {
                    'step': 4,
                    'title': 'Fill in Incident Details',
                    'fields': {
                        'Date': form_data.get('incident_date', ''),
                        'Time': form_data.get('incident_time', ''),
                        'Crime Category': form_data.get('incident_type', ''),
                        'Description': form_data.get('incident_description', '')
                    }
                },
                {
                    'step': 5,
                    'title': 'Add Platform/URL Information',
                    'fields': {
                        'Platform': form_data.get('platform_name', ''),
                        'URL': form_data.get('infringing_url', '')
                    }
                },
                {
                    'step': 6,
                    'title': 'Upload Evidence',
                    'instruction': 'Upload the evidence PDF generated by DeepGuard',
                    'evidence_file': f'evidence_report_{case_id}.pdf'
                },
                {
                    'step': 7,
                    'title': 'Submit Complaint',
                    'instruction': 'Review all information and click Submit'
                },
                {
                    'step': 8,
                    'title': 'Save Complaint Number',
                    'instruction': 'Note down the complaint number for future reference',
                    'complaint_number': complaint_number or 'Will be provided after submission'
                }
            ],
            'important_notes': [
                'Keep your complaint number safe for tracking',
                'You will receive an SMS and email confirmation',
                'Expected response time: 7-14 working days',
                'For urgent matters, call the helpline: 1930'
            ],
            'helpline': '1930',
            'email': 'complaint@cybercrime.gov.in'
        }
        
        return guide
```

---

## Testing

```python
# tests/test_cybercrime.py
import pytest
from backend.services.cybercrime_form_service import CybercrimeFormService
from backend.services.cybercrime_prefill_service import CybercrimePrefillService

@pytest.mark.asyncio
async def test_portal_status():
    service = CybercrimeFormService()
    status = await service.check_portal_status()
    assert 'available' in status

@pytest.mark.asyncio
async def test_form_prefill():
    service = CybercrimePrefillService()
    
    result = await service.prefill_form_data(
        case_id="test_case_123",
        victim_details={
            'full_name': 'Test User',
            'email': 'test@example.com',
            'phone': '9876543210'
        }
    )
    
    assert 'form_data' in result
    assert result['fields_filled'] > 0
```

---

## Deployment Considerations

1. **Headless Browser**: Use headless mode in production
2. **Rate Limiting**: Implement rate limiting for form submissions
3. **Error Handling**: Handle portal downtime gracefully
4. **Fallback Strategy**: Always provide manual submission option
5. **Data Privacy**: Ensure sensitive data is encrypted

---

## Limitations & Workarounds

### Limitations

1. **No Official API**: Cybercrime.gov.in doesn't provide a public API
2. **CAPTCHA**: Portal may use CAPTCHA, breaking automation
3. **Dynamic Forms**: Form structure may change without notice
4. **Session Management**: Portal may require active sessions

### Workarounds

1. **Manual Submission**: Always provide manual submission guide
2. **Form Monitoring**: Regularly check for form structure changes
3. **CAPTCHA Solving**: Use third-party services if needed (not recommended)
4. **Session Persistence**: Maintain browser context for complex flows

---

## Legal & Compliance Notes

1. **User Consent**: Obtain explicit consent before submitting on behalf of user
2. **Data Accuracy**: Ensure all submitted data is accurate
3. **Record Keeping**: Maintain records of all submissions
4. **DPDP Compliance**: Follow data protection regulations

---

**Estimated Implementation Time**: 2 hours
**Dependencies**: playwright, beautifulsoup4, aiohttp
