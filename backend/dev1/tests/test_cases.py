import pytest

def test_create_case_guest(client):
    # Get guest token
    guest_res = client.post("/api/v1/auth/guest-token")
    token = guest_res.json()["guest_token"]
    
    # Create case
    headers = {"Authorization": f"Bearer {token}"}
    case_data = {
        "platform": "instagram",
        "content_url": "https://instagram.com/fake_video",
        "is_intimate": True
    }
    response = client.post("/api/v1/cases", headers=headers, json=case_data)
    
    assert response.status_code == 200
    assert response.json()["platform"] == "instagram"
    assert response.json()["status"] == "open"
    assert response.json()["guest_id"] is not None
