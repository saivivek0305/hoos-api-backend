from fastapi import FastAPI, APIRouter, HTTPException, Header, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import asyncio
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
import uuid
import jwt
import bcrypt
import httpx
from datetime import datetime, timezone, timedelta
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'hoos-secret-change-me-prod')
JWT_ALGO = 'HS256'
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', 'sk-emergent-fFf8301A94f3a8cC69')

app = FastAPI()
api_router = APIRouter(prefix="/api")

# ===== MODELS =====
Role = Literal['employee', 'hr', 'admin']
RoomType = Literal['meeting_room', 'conference_hall', 'interview_cabin', 'desk']
BookingStatus = Literal['pending', 'approved', 'rejected', 'checked_in', 'completed', 'cancelled']


class User(BaseModel):
    user_id: str
    email: str
    name: str
    role: Role = 'employee'
    picture: Optional[str] = None
    auth_provider: Literal['local', 'google'] = 'local'
    created_at: str


class RegisterReq(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: Role = 'employee'


class LoginReq(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionReq(BaseModel):
    session_token: str


class Room(BaseModel):
    room_id: str = Field(default_factory=lambda: f"room_{uuid.uuid4().hex[:10]}")
    name: str
    type: RoomType
    capacity: int
    floor: str
    office: str = "HQ"
    amenities: List[str] = []
    image: str = ""
    requires_approval: bool = False
    is_active: bool = True
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class RoomCreate(BaseModel):
    name: str
    type: RoomType
    capacity: int
    floor: str
    office: str = "HQ"
    amenities: List[str] = []
    image: str = ""
    requires_approval: bool = False


class Booking(BaseModel):
    booking_id: str = Field(default_factory=lambda: f"bk_{uuid.uuid4().hex[:10]}")
    room_id: str
    user_id: str
    user_name: str
    title: str
    purpose: str = ""
    attendees: List[str] = []
    start_time: str  # ISO
    end_time: str
    status: BookingStatus = 'pending'
    check_in_code: str = Field(default_factory=lambda: str(uuid.uuid4().int)[:6])
    checked_in_at: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class BookingCreate(BaseModel):
    room_id: str
    title: str
    purpose: str = ""
    attendees: List[str] = []
    start_time: str
    end_time: str


class Notification(BaseModel):
    notif_id: str = Field(default_factory=lambda: f"n_{uuid.uuid4().hex[:10]}")
    user_id: str
    title: str
    body: str
    read: bool = False
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class AIReq(BaseModel):
    query: str
    capacity: Optional[int] = None
    time_window: Optional[str] = None


# ===== UTILS =====
def hash_pwd(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def verify_pwd(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False


def make_jwt(user_id: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(days=7)
    return jwt.encode({'sub': user_id, 'exp': exp}, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(401, "Missing token")
    token = authorization.split(' ', 1)[1]
    user_id = None
    # Try JWT first
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        user_id = payload.get('sub')
    except Exception:
        pass
    # Try Google session token
    if not user_id:
        session = await db.user_sessions.find_one({'session_token': token}, {'_id': 0})
        if session:
            exp = session.get('expires_at')
            if isinstance(exp, str):
                exp_dt = datetime.fromisoformat(exp)
            else:
                exp_dt = exp
            if exp_dt and exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            if exp_dt and exp_dt > datetime.now(timezone.utc):
                user_id = session.get('user_id')
    if not user_id:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({'user_id': user_id}, {'_id': 0, 'password_hash': 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user


def require_roles(*roles):
    async def dep(user=Depends(get_current_user)):
        if user.get('role') not in roles:
            raise HTTPException(403, "Insufficient permissions")
        return user
    return dep


def overlaps(a_start, a_end, b_start, b_end) -> bool:
    return a_start < b_end and b_start < a_end


# ===== AUTH =====
@api_router.post("/auth/register")
async def register(req: RegisterReq):
    existing = await db.users.find_one({'email': req.email.lower()})
    if existing:
        raise HTTPException(400, "Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user = {
        'user_id': user_id,
        'email': req.email.lower(),
        'name': req.name,
        'role': req.role,
        'auth_provider': 'local',
        'password_hash': hash_pwd(req.password),
        'picture': None,
        'created_at': datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user)
    token = make_jwt(user_id)
    user.pop('password_hash', None)
    user.pop('_id', None)
    return {'token': token, 'user': user}


@api_router.post("/auth/login")
async def login(req: LoginReq):
    user = await db.users.find_one({'email': req.email.lower()})
    if not user or not user.get('password_hash') or not verify_pwd(req.password, user['password_hash']):
        raise HTTPException(401, "Invalid credentials")
    token = make_jwt(user['user_id'])
    user.pop('password_hash', None)
    user.pop('_id', None)
    return {'token': token, 'user': user}


@api_router.post("/auth/google-session")
async def google_session(req: GoogleSessionReq):
    """Verify session token from Emergent and upsert user."""
    async with httpx.AsyncClient() as hc:
        r = await hc.get(
            'https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data',
            headers={'X-Session-ID': req.session_token},
            timeout=15.0,
        )
    if r.status_code != 200:
        raise HTTPException(401, "Invalid Google session")
    data = r.json()
    email = data['email'].lower()
    name = data.get('name', email.split('@')[0])
    picture = data.get('picture')
    session_token = data.get('session_token', req.session_token)

    existing = await db.users.find_one({'email': email})
    if existing:
        user_id = existing['user_id']
        await db.users.update_one({'user_id': user_id}, {'$set': {'name': name, 'picture': picture}})
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            'user_id': user_id, 'email': email, 'name': name,
            'role': 'employee', 'auth_provider': 'google',
            'picture': picture,
            'created_at': datetime.now(timezone.utc).isoformat(),
        })

    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.update_one(
        {'session_token': session_token},
        {'$set': {
            'session_token': session_token, 'user_id': user_id,
            'expires_at': expires_at.isoformat(),
            'created_at': datetime.now(timezone.utc).isoformat(),
        }},
        upsert=True,
    )
    user = await db.users.find_one({'user_id': user_id}, {'_id': 0, 'password_hash': 0})
    return {'token': session_token, 'user': user}


@api_router.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


@api_router.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith('Bearer '):
        token = authorization.split(' ', 1)[1]
        await db.user_sessions.delete_one({'session_token': token})
    return {'ok': True}


# ===== ROOMS =====
@api_router.get("/rooms")
async def list_rooms(type: Optional[str] = None, q: Optional[str] = None):
    query = {'is_active': True}
    if type:
        query['type'] = type
    if q:
        query['name'] = {'$regex': q, '$options': 'i'}
    rooms = await db.rooms.find(query, {'_id': 0}).to_list(500)
    return rooms


@api_router.get("/rooms/{room_id}")
async def get_room(room_id: str):
    room = await db.rooms.find_one({'room_id': room_id}, {'_id': 0})
    if not room:
        raise HTTPException(404, "Room not found")
    return room


@api_router.post("/rooms")
async def create_room(req: RoomCreate, user=Depends(require_roles('admin'))):
    room = Room(**req.dict())
    await db.rooms.insert_one(room.dict())
    return room.dict()


@api_router.put("/rooms/{room_id}")
async def update_room(room_id: str, req: RoomCreate, user=Depends(require_roles('admin'))):
    res = await db.rooms.update_one({'room_id': room_id}, {'$set': req.dict()})
    if res.matched_count == 0:
        raise HTTPException(404, "Room not found")
    room = await db.rooms.find_one({'room_id': room_id}, {'_id': 0})
    return room


@api_router.delete("/rooms/{room_id}")
async def delete_room(room_id: str, user=Depends(require_roles('admin'))):
    await db.rooms.update_one({'room_id': room_id}, {'$set': {'is_active': False}})
    return {'ok': True}


@api_router.get("/rooms/{room_id}/availability")
async def availability(room_id: str, date: str):
    """Return existing bookings for the room on the given date (YYYY-MM-DD)."""
    start = f"{date}T00:00:00+00:00"
    end = f"{date}T23:59:59+00:00"
    bookings = await db.bookings.find({
        'room_id': room_id,
        'status': {'$in': ['pending', 'approved', 'checked_in']},
        'start_time': {'$gte': start, '$lte': end},
    }, {'_id': 0}).to_list(200)
    return bookings


# ===== BOOKINGS =====
@api_router.post("/bookings")
async def create_booking(req: BookingCreate, user=Depends(get_current_user)):
    room = await db.rooms.find_one({'room_id': req.room_id}, {'_id': 0})
    if not room:
        raise HTTPException(404, "Room not found")
    # Conflict check
    existing = await db.bookings.find({
        'room_id': req.room_id,
        'status': {'$in': ['pending', 'approved', 'checked_in']},
    }, {'_id': 0}).to_list(500)
    for b in existing:
        if overlaps(req.start_time, req.end_time, b['start_time'], b['end_time']):
            raise HTTPException(409, "Time slot conflicts with another booking")

    status = 'pending' if room.get('requires_approval') else 'approved'
    booking = Booking(
        **req.dict(),
        user_id=user['user_id'],
        user_name=user['name'],
        status=status,
    )
    await db.bookings.insert_one(booking.dict())
    # Notify user
    await db.notifications.insert_one(Notification(
        user_id=user['user_id'],
        title=f"Booking {status}",
        body=f"Your booking for {room['name']} is {status}.",
    ).dict())
    # Notify admins/hr if approval needed
    if status == 'pending':
        approvers = await db.users.find({'role': {'$in': ['admin', 'hr']}}, {'_id': 0}).to_list(50)
        for a in approvers:
            await db.notifications.insert_one(Notification(
                user_id=a['user_id'],
                title="Approval needed",
                body=f"{user['name']} requested {room['name']}.",
            ).dict())
    return booking.dict()


@api_router.get("/bookings/mine")
async def my_bookings(user=Depends(get_current_user)):
    items = await db.bookings.find({'user_id': user['user_id']}, {'_id': 0}).sort('start_time', -1).to_list(200)
    return items


@api_router.get("/bookings")
async def all_bookings(status: Optional[str] = None, user=Depends(require_roles('admin', 'hr'))):
    q = {}
    if status:
        q['status'] = status
    items = await db.bookings.find(q, {'_id': 0}).sort('start_time', -1).to_list(500)
    return items


@api_router.get("/bookings/{booking_id}")
async def get_booking(booking_id: str, user=Depends(get_current_user)):
    b = await db.bookings.find_one({'booking_id': booking_id}, {'_id': 0})
    if not b:
        raise HTTPException(404, "Not found")
    if b['user_id'] != user['user_id'] and user['role'] not in ('admin', 'hr'):
        raise HTTPException(403, "Forbidden")
    return b


@api_router.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: str, user=Depends(get_current_user)):
    b = await db.bookings.find_one({'booking_id': booking_id})
    if not b:
        raise HTTPException(404, "Not found")
    if b['user_id'] != user['user_id'] and user['role'] not in ('admin', 'hr'):
        raise HTTPException(403, "Forbidden")
    await db.bookings.update_one({'booking_id': booking_id}, {'$set': {'status': 'cancelled'}})
    return {'ok': True}


@api_router.post("/bookings/{booking_id}/approve")
async def approve_booking(booking_id: str, user=Depends(require_roles('admin', 'hr'))):
    b = await db.bookings.find_one({'booking_id': booking_id})
    if not b:
        raise HTTPException(404, "Not found")
    await db.bookings.update_one({'booking_id': booking_id}, {'$set': {'status': 'approved'}})
    await db.notifications.insert_one(Notification(
        user_id=b['user_id'], title="Booking approved",
        body=f"Your booking '{b['title']}' was approved.",
    ).dict())
    return {'ok': True}


@api_router.post("/bookings/{booking_id}/reject")
async def reject_booking(booking_id: str, user=Depends(require_roles('admin', 'hr'))):
    b = await db.bookings.find_one({'booking_id': booking_id})
    if not b:
        raise HTTPException(404, "Not found")
    await db.bookings.update_one({'booking_id': booking_id}, {'$set': {'status': 'rejected'}})
    await db.notifications.insert_one(Notification(
        user_id=b['user_id'], title="Booking rejected",
        body=f"Your booking '{b['title']}' was rejected.",
    ).dict())
    return {'ok': True}


class CheckInReq(BaseModel):
    code: str


@api_router.post("/bookings/{booking_id}/checkin")
async def check_in(booking_id: str, req: CheckInReq, user=Depends(get_current_user)):
    b = await db.bookings.find_one({'booking_id': booking_id})
    if not b:
        raise HTTPException(404, "Not found")
    if b['check_in_code'] != req.code:
        raise HTTPException(400, "Invalid code")
    if b['status'] != 'approved':
        raise HTTPException(400, f"Cannot check in (status: {b['status']})")
    await db.bookings.update_one({'booking_id': booking_id}, {'$set': {
        'status': 'checked_in',
        'checked_in_at': datetime.now(timezone.utc).isoformat(),
    }})
    return {'ok': True}


# ===== NOTIFICATIONS =====
@api_router.get("/notifications")
async def list_notifications(user=Depends(get_current_user)):
    items = await db.notifications.find({'user_id': user['user_id']}, {'_id': 0}).sort('created_at', -1).to_list(100)
    return items


@api_router.post("/notifications/{notif_id}/read")
async def mark_read(notif_id: str, user=Depends(get_current_user)):
    await db.notifications.update_one(
        {'notif_id': notif_id, 'user_id': user['user_id']},
        {'$set': {'read': True}},
    )
    return {'ok': True}


# ===== ANALYTICS =====
@api_router.get("/analytics/dashboard")
async def analytics(user=Depends(require_roles('admin', 'hr'))):
    total_rooms = await db.rooms.count_documents({'is_active': True})
    total_bookings = await db.bookings.count_documents({})
    approved = await db.bookings.count_documents({'status': 'approved'})
    pending = await db.bookings.count_documents({'status': 'pending'})
    checked_in = await db.bookings.count_documents({'status': 'checked_in'})
    cancelled = await db.bookings.count_documents({'status': 'cancelled'})

    # popular rooms
    pipeline = [
        {'$match': {'status': {'$in': ['approved', 'checked_in', 'completed']}}},
        {'$group': {'_id': '$room_id', 'count': {'$sum': 1}}},
        {'$sort': {'count': -1}},
        {'$limit': 5},
    ]
    pop = await db.bookings.aggregate(pipeline).to_list(10)
    popular = []
    for p in pop:
        r = await db.rooms.find_one({'room_id': p['_id']}, {'_id': 0, 'name': 1})
        popular.append({'room': r['name'] if r else 'Unknown', 'count': p['count']})

    no_show_rate = 0
    completed_total = approved + checked_in
    if completed_total > 0:
        no_shows = max(0, approved - checked_in)
        no_show_rate = round((no_shows / completed_total) * 100, 1)

    utilization = round((approved + checked_in) / max(total_bookings, 1) * 100, 1)
    return {
        'total_rooms': total_rooms,
        'total_bookings': total_bookings,
        'approved': approved,
        'pending': pending,
        'checked_in': checked_in,
        'cancelled': cancelled,
        'utilization': utilization,
        'no_show_rate': no_show_rate,
        'popular_rooms': popular,
    }


# ===== AI RECOMMEND =====
@api_router.post("/ai/recommend")
async def ai_recommend(req: AIReq, user=Depends(get_current_user)):
    rooms = await db.rooms.find({'is_active': True}, {'_id': 0}).to_list(100)
    room_summary = "\n".join([
        f"- {r['name']} ({r['type']}, capacity {r['capacity']}, floor {r['floor']}, amenities: {', '.join(r.get('amenities', []) or ['none'])})"
        for r in rooms
    ])
    system_msg = (
        "You are HOOS, an enterprise workplace AI assistant. "
        "Recommend the BEST 2-3 rooms from the list based on the user's need. "
        "Be concise: name each room, why it fits, and one short tip. Use friendly markdown."
    )
    prompt = f"Available rooms:\n{room_summary}\n\nUser request: {req.query}"
    if req.capacity:
        prompt += f"\nMin capacity: {req.capacity}"
    if req.time_window:
        prompt += f"\nTime window: {req.time_window}"
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"hoos-{user['user_id']}-{uuid.uuid4().hex[:8]}",
            system_message=system_msg,
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        reply = await chat.send_message(UserMessage(text=prompt))
        return {'reply': reply}
    except Exception as e:
        logging.exception("AI error")
        return {'reply': f"AI temporarily unavailable. Try browsing rooms manually.\n\n(Debug: {str(e)[:120]})"}


# ===== HEALTH =====
@api_router.get("/")
async def root():
    return {"message": "HOOS API", "ok": True}


# ===== SEED =====
async def seed():
    # Indexes
    await db.users.create_index('email', unique=True)
    await db.users.create_index('user_id', unique=True)
    await db.user_sessions.create_index('session_token', unique=True)
    await db.rooms.create_index('room_id', unique=True)
    await db.bookings.create_index('booking_id', unique=True)

    if await db.users.count_documents({}) == 0:
        users = [
            {'user_id': 'user_admin01', 'email': 'admin@hoos.com', 'name': 'Aarav Admin',
             'role': 'admin', 'auth_provider': 'local',
             'password_hash': hash_pwd('admin123'),
             'picture': None, 'created_at': datetime.now(timezone.utc).isoformat()},
            {'user_id': 'user_hr01', 'email': 'hr@hoos.com', 'name': 'Hina HR',
             'role': 'hr', 'auth_provider': 'local',
             'password_hash': hash_pwd('hr123456'),
             'picture': None, 'created_at': datetime.now(timezone.utc).isoformat()},
            {'user_id': 'user_emp01', 'email': 'employee@hoos.com', 'name': 'Ethan Employee',
             'role': 'employee', 'auth_provider': 'local',
             'password_hash': hash_pwd('emp12345'),
             'picture': None, 'created_at': datetime.now(timezone.utc).isoformat()},
        ]
        await db.users.insert_many(users)
        logging.info("Seeded users")

    if await db.rooms.count_documents({}) == 0:
        rooms = [
            Room(name="Aurora Boardroom", type="conference_hall", capacity=20,
                 floor="5F", amenities=["TV", "Whiteboard", "Video Conf"],
                 image="https://images.unsplash.com/photo-1766802981801-4b4a9a1d8f1c?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NjV8MHwxfHNlYXJjaHwzfHxtb2Rlcm4lMjBnbGFzcyUyMG1lZXRpbmclMjByb29tJTIwb2ZmaWNlfGVufDB8fHx8MTc3ODU5MTQ2OHww&ixlib=rb-4.1.0&q=85",
                 requires_approval=True),
            Room(name="Nimbus Meeting Room", type="meeting_room", capacity=8,
                 floor="3F", amenities=["TV", "Whiteboard"],
                 image="https://images.pexels.com/photos/260689/pexels-photo-260689.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"),
            Room(name="Orion Interview Cabin", type="interview_cabin", capacity=4,
                 floor="4F", amenities=["Soundproof", "Camera"],
                 image="https://images.unsplash.com/photo-1766802981801-4b4a9a1d8f1c?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NjV8MHwxfHNlYXJjaHwzfHxtb2Rlcm4lMjBnbGFzcyUyMG1lZXRpbmclMjByb29tJTIwb2ZmaWNlfGVufDB8fHx8MTc3ODU5MTQ2OHww&ixlib=rb-4.1.0&q=85"),
            Room(name="Vega Hot Desk Pod A", type="desk", capacity=1,
                 floor="2F", amenities=["Monitor", "Standing Desk"],
                 image="https://images.unsplash.com/photo-1644337540803-2b2fb3cebf12?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxOTJ8MHwxfHNlYXJjaHwxfHxtaW5pbWFsaXN0JTIwb2ZmaWNlJTIwZGVzayUyMHdvcmtzcGFjZXxlbnwwfHx8fDE3Nzg1OTE0Njd8MA&ixlib=rb-4.1.0&q=85"),
            Room(name="Lyra Focus Desk", type="desk", capacity=1,
                 floor="2F", amenities=["Dual Monitor"],
                 image="https://images.pexels.com/photos/4006123/pexels-photo-4006123.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"),
            Room(name="Helix Conference Hall", type="conference_hall", capacity=50,
                 floor="6F", amenities=["Projector", "Stage", "Mic"],
                 image="https://images.pexels.com/photos/260689/pexels-photo-260689.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
                 requires_approval=True),
        ]
        await db.rooms.insert_many([r.dict() for r in rooms])
        logging.info("Seeded rooms")


# ===== APP =====
app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')


@app.on_event("startup")
async def on_startup():
    try:
        await seed()
    except Exception as e:
        logging.exception(f"Seed error: {e}")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
