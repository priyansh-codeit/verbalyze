# Verbalyze

[![Studio checks](https://github.com/priyansh-codeit/verbalyze/actions/workflows/studio.yml/badge.svg)](https://github.com/priyansh-codeit/verbalyze/actions/workflows/studio.yml)

Practice a technical interview on code you actually wrote. Bring a public repository,
explain a function aloud, answer a follow-up and compare your second attempt.

[Explore Voice Universe](https://verbalyze-bxhy.vercel.app/) · [Open the interview studio](https://verbalyze-bxhy.vercel.app/#studio)

![Voice Universe with an interactive audio sphere and a microphone preview](docs/voice-universe.jpg)

[Start locally](#start-locally) · [Try an interview](#try-an-interview) · [Enable local AI](#enable-local-ai) · [Tests](#tests) · [Deployment](#deployment)

## Start locally

The default studio runs on your computer with SQLite, browser speech and local
practice feedback. No model, cloud account or paid API is required.

**With Docker Compose**

```sh
docker compose up --build
```

Open [localhost:8000](http://localhost:8000). The data volume retains accounts
and reports. Use `docker compose down` to stop the application.

**With Python 3.12 and Node 22**

```sh
python -m venv .venv
source .venv/bin/activate
npm run setup
npm run dev
```

In Windows PowerShell use `.\.venv\Scripts\Activate.ps1` for activation.
The root dev command builds the studio and starts the API on port 8000.
For live UI editing run `npm run dev --prefix studio` in another terminal
and visit the URL Vite prints. The root HTML and original JavaScript files
preserve the earlier static prototype. Opening them directly launches version 1.

## Try an interview

Choose **Start free interview** on the home page or go directly to `/#studio`.
**Watch demo** walks through an example without using your microphone. **Try
your mic** animates the sphere locally without recording. Voice previews on
interviewer cards use browser speech synthesis and start switched off.

![Verbalyze studio with five practice modes and session settings](docs/studio.png)

1. Choose **Defend your code**, set one core question and paste
   `https://github.com/priyansh-codeit/verbalyze`. You can also paste a named
   function in Python, JavaScript, JSX, TypeScript or TSX. Pasted code takes priority.
2. Pick **Senior engineer** for trade-offs or **Mentor** for hints. Other
   styles include a startup CTO, HR recruiter, research professor and strict
   interviewer with a 90-second answer timer.
3. Explain one input, one failure and a test. Speak or type. Check your
   transcript before submitting. Each core question can add one follow-up.
4. Open the session review, retry a question and compare scores. Use
   **Progress** to revisit reports, inspect the skill chart and see eight
   weeks of score history. The calendar covers 84 days.
5. In the next session, enable the option to revisit the weakest non-coding
   answer from your previous report.

For a job-specific interview, expand **Personalize**. Upload a text-based
résumé PDF (up to 3 MB, first six pages) or paste text and add the job description.
The app checks a fixed skills vocabulary. Missing terms are prompts to review,
not proof that a candidate lacks a skill. Short sessions prioritize the first
matching prompts. The report suggests up to three areas to revisit.

### How feedback works

| Mode | What it measures |
| --- | --- |
| Practice signals | Topic coverage (40%), reasoning phrases (30%) and examples (30%). Includes simple checks for opposing statements about selected tools. |
| Local AI | Ollama reviews the answer, code and recent responses. Weights are correctness 35%, depth 20%, relevance 15%, clarity 15%, examples 10% and structure 5%. The model proposes a correction, improved example and next question. |
| Voice | Approximate words per minute, microphone onset, pauses over 1.2 seconds, filler phrases and longest speech segment. The last microphone take supplies timing. Edits to the transcript can affect the estimate. |

A high practice score does not establish technical correctness. Model
suggestions can also be wrong. Compare like-for-like sessions and use the
feedback to choose the next exercise. These are self-study tools.

## Enable local AI

With Docker Compose, copy `.env.example` to `.env`. Start the model service,
download the models once, then start the app.

```sh
docker compose --profile ai up -d ollama
docker compose exec ollama ollama pull qwen2.5:3b
docker compose exec ollama ollama pull nomic-embed-text
docker compose --profile ai up -d --build studio
```

Native users can run Ollama separately, pull the same models and export
`OLLAMA_MODEL` and `EMBED_MODEL` in the API shell. The default native
`OLLAMA_URL` is `http://127.0.0.1:11434`. Native startup does not read .env.
Model downloads need local disk space, memory and network access. The coach
falls back to practice signals when the model is unavailable or returns an
invalid rubric.

Repository interviews read up to six source files under 100 KB from the
default branch through the public GitHub API. Tree-sitter extracts named
symbols and short excerpts. With embeddings enabled, the server ranks the
shortlist by similarity to the role and job text. Otherwise it uses lexical
matching. A sampled excerpt cannot represent the full architecture.
GitHub rate limits can interrupt imports. Paste a function in that case.
Operators can optionally set GITHUB_READ_TOKEN on the server with read-only
public access. The importer refuses private repositories. The CI container
uses the workflow’s short-lived read-only token for its own repository.

### Speech and privacy

- Browser speech requires support and microphone permission on localhost or HTTPS.
  The browser may send audio to its speech provider. Typing always works.
- For optional server-side Whisper, enable both voice settings in the example
  environment and rebuild. With a native install, run
  `python -m pip install -r requirements-voice.txt` and set
  `WHISPER_MODEL=base.en`. The first transcription downloads the model.
  Opt in at setup and stop the mic before submitting. This sends the take
  to the studio server. The server processes audio in memory and returns
  timed text. Keep clips below 3 MB.
- Audio replay requires explicit consent. The last submitted take stays in
  IndexedDB on that device. Transcript buttons seek to approximate segment
  times. Browser recognition timing is approximate. Use a private device.
- Guest history uses browser storage. Registered accounts use Argon2 password
  hashes and seven-day HTTP-only session cookies. Saved reports may include
  source excerpts, résumé quotes, code and answers. Up to 60 recent reports
  are displayed. Delete reports from Progress. Clearing browser site data
  removes local recordings, including any left by interrupted sessions.
- The backend receives your setup fields and answers. Only provide material
  you can share with the configured host. Keep credentials out of snippets.
  Use a trusted local model endpoint. There is no account recovery service.

## Live coding

Choose Peak traffic, First unique or Pair sum. Monaco loads on demand. A
run checks a sample and three hidden cases. The reference complexity is
for a suggested solution. Local AI can also review the submitted code.

| Language | Execution |
| --- | --- |
| JavaScript | Write `function solve(input)` and return a value. Each case uses a fresh QuickJS WebAssembly context, with memory and runtime limits. |
| Python, Java, C++ | Read stdin and print the answer. Set `JUDGE0_URL` to a separately operated, isolated Judge0 CE API. The adapter uses IDs 71, 62 and 54. Check the IDs on your instance. Without a runner these modes are editor-only. |

No third-party execution provider is enabled by default. A configured
Judge0 host receives source and test inputs. Its operator must disable
network access for submissions and enforce isolation and quotas.

## Tests

Activate the Python environment and run `npm run setup` first.

```sh
npm run build
cd studio
npx playwright install chromium
cd ..
npm test
```

[Backend tests](tests/test_api.py) cover session isolation, the rubric,
Tree-sitter, import and model adapters, PDF rejection and actual JavaScript
execution. External model and Judge0 calls use fixtures.
[Browser tests](studio/tests/interview.spec.js) cover interviews, retries,
history, mobile layout, Monaco, login and simulated microphone playback.

## Deployment

### Vercel Hobby

1. In a dedicated Neon PostgreSQL project, open **Connect**, enable connection pooling and copy the full PostgreSQL URL, including its SSL settings.
2. Import the GitHub repository on Vercel. Keep the project root at `./` and select **Container**. The [configuration](vercel.json) sets the Container preset explicitly so Vercel builds the root Dockerfile and serves the studio and API together. Leave install, build and output overrides unset. Avoid importing the Vite or FastAPI subprojects individually.
3. Add these environment variables in Vercel before deploying.

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Full Neon pooled PostgreSQL connection string. Keep it private. |
| `PORT` | `8000` |
| `SECURE_COOKIE` | `1` |

Use a separate database branch for previews if you enable them. Keep all database credentials out of client-side variables. Leave optional model and runner settings unset for the first launch. Do not set them to localhost on Vercel.

4. Deploy, then open `/api/config` on the generated domain. It should respond with JSON. Check that `/` opens the studio, then register and reload to confirm account persistence. Tables are created at startup, so the database role needs permission to create tables.

The container serves both the compiled UI and API, including the Node-based JavaScript runner. Local SQLite is for local development only. See [Vercel container runtime](https://vercel.com/docs/functions/runtimes/container) for runtime and plan limits.

### Render

The [Dockerfile](Dockerfile) serves the React build and FastAPI from the same
origin. The [Render Blueprint](render.yaml) requests a free web instance.
Supply a persistent PostgreSQL connection as `DATABASE_URL` through the host's
secret settings. Check hosting and database quotas before provisioning.
No public deployment is bundled with the repository.

Keep the heavy optional models on a suitable local machine. For a public
service, use HTTPS, persistent storage, request-size and concurrency limits,
abuse controls and an isolated runner. The in-memory limiter is per process.
This project is intended for interview practice.

Built by [Priyansh Yadav](https://github.com/priyansh-codeit).
