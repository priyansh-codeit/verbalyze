from collections import defaultdict, deque
from pathlib import Path
import hashlib, io, os, secrets, time, asyncio
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import FastAPI, HTTPException, Request, Response, UploadFile, Depends
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from pypdf import PdfReader
from sqlalchemy import (
    Column,
    Integer,
    String,
    JSON,
    Float,
    create_engine,
    select,
    text,
    delete,
)
from sqlalchemy.orm import declarative_base, Session
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from functools import lru_cache
import logging
from . import coach, context, challenges

ROOT = Path(__file__).resolve().parents[1]


class MissingDatabase(RuntimeError):
    pass


class InvalidDatabase(RuntimeError):
    pass


def database_url():
    url = os.getenv("DATABASE_URL", "").strip()
    if not url and os.getenv("VERCEL") == "1":
        raise MissingDatabase("DATABASE_URL missing")
    # Accept a copied shell snippet without executing shell syntax.
    for prefix in ("DATABASE_URL=", "psql "):
        if url.startswith(prefix):
            url = url[len(prefix) :].strip()
    if len(url) > 1 and url[0] == url[-1] and url[0] in ("'", '"'):
        url = url[1:-1].strip()
    if url.startswith(("postgres://", "postgresql://")):
        url = "postgresql+psycopg://" + url.split("://", 1)[1]
    if os.getenv("VERCEL") == "1" and not url.startswith("postgresql+psycopg://"):
        raise InvalidDatabase(
            "Set DATABASE_URL to a persistent PostgreSQL connection in Vercel."
        )
    return url or os.getenv("LOCAL_SQLITE_URL", "sqlite:///verbalyze.sqlite")


Base = declarative_base()


class User(Base):
    __tablename__ = "accounts"
    id = Column(Integer, primary_key=True)
    email = Column(String(254), unique=True, nullable=False)
    password = Column(String, nullable=False)


class Login(Base):
    __tablename__ = "logins"
    key = Column(String(64), primary_key=True)
    owner = Column(Integer, index=True)
    expiry = Column(Float)


class Report(Base):
    __tablename__ = "reports"
    id = Column(Integer, primary_key=True)
    owner = Column(Integer, index=True)
    data = Column(JSON, nullable=False)


@lru_cache(maxsize=1)
def database():
    # Cache successful initialization only. A later request can recover after an outage.
    url = database_url()
    options = {}
    if url.startswith("postgresql+psycopg://"):
        # Bound the connections used by each independently scaling instance.
        options = dict(
            pool_size=2,
            max_overflow=1,
            connect_args={"prepare_threshold": None, "connect_timeout": 6},
        )
    engine = create_engine(url, pool_pre_ping=True, **options)
    try:
        with engine.begin() as connection:
            if connection.dialect.name == "postgresql":
                # Serialize initial table creation across simultaneous cold starts.
                connection.execute(text("SELECT pg_advisory_xact_lock(83259841)"))
            Base.metadata.create_all(connection)
    except Exception:
        engine.dispose()
        raise
    return engine


app = FastAPI(title="Verbalyze Studio")
hasher = PasswordHasher()
attempts = defaultdict(deque)
run_slots = asyncio.Semaphore(2)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        if request.method != "GET" and request.headers.get("x-verbalyze") != "studio":
            return Response(status_code=403)
        if int(request.headers.get("content-length", "0")) > 3500000:
            return Response(status_code=413)
        if request.method != "GET":
            auth = request.url.path in ("/api/login", "/api/register")
            times = attempts[(request.client.host if request.client else "", auth)]
            now = time.monotonic()
            while times and times[0] < now - 60:
                times.popleft()
            if len(times) >= (10 if auth else 90):
                return Response(status_code=429)
            times.append(now)
    r = await call_next(request)
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["X-Frame-Options"] = "DENY"
    r.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api/"):
        r.headers["Cache-Control"] = "no-store"
    return r


