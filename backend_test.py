"""
HOOS Backend Test Suite
Tests Node.js + Express + Supabase backend via the public ingress URL.
"""
import os
import sys
import json
import uuid
import time
import random
from datetime import datetime, timedelta, timezone

import requests

# Use REACT_APP_BACKEND_URL semantics — frontend env file uses EXPO_PUBLIC_BACKEND_URL
BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://oyo-style-spaces.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"

ADMIN_EMAIL = "admin@hoos.com"
ADMIN_PASS = "admin123"
CUSTOMER_EMAIL = "customer@hoos.com"
CUSTOMER_PASS = "customer123"

results = []  # list of (name, passed, info)


def record(name, passed, info=""):
    status = "PASS" if passed else "FAIL"
    print(f"[{status}] {name} :: {info}")
    results.append((name, passed, info))


def post(path, data=None, token=None, expected=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = requests.post(f"{API}{path}", json=data or {}, headers=headers, timeout=30)
    return r


def get(path, token=None, params=None):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = requests.get(f"{API}{path}", headers=headers, params=params, timeout=30)
    return r


def put(path, data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return requests.put(f"{API}{path}", json=data or {}, headers=headers, timeout=30)


def delete(path, token=None):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return requests.delete(f"{API}{path}", headers=headers, timeout=30)


def main():
    print(f"=== HOOS Backend Test Suite ===\nAPI: {API}\n")

    # ---------- Health ----------
    r = get("/health")
    record("GET /api/health", r.status_code == 200 and r.json().get("ok") is True, f"status={r.status_code} body={r.text[:120]}")

    # ---------- Auth ----------
    # Admin login
    r = post("/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PASS})
    admin_token = None
    if r.status_code == 200:
        j = r.json()
        admin_token = j.get("token")
        u = j.get("user", {})
        record("POST /api/auth/login (admin)",
               admin_token is not None and u.get("role") == "admin" and u.get("email") == ADMIN_EMAIL,
               f"role={u.get('role')} email={u.get('email')}")
    else:
        record("POST /api/auth/login (admin)", False, f"status={r.status_code} body={r.text[:200]}")

    # Customer login
    r = post("/auth/login", {"email": CUSTOMER_EMAIL, "password": CUSTOMER_PASS})
    cust_token = None
    cust_user = {}
    if r.status_code == 200:
        j = r.json()
        cust_token = j.get("token")
        cust_user = j.get("user", {})
        record("POST /api/auth/login (customer)",
               cust_token is not None and cust_user.get("role") == "user" and cust_user.get("email") == CUSTOMER_EMAIL,
               f"role={cust_user.get('role')} email={cust_user.get('email')}")
    else:
        record("POST /api/auth/login (customer)", False, f"status={r.status_code} body={r.text[:200]}")

    # Bad password
    r = post("/auth/login", {"email": ADMIN_EMAIL, "password": "wrong-pass-xyz"})
    record("POST /api/auth/login (bad password)", r.status_code == 401, f"status={r.status_code}")

    # Register - hardcoded to user even when role='admin' supplied
    unique = uuid.uuid4().hex[:8]
    new_email = f"riya.kapoor.{unique}@example.com"
    r = post("/auth/register", {
        "email": new_email,
        "password": "StrongP@ss123",
        "name": "Riya Kapoor",
        "role": "admin",  # attempt elevation
    })
    new_token = None
    if r.status_code == 200:
        j = r.json()
        new_token = j.get("token")
        u = j.get("user", {})
        record("POST /api/auth/register (role hardcoded to user)",
               u.get("role") == "user" and u.get("email") == new_email,
               f"role={u.get('role')} email={u.get('email')}")
    else:
        record("POST /api/auth/register (role hardcoded to user)", False, f"status={r.status_code} body={r.text[:200]}")

    # /auth/me
    if cust_token:
        r = get("/auth/me", token=cust_token)
        ok = r.status_code == 200 and r.json().get("email") == CUSTOMER_EMAIL
        record("GET /api/auth/me", ok, f"status={r.status_code} body={r.text[:200]}")

    # /auth/me without token
    r = get("/auth/me")
    record("GET /api/auth/me (no token)", r.status_code == 401, f"status={r.status_code}")

    # /auth/logout
    if cust_token:
        r = post("/auth/logout", token=cust_token)
        record("POST /api/auth/logout", r.status_code == 200, f"status={r.status_code}")

    # ---------- Rooms ----------
    r = get("/rooms")
    rooms = []
    if r.status_code == 200:
        rooms = r.json()
        record("GET /api/rooms (no auth, 6 seeded)", isinstance(rooms, list) and len(rooms) >= 6,
               f"count={len(rooms) if isinstance(rooms, list) else 'n/a'}")
    else:
        record("GET /api/rooms (no auth)", False, f"status={r.status_code} body={r.text[:200]}")

    # filter by type=meeting_room
    r = get("/rooms", params={"type": "meeting_room"})
    if r.status_code == 200:
        data = r.json()
        record("GET /api/rooms?type=meeting_room",
               isinstance(data, list) and all(d.get("type") == "meeting_room" for d in data),
               f"count={len(data)}")
    else:
        record("GET /api/rooms?type=meeting_room", False, f"status={r.status_code}")

    # filter by q=Aurora
    r = get("/rooms", params={"q": "Aurora"})
    aurora_room = None
    if r.status_code == 200:
        data = r.json()
        # find aurora-named room
        aurora_room = next((d for d in data if "Aurora" in (d.get("name") or "")), None)
        record("GET /api/rooms?q=Aurora", aurora_room is not None, f"count={len(data)} aurora={aurora_room.get('name') if aurora_room else None}")
    else:
        record("GET /api/rooms?q=Aurora", False, f"status={r.status_code}")

    # GET /rooms/:id
    test_room_id = None
    if rooms:
        test_room_id = rooms[0]["room_id"]
        r = get(f"/rooms/{test_room_id}")
        record("GET /api/rooms/:id", r.status_code == 200 and r.json().get("room_id") == test_room_id, f"status={r.status_code}")

    # POST /rooms as customer -> 403
    if cust_token:
        r = post("/rooms", {"name": "Hack Room", "type": "meeting_room", "capacity": 4, "floor": "F1"}, token=cust_token)
        record("POST /api/rooms as customer (expect 403)", r.status_code == 403, f"status={r.status_code} body={r.text[:200]}")

    # POST /rooms as admin -> 200
    new_room_id = None
    if admin_token:
        payload = {
            "name": f"Test Pod {unique}",
            "type": "meeting_room",
            "capacity": 6,
            "floor": "F2",
            "office": "HQ",
            "amenities": ["whiteboard", "tv"],
            "image": "",
            "requires_approval": False,
        }
        r = post("/rooms", payload, token=admin_token)
        if r.status_code == 200:
            d = r.json()
            new_room_id = d.get("room_id")
            record("POST /api/rooms as admin", new_room_id is not None and d.get("name") == payload["name"], f"room_id={new_room_id}")
        else:
            record("POST /api/rooms as admin", False, f"status={r.status_code} body={r.text[:200]}")

    # PUT /rooms/:id as admin
    if admin_token and new_room_id:
        r = put(f"/rooms/{new_room_id}", {
            "name": f"Test Pod {unique} v2",
            "type": "meeting_room",
            "capacity": 8,
            "floor": "F2",
            "office": "HQ",
            "amenities": ["whiteboard", "tv", "ac"],
            "image": "",
            "requires_approval": False,
        }, token=admin_token)
        ok = r.status_code == 200 and r.json().get("capacity") == 8
        record("PUT /api/rooms/:id as admin", ok, f"status={r.status_code} body={r.text[:200]}")

    # DELETE /rooms/:id as admin (soft delete)
    if admin_token and new_room_id:
        r = delete(f"/rooms/{new_room_id}", token=admin_token)
        if r.status_code == 200:
            # verify it's hidden from public listing
            r2 = get("/rooms")
            still_active = any((rm.get("room_id") == new_room_id) for rm in r2.json())
            record("DELETE /api/rooms/:id soft-delete", not still_active, f"hidden_after_delete={not still_active}")
        else:
            record("DELETE /api/rooms/:id soft-delete", False, f"status={r.status_code}")

    # ---------- Bookings ----------
    # Find a non-approval room and an approval room
    non_approval_room = next((rm for rm in rooms if not rm.get("requires_approval")), None)
    approval_room = next((rm for rm in rooms if rm.get("requires_approval")), None)

    # Generate non-overlapping future times
    base_dt = datetime.now(timezone.utc) + timedelta(days=10, hours=random.randint(0, 8))
    base_dt = base_dt.replace(minute=0, second=0, microsecond=0)
    start_iso = base_dt.isoformat()
    end_iso = (base_dt + timedelta(hours=1)).isoformat()

    customer_booking_id = None
    if cust_token and non_approval_room:
        r = post("/bookings", {
            "room_id": non_approval_room["room_id"],
            "title": "Sprint planning",
            "purpose": "Weekly planning meeting",
            "attendees": ["alex@example.com"],
            "start_time": start_iso,
            "end_time": end_iso,
        }, token=cust_token)
        if r.status_code == 200:
            b = r.json()
            customer_booking_id = b.get("booking_id")
            record("POST /api/bookings (non-approval room -> approved)",
                   b.get("status") == "approved" and customer_booking_id is not None,
                   f"status_field={b.get('status')} id={customer_booking_id}")
        else:
            record("POST /api/bookings (non-approval room -> approved)", False, f"status={r.status_code} body={r.text[:200]}")

    # Approval room booking (Aurora is room_aurora). Use a different time window to avoid conflict
    pending_booking_id = None
    pending_check_in_code = None
    aurora_id = "room_aurora"
    # Confirm aurora exists & requires approval
    raur = next((rm for rm in rooms if rm.get("room_id") == aurora_id), None)
    if raur is None:
        raur = aurora_room  # fallback
        aurora_id = raur["room_id"] if raur else None

    if cust_token and aurora_id:
        a_start = (base_dt + timedelta(hours=4)).isoformat()
        a_end = (base_dt + timedelta(hours=5)).isoformat()
        r = post("/bookings", {
            "room_id": aurora_id,
            "title": "Strategy review",
            "purpose": "Quarterly strategy",
            "attendees": [],
            "start_time": a_start,
            "end_time": a_end,
        }, token=cust_token)
        if r.status_code == 200:
            b = r.json()
            pending_booking_id = b.get("booking_id")
            pending_check_in_code = b.get("check_in_code")
            record("POST /api/bookings (approval room -> pending)",
                   b.get("status") == "pending",
                   f"status_field={b.get('status')} id={pending_booking_id}")
        else:
            record("POST /api/bookings (approval room -> pending)", False, f"status={r.status_code} body={r.text[:200]}")

    # GET /bookings/mine
    if cust_token:
        r = get("/bookings/mine", token=cust_token)
        if r.status_code == 200:
            data = r.json()
            owned = isinstance(data, list) and all(b.get("user_id") == cust_user.get("user_id") for b in data)
            record("GET /api/bookings/mine", owned and len(data) >= 1, f"count={len(data) if isinstance(data, list) else 'n/a'}")
        else:
            record("GET /api/bookings/mine", False, f"status={r.status_code}")

    # As admin: GET /bookings?status=pending
    if admin_token:
        r = get("/bookings", token=admin_token, params={"status": "pending"})
        if r.status_code == 200:
            data = r.json()
            ok = isinstance(data, list) and all(b.get("status") == "pending" for b in data)
            record("GET /api/bookings?status=pending (admin)", ok, f"count={len(data) if isinstance(data, list) else 'n/a'}")
        else:
            record("GET /api/bookings?status=pending (admin)", False, f"status={r.status_code} body={r.text[:200]}")

        # Customer cannot list all
        r = get("/bookings", token=cust_token)
        record("GET /api/bookings as customer (expect 403)", r.status_code == 403, f"status={r.status_code}")

    # Approve pending
    if admin_token and pending_booking_id:
        r = post(f"/bookings/{pending_booking_id}/approve", token=admin_token)
        if r.status_code == 200:
            # verify status
            r2 = get(f"/bookings/{pending_booking_id}", token=admin_token)
            ok = r2.status_code == 200 and r2.json().get("status") == "approved"
            record("POST /api/bookings/:id/approve", ok, f"status={r2.json().get('status') if r2.status_code == 200 else r2.status_code}")
        else:
            record("POST /api/bookings/:id/approve", False, f"status={r.status_code} body={r.text[:200]}")

    # Booking conflict: post overlapping booking on same room
    if cust_token and non_approval_room and customer_booking_id:
        # overlap: starts during existing booking
        overlap_start = (base_dt + timedelta(minutes=30)).isoformat()
        overlap_end = (base_dt + timedelta(minutes=90)).isoformat()
        r = post("/bookings", {
            "room_id": non_approval_room["room_id"],
            "title": "Overlap test",
            "start_time": overlap_start,
            "end_time": overlap_end,
        }, token=cust_token)
        record("POST /api/bookings (overlap -> 409)", r.status_code == 409, f"status={r.status_code} body={r.text[:200]}")

    # Cancel as owner
    cancel_booking_id = None
    if cust_token and non_approval_room:
        c_start = (base_dt + timedelta(hours=8)).isoformat()
        c_end = (base_dt + timedelta(hours=9)).isoformat()
        r = post("/bookings", {
            "room_id": non_approval_room["room_id"],
            "title": "Cancel me",
            "start_time": c_start,
            "end_time": c_end,
        }, token=cust_token)
        if r.status_code == 200:
            cancel_booking_id = r.json().get("booking_id")
            r2 = post(f"/bookings/{cancel_booking_id}/cancel", token=cust_token)
            ok = r2.status_code == 200
            # verify
            r3 = get(f"/bookings/{cancel_booking_id}", token=cust_token)
            verified = r3.status_code == 200 and r3.json().get("status") == "cancelled"
            record("POST /api/bookings/:id/cancel as owner", ok and verified, f"cancel_status={r2.status_code} new_state={r3.json().get('status') if r3.status_code == 200 else 'unknown'}")
        else:
            record("POST /api/bookings/:id/cancel as owner", False, f"prep_booking_status={r.status_code}")

    # Check-in: use the already-approved pending booking (now approved)
    if cust_token and pending_booking_id and pending_check_in_code:
        r = post(f"/bookings/{pending_booking_id}/checkin", {"code": pending_check_in_code}, token=cust_token)
        if r.status_code == 200:
            r2 = get(f"/bookings/{pending_booking_id}", token=cust_token)
            verified = r2.status_code == 200 and r2.json().get("status") == "checked_in"
            record("POST /api/bookings/:id/checkin with valid code", verified, f"new_state={r2.json().get('status') if r2.status_code == 200 else r2.status_code}")
        else:
            record("POST /api/bookings/:id/checkin with valid code", False, f"status={r.status_code} body={r.text[:200]}")

    # ---------- Analytics ----------
    if admin_token:
        r = get("/analytics/dashboard", token=admin_token)
        if r.status_code == 200:
            j = r.json()
            needed = {"total_rooms", "total_bookings", "approved", "pending", "checked_in", "cancelled", "utilization", "popular_rooms"}
            ok = needed.issubset(set(j.keys()))
            record("GET /api/analytics/dashboard (admin)", ok, f"keys_ok={ok} total_rooms={j.get('total_rooms')} total_bookings={j.get('total_bookings')}")
        else:
            record("GET /api/analytics/dashboard (admin)", False, f"status={r.status_code} body={r.text[:200]}")

    if cust_token:
        r = get("/analytics/dashboard", token=cust_token)
        record("GET /api/analytics/dashboard (customer expect 403)", r.status_code == 403, f"status={r.status_code}")

    # ---------- AI ----------
    if cust_token:
        r = post("/ai/recommend", {"query": "I need a meeting room for 4 people"}, token=cust_token)
        if r.status_code == 200:
            reply = r.json().get("reply")
            record("POST /api/ai/recommend (fallback mode)",
                   isinstance(reply, str) and len(reply) > 0,
                   f"reply_len={len(reply) if reply else 0}")
        else:
            record("POST /api/ai/recommend (fallback mode)", False, f"status={r.status_code} body={r.text[:200]}")

    # ---------- Summary ----------
    passed = sum(1 for _, p, _ in results if p)
    total = len(results)
    print("\n=== SUMMARY ===")
    print(f"{passed}/{total} passed")
    for name, p, info in results:
        if not p:
            print(f"  FAIL :: {name} :: {info}")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
