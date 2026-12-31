import os, tempfile, io, json
from pathlib import Path
import httpx, pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter

folder = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + str(Path(folder.name) / "test.sqlite")
os.environ.pop("OLLAMA_MODEL", None)
os.environ.pop("JUDGE0_URL", None)
from backend.main import app
from backend import context, coach

headers = {"X-Verbalyze": "studio"}
api = TestClient(app, headers=headers)
setup = dict(mode="technical", level="junior", role="Backend", count=3)
question = coach.prompt("Describe a cache.", ["Redis", "cache"], "Describe expiry.")
answer = dict(
    question=question,
    answer="I never used Redis",
    persona="Mentor",
    role="Backend",
    level="junior",
    prior=["I used Redis last week"],
)


def test_accounts():
    a = TestClient(app, headers=headers)
    b = TestClient(app, headers=headers)
    creds = dict(email="a@example.org", password="an-example-123")
    assert a.post("/api/register", json=creds).is_success
    assert b.post("/api/register", json={**creds, "email": "b@example.org"}).is_success
    data = dict(
        id="a",
        date="2026-12-31",
        mode="technical",
        role="Frontend",
        score=88,
        rows=[{"answer": "test"}],
    )
    assert a.post("/api/history", json=data).is_success
    assert a.get("/api/history").json()[0]["score"] == 88
    assert not b.get("/api/history").json()
    a.post("/api/logout")
    assert a.get("/api/history").status_code == 401
    assert (
        a.post("/api/login", json={**creds, "password": "wrong-password"}).status_code
        == 401
    )
    assert a.post("/api/login", json=creds).is_success
    a.delete("/api/history")
    assert not a.get("/api/history").json()


def test_guest_and_origin():
    assert TestClient(app).post("/api/plan", json=setup).status_code == 403
    assert api.get("/api/history").status_code == 401


def test_roles_and_gaps():
    r = api.post(
        "/api/plan",
        json={
            **setup,
            "job": "SQL and Redis",
            "cv": "I built SQL queries for a web service.",
        },
    ).json()
    assert r["gaps"] == ["redis"] and r["matched"] == ["sql"]
    assert r["questions"][0]["source"] == "Résumé"
    assert (
        api.post("/api/plan", json={**setup, "role": "Mobile"}).json()["questions"][0][
            "source"
        ]
        == "Mobile"
    )


def test_pdf():
    b = io.BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=300)
    writer.write(b)
    for data in [b"not a PDF", b.getvalue()]:
        assert (
            api.post("/api/resume", files={"file": ("demo.pdf", data)}).status_code
            == 422
        )


@pytest.mark.parametrize(
    "ext,src",
    [
        (".py", "def example(): pass"),
        (".ts", "const example = (n:number) => n+1"),
        (".js", "function example(){}"),
        (".tsx", "function example(){return <div/>}"),
    ],
)
def test_repo(ext, src):
    r = api.post(
        "/api/plan", json={**setup, "mode": "repository", "snippet": src, "ext": ext}
    ).json()
    assert "example" in r["questions"][0]["question"]
    assert r["questions"][0]["source"].endswith(":1")


def test_external_url_rejected():
    assert (
        api.post(
            "/api/plan",
            json={**setup, "mode": "repository", "repo": "https://example.org/a/b"},
        ).status_code
        == 422
    )


def test_conflict_and_skip():
    assert (
        "different projects"
        in api.post("/api/grade", json=answer).json()["contradiction"]
    )
    assert api.post("/api/grade", json={**answer, "answer": " "}).json()["score"] == 0


def test_model_adapter(monkeypatch):
    monkeypatch.setenv("OLLAMA_MODEL", "test")

    async def response(self, url, **kwargs):
        payload = dict(
            scores={k: 80 for k in coach.WEIGHTS},
            strength="good",
            correction="revise",
            example="example",
            followup="Why this?",
            contradiction="",
            complexity="",
        )
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={"message": {"content": json.dumps(payload)}},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", response)
    assert api.post("/api/grade", json=answer).json()["score"] == 80

    async def offline(*args, **kwargs):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(httpx.AsyncClient, "post", offline)
    assert "unavailable" in api.post("/api/grade", json=answer).json()["engine"]


def test_js():
    payload = dict(
        language="javascript",
        task="peak",
        source="function solve(input){return Math.max(...input.split(' ').map(Number))}",
    )
    assert api.post("/api/run", json=payload).json()["passed"] == [True] * 4
    assert api.post(
        "/api/run", json={**payload, "source": "function solve(){return 9}"}
    ).json()["passed"] == [True, False, False, False]
    assert api.post("/api/run", json={**payload, "language": "java"}).status_code == 503


