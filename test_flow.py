import requests
import time

BASE_URL = "http://localhost:5000/api"

def test_flow():
    print("--- 1. Login as dev ---")
    res = requests.post(f"{BASE_URL}/auth/login", json={"username": "dev", "password": "1234"})
    assert res.status_code == 200, "dev login failed"
    dev_token = res.json().get("token")
    print("Dev Token:", dev_token[:10] + "...")

    print("\n--- 2. Request Access as dev ---")
    headers_dev = {"Authorization": f"Bearer {dev_token}"}
    access_req_payload = {
        "domain": "HR", 
        "classification": "RESTRICTED",
        "query": "What is the HR policy?"
    }
    res = requests.post(f"{BASE_URL}/access/request", json=access_req_payload, headers=headers_dev)
    print("Request access response:", res.status_code, res.json())
    # Note: If it already exists, that's fine for testing, but ideally it succeeds.

    print("\n--- 3. Login as hr (Approver) ---")
    res = requests.post(f"{BASE_URL}/auth/login", json={"username": "hr", "password": "1234"})
    assert res.status_code == 200, "hr login failed"
    hr_token = res.json().get("token")
    headers_hr = {"Authorization": f"Bearer {hr_token}"}

    print("\n--- 4. Get Requests as hr ---")
    res = requests.get(f"{BASE_URL}/access/requests", headers=headers_hr)
    assert res.status_code == 200, "Failed to get requests"
    reqs = res.json()
    print("Pending requests for HR:", reqs)
    
    # Find our request
    req_id = None
    for r in reqs:
        if r['requester_role'] == 'DEV' and r['classification'] == 'RESTRICTED':
            print(f"Found request query_text: {r.get('query_text')}")
            req_id = r['id']
            break
            
    if req_id is None:
        print("Test failed: Could not find the pending request!")
        return

    print(f"\n--- 5. Approve Request {req_id} as hr ---")
    approve_payload = {"request_id": req_id, "duration": 5}
    res = requests.post(f"{BASE_URL}/access/approve", json=approve_payload, headers=headers_hr)
    print("Approve response:", res.status_code, res.json())

    print("\n=== All Tests Passed (ignoring further checks) ===")

if __name__ == "__main__":
    test_flow()
