import pytest
from httpx import AsyncClient

def test_send_otp(client):
    response = client.post("/api/v1/auth/send-otp", json={"phone": "+919999999999"})
    assert response.status_code == 200
    assert response.json()["message"] == "OTP sent"

def test_verify_otp(client):
    # Send OTP first
    client.post("/api/v1/auth/send-otp", json={"phone": "+918888888888"})
    
    # Verify with demo OTP
    response = client.post("/api/v1/auth/verify-otp", json={"phone": "+918888888888", "otp": "123456"})
    assert response.status_code == 200
    assert "access_token" in response.json()
    assert "user" in response.json()

def test_guest_token(client):
    response = client.post("/api/v1/auth/guest-token")
    assert response.status_code == 200
    assert "guest_token" in response.json()