def test_public_source_and_embeddings(monkeypatch):
    import base64

    monkeypatch.setenv("EMBED_MODEL", "fixture")

    async def fake_get(self, url):
        data = {"default_branch": "main", "visibility": "public"}
        if "/trees/" in url:
            data = {
                "tree": [
                    {"type": "blob", "size": 260, "path": "src/demo.py", "sha": "123"}
                ]
            }
        if "/blobs/" in url:
            data = {
                "content": base64.b64encode(
                    b"def demo():pass\ndef other():pass"
                ).decode()
            }
        return httpx.Response(200, request=httpx.Request("GET", url), json=data)

    async def embed(self, url, **kwargs):
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={"embeddings": [[1, 0], [0, 1], [1, 0]]},
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    monkeypatch.setattr(httpx.AsyncClient, "post", embed)
    r = api.post(
        "/api/plan",
        json={**setup, "mode": "repository", "repo": "priyansh-codeit/verbalyze"},
    )
    assert r.json()["questions"][0]["source"] == "src/demo.py:2"


def test_runner_adapter(monkeypatch):
    import base64

    monkeypatch.setenv("JUDGE0_URL", "http://runner")
    results = iter(["9", "-4", "0", "5"] * 3)

    async def submit(self, url, **kwargs):
        assert kwargs["json"]["enable_network"] is False
        return httpx.Response(
            201, request=httpx.Request("POST", url), json={"token": "task"}
        )

    async def check(self, url):
        return httpx.Response(
            200,
            request=httpx.Request("GET", url),
            json={
                "status": {"id": 3},
                "stdout": base64.b64encode(next(results).encode()).decode(),
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", check)
    monkeypatch.setattr(httpx.AsyncClient, "post", submit)
    for language in ["python", "java", "cpp"]:
        r = api.post(
            "/api/run", json={"task": "peak", "language": language, "source": "fixture"}
        )
        assert all(r.json()["passed"])


def test_voice_adapter(monkeypatch):
    from backend import speech
    from types import SimpleNamespace

    monkeypatch.setenv("WHISPER_MODEL", "fixture")
    monkeypatch.setattr(
        speech,
        "model",
        lambda: SimpleNamespace(
            transcribe=lambda *args, **kwargs: (
                [SimpleNamespace(start=1.25, text=" Hello")],
                None,
            )
        ),
    )
    assert api.post(
        "/api/transcribe", files={"file": ("voice.webm", b"fixture")}
    ).json()["cues"] == [{"time": 1.25, "text": "Hello"}]


def test_memory_single_question():
    r = api.post("/api/plan", json={**setup, "count": 1, "weak": "What is a cache?"})
    assert r.json()["questions"][0]["source"] == "Review"


def test_private_source_stays_private(monkeypatch):
    monkeypatch.setenv("GITHUB_READ_TOKEN", "fixture")
    calls = []

    async def get(self, url):
        calls.append(url)
        return httpx.Response(
            200,
            request=httpx.Request("GET", url),
            json={"visibility": "private", "private": True, "default_branch": "main"},
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    r = api.post(
        "/api/plan", json={**setup, "mode": "repository", "repo": "owner/repo"}
    )
    assert r.status_code == 422 and len(calls) == 1


def test_vercel_requires_persistent_database(monkeypatch):
    from backend.main import database_url

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DATABASE_URL", "sqlite:////data/app.sqlite")
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        database_url()
    for prefix in ("postgres", "postgresql", "postgresql+psycopg"):
        monkeypatch.setenv(
            "DATABASE_URL", prefix + "://user:pass@db/verbalyze?sslmode=require"
        )
        assert (
            database_url()
            == "postgresql+psycopg://user:pass@db/verbalyze?sslmode=require"
        )


def test_cold_start_without_postgres():
    import subprocess, sys

    env = {**os.environ, "VERCEL": "1", "DATABASE_URL": ""}
    script = """
from fastapi.testclient import TestClient
from backend.main import app
c=TestClient(app,headers={'X-Verbalyze':'studio'})
assert c.get('/api/health').status_code==200
assert c.get('/api/config').json()['email']==''
assert c.get('/api/health/database').status_code==503
assert c.post('/api/plan',json={'mode':'technical','role':'Backend','level':'junior','count':1}).status_code==200
c.cookies.set("verbalyze","stale")
assert c.get('/api/config').json()['storageOffline']
"""
    subprocess.run([sys.executable, "-c", script], check=True, env=env, timeout=20)


def test_neon_copy_formats(monkeypatch):
    from backend.main import database_url, MissingDatabase, unavailable

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(MissingDatabase):
        database_url()
    sample = "postgresql://user:secret@host/db?sslmode=require&channel_binding=require"
    for value in [f"psql '{sample}'", f'DATABASE_URL="{sample}"', f"'{sample}'"]:
        monkeypatch.setenv("DATABASE_URL", value)
        assert database_url() == sample.replace("postgresql:", "postgresql+psycopg:")
    assert "secret" not in unavailable(ValueError(sample)).detail
