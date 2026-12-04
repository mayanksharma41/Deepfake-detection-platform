"""
complaint_generator.py — Platform-specific complaint letter generation.

Generates complaint letters for various platforms based on analysis results.
"""

import logging
from typing import Dict, Optional
from datetime import datetime

logger = logging.getLogger("deepguard.complaint_generator")


# Platform-specific complaint links
PLATFORM_COMPLAINT_LINKS = {
    "whatsapp": {
        "name": "WhatsApp",
        "report_link": "https://www.whatsapp.com/contact/",
        "help_center": "https://faq.whatsapp.com/general/security-and-privacy/reporting-safety-issues",
    },
    "instagram": {
        "name": "Instagram",
        "report_link": "https://help.instagram.com/contact/372536033214604",
        "help_center": "https://help.instagram.com/",
    },
    "facebook": {
        "name": "Facebook",
        "report_link": "https://www.facebook.com/help/contact/208580565599021",
        "help_center": "https://www.facebook.com/help/",
    },
    "telegram": {
        "name": "Telegram",
        "report_link": "https://telegram.org/faq#q-how-do-i-report-abuse",
        "help_center": "https://telegram.org/faq",
    },
    "twitter": {
        "name": "Twitter/X",
        "report_link": "https://help.twitter.com/en/safety-and-security/report-abusive-behavior",
        "help_center": "https://help.twitter.com/",
    },
    "linkedin": {
        "name": "LinkedIn",
        "report_link": "https://www.linkedin.com/help/linkedin/answer/34594",
        "help_center": "https://www.linkedin.com/help/",
    },
    "youtube": {
        "name": "YouTube",
        "report_link": "https://support.google.com/youtube/contact/report",
        "help_center": "https://support.google.com/youtube/",
    },
    "tiktok": {
        "name": "TikTok",
        "report_link": "https://www.tiktok.com/legal/report/feedback",
        "help_center": "https://support.tiktok.com/",
    },
    "snapchat": {
        "name": "Snapchat",
        "report_link": "https://support.snapchat.com/en-US/a/report-safety",
        "help_center": "https://support.snapchat.com/",
    },
    "generic": {
        "name": "Platform",
        "report_link": "#",
        "help_center": "#",
    },
}


def detect_platform(text: str) -> str:
    """
    Detect platform from user's text input.
    
    Args:
        text: User's description/context text
    
    Returns:
        Detected platform key (lowercase)
    """
    text_lower = text.lower()
    
    platform_keywords = {
        "whatsapp": ["whatsapp", "wa", "whatsapp chat", "whatsapp message"],
        "instagram": ["instagram", "insta", "ig", "instagram dm", "instagram post"],
        "facebook": ["facebook", "fb", "facebook post", "facebook message"],
        "telegram": ["telegram", "tg", "telegram chat"],
        "twitter": ["twitter", "tweet", "x app", "twitter post"],
        "linkedin": ["linkedin", "linked in", "linkedin post"],
        "youtube": ["youtube", "yt", "youtube video"],
        "tiktok": ["tiktok", "tik tok", "tiktok video"],
        "snapchat": ["snapchat", "snap", "snapchat chat"],
    }
    
    for platform, keywords in platform_keywords.items():
        for keyword in keywords:
            if keyword in text_lower:
                logger.info(f"Detected platform: {platform} from keyword: {keyword}")
                return platform
    
    logger.info("No specific platform detected, using generic")
    return "generic"


