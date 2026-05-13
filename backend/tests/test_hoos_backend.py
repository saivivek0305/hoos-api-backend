"""HOOS backend pytest suite covering auth, rooms, bookings, analytics, AI, notifications."""
import os
import time
import uuid
import pytest
import requests
from datetime import datetime, timezone, timedelta

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://office-automation-3.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"

DEMO = {
    "admin": ("admin@hoos.com", "admin123"),
    "hr": ("hr@hoos.com", "hr123456"),
    "employee": ("employee@hoos.com", "emp12345"),
}

session = requests.Session()
session.headers.update({"Content-Type": "application/json"})


def _login(email, pwd):
    r = session.post(f"{API}/auth/login", json={"email": email, "password": pwd}, timeout=15)
    assert r.status_code == 200, f"login {email} -> {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and "user" in data
    return data["token"], data["user"]


@pytest.fixture(scope="module")
def tokens():
    return {role: _login(e, p) for role, (e, p) in DEMO.items()}


# ===== AUTH =====
def test_health():
    r = session.get(f"{API}/", timeout=10)
    assert r.status_code == 200 and r.json().get("ok") is True


@pytest.mark.parametrize("role", ["admin", "hr", "employee"])
def test_demo_login(role):
    email, pwd = DEMO[role]
    token, user = _login(email, pwd)
    assert user["role"] == role and user["email"] == email


def test_login_wrong_password():
    r = session.post(f"{API}/auth/login", json={"email": "admin@hoos.com", "password": "wrong"}, timeout=10)
    assert r.status_code == 401


def test_register_and_me():
    email = f"test_{uuid.uuid4().hex[:8]}@hoos.com"
    r = session.post(f"{API}/auth/register", json={"email": email, "password": "pass1234", "name": "Test User", "role": "employee"}, timeout=10)
    assert r.status_code == 200, r.text
    j = r.json()
    token = j["token"]
    assert j["user"]["email"] == email
    me = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"}, timeout=10)
    assert me.status_code == 200
    assert me.json()["email"] == email


def test_me_without_token():
    r = session.get(f"{API}/auth/me", timeout=10)
    assert r.status_code == 401


# ===== ROOMS =====
def test_rooms_list_seeded():
    r = session.get(f"{API}/rooms", timeout=10)
    assert r.status_code == 200
    rooms = r.json()
    assert isinstance(rooms, list) and len(rooms) >= 6
    assert all("room_id" in x and "capacity" in x and "amenities" in x for x in rooms)


def test_rooms_filter_by_type():
    r = session.get(f"{API}/rooms", params={"type": "desk"}, timeout=10)
    assert r.status_code == 200
    rooms = r.json()
    assert all(x["type"] == "desk" for x in rooms)


def test_rooms_search_q():
    r = session.get(f"{API}/rooms", params={"q": "Aurora"}, timeout=10)
    assert r.status_code == 200 and any("Aurora" in x["name"] for x in r.json())


def test_get_room_by_id():
    rooms = session.get(f"{API}/rooms", timeout=10).json()
    rid = rooms[0]["room_id"]
    r = session.get(f"{API}/rooms/{rid}", timeout=10)
    assert r.status_code == 200 and r.json()["room_id"] == rid


