import httpx
import json

def test_run():
    url = "http://localhost:8000/api/v1/agent/run"
    payload = {
        "session_id": "test-session-123",
        "case_id": "test-case-123",
        "platform": "Instagram",
        "confidence": 95.5,
        "is_intimate": True,
        "is_minor": False,
        "content_url": "http://example.com/fake"
    }
    try:
        resp = httpx.post(url, json=payload, timeout=10)
        print(f"Status Code: {resp.status_code}")
        print(f"Response: {resp.text}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_run()
