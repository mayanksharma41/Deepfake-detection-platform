import pytest

def test_legal_sections(client):
    req = {
        "is_intimate": True,
        "is_minor": False,
        "verdict": "deepfake",
        "platform": "instagram",
        "content_type": "video"
    }
    response = client.post("/api/v1/legal/sections", json=req)
    assert response.status_code == 200
    data = response.json()
    assert "66E" in data["sections"]
    assert "4" in data["sections"]

@pytest.mark.asyncio
def test_legal_narrative(client):
    req = {
        "case_details": "A fake video was posted on Instagram.",
        "matched_sections": ["66E", "IT_RULES_4"]
    }
    response = client.post("/api/v1/legal/narrative", json=req)
    assert response.status_code == 200
    assert "[MOCKED NARRATIVE]" in response.json()["narrative"]