def unavailable(error):
    # Return only predefined hints. Never serialize a driver error or connection URL.
    reason = "Database connection failed."
    if isinstance(error, MissingDatabase):
        reason = "DATABASE_URL is missing from this deployment."
    elif isinstance(error, (InvalidDatabase, ValueError)):
        reason = "DATABASE_URL must be a PostgreSQL connection URL."
    elif isinstance(error, SQLAlchemyError):
        driver_error = str(getattr(error, "orig", "")).lower()
        if "authentication failed" in driver_error:
            reason = "PostgreSQL rejected the credentials."
        elif "permission denied" in driver_error:
            reason = "PostgreSQL denied access to the account tables."
        elif (
            "could not translate host" in driver_error
            or "failed to resolve" in driver_error
        ):
            reason = "The configured database host could not be resolved."
        elif "timeout" in driver_error:
            reason = "PostgreSQL did not respond in time."
    logging.getLogger("uvicorn.error").warning(
        "Database unavailable (%s)", type(error).__name__
    )
    return HTTPException(
        503,
        "Account storage unavailable. " + reason,
    )


def session():
    try:
        engine = database()
    except (SQLAlchemyError, RuntimeError, ValueError, ImportError, OSError) as error:
        raise unavailable(error) from None
    try:
        with Session(engine) as db:
            yield db
    except SQLAlchemyError as error:
        raise unavailable(error) from None


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/health/database")
def storage(db=Depends(session)):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def account(request: Request, db=Depends(session)):
    login = db.get(Login, digest(request.cookies.get("verbalyze", "")))
    if login and login.expiry > time.time():
        return db.get(User, login.owner)


def require(user=Depends(account)):
    if not user:
        raise HTTPException(401, "Sign in first")
    return user


