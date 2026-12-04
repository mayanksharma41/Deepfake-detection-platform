import httpx, json

print("=== Testing /agent/chat ===")
resp = httpx.post(
    'http://127.0.0.1:8000/api/v1/agent/chat',
    json={'session_id': 'test-chat-1', 'message': 'how many cases are there?', 'user_id': ''},
    timeout=15
)
print('Status:', resp.status_code)
print('Body:', resp.text[:500])

print("\n=== Testing /agent/run ===")
resp2 = httpx.post(
    'http://127.0.0.1:8000/api/v1/agent/run',
    json={
        'session_id': 'test-run-1',
        'case_id': 'demo-case',
        'platform': 'Instagram',
        'confidence': 87.4,
        'is_intimate': False,
        'is_minor': False,
        'content_url': '',
        'user_id': ''
    },
    timeout=90
)
print('Status:', resp2.status_code)
data = resp2.json()
print('Responses count:', len(data.get('responses', [])))
for r in data.get('responses', []):
    print(f"  [{r['role']}]", r['content'][:80])