def test_create_room_admin_and_403_for_employee(tokens):
    admin_t = tokens["admin"][0]; emp_t = tokens["employee"][0]
    payload = {"name": f"TEST_Room_{uuid.uuid4().hex[:6]}", "type": "meeting_room",
               "capacity": 6, "floor": "1F", "amenities": ["Wifi"], "requires_approval": False}
    # employee blocked
    r = session.post(f"{API}/rooms", json=payload, headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert r.status_code == 403
    # admin ok
    r = session.post(f"{API}/rooms", json=payload, headers={"Authorization": f"Bearer {admin_t}"}, timeout=10)
    assert r.status_code == 200, r.text
    room = r.json()
    assert room["name"] == payload["name"]
    # verify GET persists
    g = session.get(f"{API}/rooms/{room['room_id']}", timeout=10)
    assert g.status_code == 200 and g.json()["name"] == payload["name"]
    # cleanup soft-delete
    session.delete(f"{API}/rooms/{room['room_id']}", headers={"Authorization": f"Bearer {admin_t}"}, timeout=10)


# ===== BOOKINGS =====
def _pick_room(approval=False):
    rooms = session.get(f"{API}/rooms", timeout=10).json()
    for r in rooms:
        if bool(r.get("requires_approval")) == approval:
            return r
    return rooms[0]


def test_booking_auto_approve_and_conflict(tokens):
    emp_t = tokens["employee"][0]
    room = _pick_room(approval=False)
    start = (datetime.now(timezone.utc) + timedelta(days=1, hours=2)).replace(microsecond=0).isoformat()
    end = (datetime.now(timezone.utc) + timedelta(days=1, hours=3)).replace(microsecond=0).isoformat()
    payload = {"room_id": room["room_id"], "title": "TEST Sync", "start_time": start, "end_time": end, "attendees": []}
    r = session.post(f"{API}/bookings", json=payload, headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["status"] == "approved"
    assert len(b.get("check_in_code", "")) == 6

    # conflict
    r2 = session.post(f"{API}/bookings", json=payload, headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert r2.status_code == 409

    # mine
    mine = session.get(f"{API}/bookings/mine", headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert mine.status_code == 200 and any(x["booking_id"] == b["booking_id"] for x in mine.json())

    # checkin with wrong code
    bad = session.post(f"{API}/bookings/{b['booking_id']}/checkin", json={"code": "000000"},
                      headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert bad.status_code == 400
    # correct code
    ok = session.post(f"{API}/bookings/{b['booking_id']}/checkin", json={"code": b["check_in_code"]},
                     headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert ok.status_code == 200
    # verify status
    g = session.get(f"{API}/bookings/{b['booking_id']}", headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert g.status_code == 200 and g.json()["status"] == "checked_in"


def test_booking_requires_approval_flow(tokens):
    emp_t = tokens["employee"][0]; admin_t = tokens["admin"][0]
    room = _pick_room(approval=True)
    if not room.get("requires_approval"):
        pytest.skip("No approval room seeded")
    start = (datetime.now(timezone.utc) + timedelta(days=2, hours=5)).replace(microsecond=0).isoformat()
    end = (datetime.now(timezone.utc) + timedelta(days=2, hours=6)).replace(microsecond=0).isoformat()
    r = session.post(f"{API}/bookings", json={"room_id": room["room_id"], "title": "TEST Approval",
                    "start_time": start, "end_time": end},
                    headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["status"] == "pending"

    # admin lists all & approves
    al = session.get(f"{API}/bookings", headers={"Authorization": f"Bearer {admin_t}"}, timeout=10)
    assert al.status_code == 200
    # employee can't list all
    emp_all = session.get(f"{API}/bookings", headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert emp_all.status_code == 403

    ap = session.post(f"{API}/bookings/{b['booking_id']}/approve",
                     headers={"Authorization": f"Bearer {admin_t}"}, timeout=10)
    assert ap.status_code == 200
    g = session.get(f"{API}/bookings/{b['booking_id']}", headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert g.json()["status"] == "approved"

    cancel = session.post(f"{API}/bookings/{b['booking_id']}/cancel",
                         headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert cancel.status_code == 200


# ===== NOTIFICATIONS =====
def test_notifications(tokens):
    emp_t = tokens["employee"][0]
    r = session.get(f"{API}/notifications", headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert r.status_code == 200
    notifs = r.json()
    if notifs:
        nid = notifs[0]["notif_id"]
        m = session.post(f"{API}/notifications/{nid}/read", headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
        assert m.status_code == 200


# ===== ANALYTICS =====
def test_analytics_admin_only(tokens):
    admin_t = tokens["admin"][0]; emp_t = tokens["employee"][0]
    r = session.get(f"{API}/analytics/dashboard", headers={"Authorization": f"Bearer {admin_t}"}, timeout=10)
    assert r.status_code == 200, r.text
    d = r.json()
    for k in ["total_rooms", "total_bookings", "utilization", "no_show_rate", "popular_rooms"]:
        assert k in d
    # employee forbidden
    f = session.get(f"{API}/analytics/dashboard", headers={"Authorization": f"Bearer {emp_t}"}, timeout=10)
    assert f.status_code == 403


# ===== AI =====
def test_ai_recommend(tokens):
    emp_t = tokens["employee"][0]
    r = session.post(f"{API}/ai/recommend",
                    json={"query": "I need a quiet room for a 4-person interview tomorrow"},
                    headers={"Authorization": f"Bearer {emp_t}"}, timeout=60)
    assert r.status_code == 200, r.text
    reply = r.json().get("reply", "")
    assert isinstance(reply, str) and len(reply) > 20, f"AI reply too short: {reply!r}"
