from typing import List, Dict
from app.core.legal_constants import IT_ACT_SECTIONS
import httpx
from app.config import get_settings
settings = get_settings()

def match_sections(
    is_intimate: bool,
    is_minor: bool, 
    verdict: str,
    platform: str,
    content_type: str = "video"
) -> Dict:
    sections = []
    
    if is_minor:
        sections.append(IT_ACT_SECTIONS["POCSO"])
        
    if is_intimate and verdict == "deepfake":
        sections.append(IT_ACT_SECTIONS["66E"])
        sections.append(IT_ACT_SECTIONS["67A"])
        sections.append(IT_ACT_SECTIONS["DPDP_9"])
    elif not is_intimate and verdict == "deepfake":
        sections.append(IT_ACT_SECTIONS["66C"])
        sections.append(IT_ACT_SECTIONS["66D"])
        sections.append(IT_ACT_SECTIONS["43"])
        
    if content_type == "audio" and verdict == "deepfake":
        if IT_ACT_SECTIONS["66C"] not in sections:
            sections.append(IT_ACT_SECTIONS["66C"])
            
    # For now, default checking for IT Rules
    sections.append(IT_ACT_SECTIONS["IT_RULES_4"])
    
    # Deduplicate
    seen = set()
    deduped = []
    for s in sections:
        if s["section"] not in seen:
            seen.add(s["section"])
            deduped.append(s)

    return {
        "sections": [s["section"] for s in deduped],
        "descriptions": [s["description"] for s in deduped],
        "severity": "high" if is_intimate or is_minor else "medium",
        "detailed_laws": deduped
    }

async def generate_legal_narrative(case_details: str, matched_sections: List[str]) -> str:
    """Uses OpenRouter/Gemini to write a legal narrative based on sections."""
    prompt = f"""
    You are a legal assistant for Indian cybercrime victims.
    Given:
    Case details: {case_details}
    Applicable Sections: {', '.join(matched_sections)}
    
    Generate: concise legal complaint narrative (300 words max).
    Format: formal, third-person, include all section numbers.
    """
    
    if not settings.openrouter_api_key or settings.openrouter_api_key == "your_openrouter_api_key_here":
        return "[MOCKED NARRATIVE] " + prompt.strip()

    async with httpx.AsyncClient() as client:
        response = await client.post(
            f"{settings.openrouter_base_url}/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.openrouter_api_key}",
                "HTTP-Referer": "http://localhost:8000"
            },
            json={
                "model": settings.openrouter_model,
                "messages": [{"role": "user", "content": prompt}],
            },
            timeout=30.0
        )
        if response.status_code == 200:
            data = response.json()
            return data["choices"][0]["message"]["content"]
        else:
            return f"Error generating narrative: {response.text}"