def generate_complaint_letter(
    platform: str,
    file_hash: str,
    confidence: float,
    verdict: str,
    is_intimate: bool,
    is_minor: bool,
    description: Optional[str] = None,
    content_url: Optional[str] = None,
) -> Dict[str, str]:
    """
    Generate a platform-specific complaint letter.
    
    Args:
        platform: Platform key (whatsapp, instagram, etc.)
        file_hash: Hash of the analyzed file
        confidence: Detection confidence score
        verdict: Detection verdict (authentic, deepfake, uncertain)
        is_intimate: Whether content is intimate
        is_minor: Whether content involves a minor
        description: User's description of the content
        content_url: URL of the content (if available)
    
    Returns:
        Dictionary with complaint letter and platform info
    """
    platform_info = PLATFORM_COMPLAINT_LINKS.get(platform.lower(), PLATFORM_COMPLAINT_LINKS["generic"])
    
    # Build complaint letter
    current_date = datetime.now().strftime("%B %d, %Y")
    
    # Determine severity
    severity = "HIGH"
    if is_minor:
        severity = "CRITICAL - INVOLVES MINOR"
    elif is_intimate:
        severity = "HIGH - INTIMATE CONTENT"
    elif confidence > 70:
        severity = "HIGH"
    elif confidence > 40:
        severity = "MEDIUM"
    else:
        severity = "LOW"
    
    # Build legal context
    legal_sections = []
    if is_minor:
        legal_sections.append("Section 67B of IT Act (Child pornography)")
    if is_intimate:
        legal_sections.append("Section 66E of IT Act (Violation of privacy)")
    if verdict == "deepfake" or confidence > 70:
        legal_sections.append("Section 66D of IT Act (Cheating by personation)")
    legal_sections.append("Section 67 of IT Act (Publishing obscene material)")
    
    # Generate letter
    letter = f"""OFFICIAL COMPLAINT - {severity}
Date: {current_date}
Platform: {platform_info['name']}
File Hash: {file_hash}

To: {platform_info['name']} Safety Team / Legal Department

SUBJECT: Formal Complaint Regarding {verdict.upper()} Content - Privacy Violation

Dear {platform_info['name']} Team,

I am writing to file a formal complaint regarding unauthorized and potentially illegal content circulating on your platform. Below are the details of the incident:

INCIDENT DETAILS:
- File Hash: {file_hash}
- Detection Confidence: {confidence}%
- Verdict: {verdict.upper()}
- Content Type: {'Intimate/Sensitive' if is_intimate else 'General'}
- Minor Involved: {'YES - CRITICAL' if is_minor else 'No'}

CONTENT DESCRIPTION:
{description or 'No description provided by user'}

VIOLATIONS IDENTIFIED:
The content in question violates the following:
{chr(10).join(f'- {section}' for section in legal_sections)}

LEGAL CONTEXT:
Under the Information Technology Act, 2000 (India) and relevant cybercrime laws:
- Creating, publishing, or distributing deepfake/intimate content without consent is a criminal offense
- Content involving minors is treated with highest priority under POCSO Act and IT Act Section 67B
- Privacy violations under Section 66E carry penalties up to 3 years imprisonment and fines

REQUESTED ACTIONS:
1. Immediate removal of the content from your platform
2. Permanent deletion of the content from your servers
3. Account suspension of the perpetrator pending investigation
4. Preservation of all metadata and evidence for legal proceedings
5. Cooperation with law enforcement authorities as required

NEXT STEPS:
- I have preserved evidence of this content
- This complaint is being filed simultaneously with cybercrime authorities
- I am prepared to provide additional documentation as needed

This content has caused significant distress and violates my fundamental right to privacy. I request your immediate attention to this matter.

Please acknowledge receipt of this complaint and inform me of the actions taken within 48 hours.

Sincerely,
[Your Name]
[Your Contact Information]
[Date: {current_date}]

---
This complaint was generated by DeepGuard AI - Deepfake Detection & Legal Assistance Platform
File Hash: {file_hash} | Platform: {platform_info['name']}
"""
    
    return {
        "complaint_letter": letter,
        "platform_name": platform_info["name"],
        "report_link": platform_info["report_link"],
        "help_center": platform_info["help_center"],
        "severity": severity,
        "legal_sections": legal_sections,
    }


def get_platform_info(platform: str) -> Dict[str, str]:
    """Get platform information including complaint links."""
    return PLATFORM_COMPLAINT_LINKS.get(platform.lower(), PLATFORM_COMPLAINT_LINKS["generic"])