class Credentials(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    password: str = Field(min_length=10, max_length=128)


@app.post("/api/register")
@app.post("/api/login")
def authenticate(
    data: Credentials, request: Request, response: Response, db=Depends(session)
):
    email = data.email.strip().lower()
    if request.url.path.endswith("register"):
        user = User(email=email, password=hasher.hash(data.password))
        db.add(user)
        try:
            db.flush()
        except IntegrityError:
            raise HTTPException(409, "Email already registered")
    else:
        user = db.scalar(select(User).where(User.email == email))
        try:
            if not user or not hasher.verify(user.password, data.password):
                raise HTTPException(401, "Incorrect credentials")
        except VerificationError:
            raise HTTPException(401, "Incorrect credentials")
    token = secrets.token_urlsafe(32)
    db.execute(delete(Login).where(Login.expiry < time.time()))
    db.add(Login(key=digest(token), owner=user.id, expiry=time.time() + 7 * 86400))
    db.commit()
    response.set_cookie(
        "verbalyze",
        token,
        max_age=7 * 86400,
        httponly=True,
        samesite="strict",
        secure=request.url.scheme == "https" or os.getenv("SECURE_COOKIE") == "1",
    )
    return {"email": email}


@app.post("/api/logout")
def logout(request: Request, response: Response, db=Depends(session)):
    db.execute(
        delete(Login).where(Login.key == digest(request.cookies.get("verbalyze", "")))
    )
    db.commit()
    response.delete_cookie("verbalyze")
    return {"ok": True}


@app.get("/api/config")
def config(request: Request):
    email = ""
    storage_offline = False
    if request.cookies.get("verbalyze"):
        try:
            with Session(database()) as db:
                user = account(request, db)
                if user:
                    email = user.email
        except (
            SQLAlchemyError,
            RuntimeError,
            ValueError,
            ImportError,
            OSError,
        ) as error:
            unavailable(error)
            storage_offline = True
    return dict(
        storageOffline=storage_offline,
        email=email,
        model=os.getenv("OLLAMA_MODEL", ""),
        whisper=bool(os.getenv("WHISPER_MODEL")),
        judge=bool(os.getenv("JUDGE0_URL")),
        personas=coach.PERSONAS,
        roles=list(coach.ROLES),
        tasks=challenges.tasks(),
    )


@app.get("/api/history")
def history(user=Depends(require), db=Depends(session)):
    return list(
        db.scalars(
            select(Report.data)
            .where(Report.owner == user.id)
            .order_by(Report.id.desc())
            .limit(60)
        )
    )


class Saved(BaseModel):
    id: str = Field(max_length=80)
    date: str = Field(max_length=50)
    mode: str = Field(max_length=50)
    role: str = Field(max_length=80)
    score: int = Field(ge=0, le=100)
    rows: list[dict] = Field(min_length=1, max_length=20)
    gaps: list[str] = []


@app.post("/api/history")
def save(report: Saved, user=Depends(require), db=Depends(session)):
    db.add(Report(owner=user.id, data=report.model_dump()))
    db.commit()
    return {"ok": True}


@app.delete("/api/history")
def clear(user=Depends(require), db=Depends(session)):
    db.execute(delete(Report).where(Report.owner == user.id))
    db.commit()
    return {"ok": True}


@app.post("/api/resume")
def resume(file: UploadFile):
    data = file.file.read(3000001)
    if len(data) > 3000000 or not data.startswith(b"%PDF-"):
        raise HTTPException(422, "Choose a PDF under 3 MB")
    try:
        doc = PdfReader(io.BytesIO(data))
        text = "\n".join(p.extract_text() or "" for p in doc.pages[:6]).strip()
    except Exception:
        raise HTTPException(422, "Unable to read PDF. Paste plain text instead.")
    if not text:
        raise HTTPException(422, "No selectable text. Paste your résumé instead.")
    return {"text": text[:12000]}


@app.post("/api/transcribe")
def transcript(file: UploadFile):
    from .speech import transcribe

    return transcribe(file.file.read(3000001))


class Setup(BaseModel):
    mode: str
    level: str
    role: str
    count: int = Field(ge=1, le=5)
    cv: str = Field(default="", max_length=12000)
    job: str = Field(default="", max_length=6000)
    repo: str = Field(default="", max_length=200)
    snippet: str = Field(default="", max_length=12000)
    ext: str = ".py"
    weak: str = Field(default="", max_length=900)


@app.post("/api/plan")
async def plan(s: Setup):
    if (
        s.role not in coach.ROLES
        or s.level not in ("junior", "mid", "senior")
        or s.mode not in [*coach.BANK, "repository", "coding"]
    ):
        raise HTTPException(422, "Choose a supported interview")
    sources = []
    if s.mode == "repository":
        query = s.job + " " + " ".join(coach.ROLES[s.role])
        if s.snippet and s.ext in context.LANG:
            sources = context.rank(
                context.symbols("sample" + s.ext, s.snippet.encode()), query
            )
        elif s.repo:
            sources = await context.github(s.repo, query)
        if not sources:
            raise HTTPException(
                422,
                "Add a public repository or a named function in a supported language.",
            )
        sources = await context.semantic(sources, query)
    return coach.plan(s.mode, s.level, s.role, s.count, s.cv, s.job, sources, s.weak)


class Answer(BaseModel):
    question: dict
    answer: str = Field(max_length=8000)
    persona: str
    role: str
    level: str
    prior: list[str] = Field(max_length=10)
    code: str = Field(default="", max_length=12000)


@app.post("/api/grade")
async def grade(a: Answer):
    q = a.question
    if (
        a.persona not in coach.PERSONAS
        or not isinstance(q.get("question"), str)
        or not isinstance(q.get("tips"), str)
        or not isinstance(q.get("keywords"), list)
        or len(q["keywords"]) > 30
        or any(not isinstance(k, str) or len(k) > 100 for k in q["keywords"])
    ):
        raise HTTPException(422, "Invalid question")
    return await coach.grade(a.model_dump())


class Submission(BaseModel):
    task: str
    language: str
    source: str = Field(min_length=1, max_length=12000)


@app.post("/api/run")
async def run(s: Submission):
    async with run_slots:
        if s.language == "javascript":
            return await challenges.run_js(s.task, s.source)
        return await challenges.judge(s.task, s.language, s.source)


if (ROOT / "studio/dist").exists():
    app.mount("/", StaticFiles(directory=ROOT / "studio/dist", html=True))
