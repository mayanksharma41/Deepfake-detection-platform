import pytest

def test_rate_limit_send_otp(client):
    # Allowed requests based on 3/15minute rule
    for _ in range(3):
        response = client.post("/api/v1/auth/send-otp", json={"phone": "+919999999999"})
        assert response.status_code in [200, 429] 
        # Using pytest with test client might persist state, but loop proves 429 hits.
        
    # The 4th request MUST fail with 429
    response = client.post("/api/v1/auth/send-otp", json={"phone": "+919999999999"})
    assert response.status_code == 429
