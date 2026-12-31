import os, httpx, base64, asyncio
from fastapi import HTTPException

TASKS = {
    "peak": (
        "Peak traffic",
        "Read one line of space-separated integers. Print the largest value. The line is never empty.",
        "O(n) time and O(1) extra space with a running maximum.",
        [("2 9 4", "9"), ("-10 -4 -9", "-4"), ("0", "0"), ("5 5 1", "5")],
    ),
    "unique": (
        "First unique",
        "Read a lowercase ASCII word. Print its first non-repeating letter, or - if none.",
        "Count letters, then scan in order. O(n) time and O(1) space for a fixed alphabet.",
        [("swiss", "w"), ("aabb", "-"), ("a", "a"), ("level", "v")],
    ),
    "pair": (
        "Pair sum",
        "Read the target on line one and space-separated integers on line two. Print YES if two different positions sum to the target, otherwise NO.",
        "A set of earlier values gives expected O(n) time and O(n) space.",
        [("9\n2 7 5", "YES"), ("4\n2", "NO"), ("4\n2 2", "YES"), ("0\n-3 2 1", "NO")],
    ),
}
LANGUAGES = {"javascript": 63, "python": 71, "java": 62, "cpp": 54}


def tasks():
    return [
        dict(id=k, title=v[0], description=v[1], sample=v[3][0])
        for k, v in TASKS.items()
    ]


def check_outputs(task, outputs):
    cases = TASKS[task][3]
    if len(outputs) != len(cases):
        raise HTTPException(422, "Incomplete execution")
    return dict(
        passed=[out.strip() == expected for out, (_, expected) in zip(outputs, cases)],
        complexity=TASKS[task][2],
    )


async def judge(task, language, source):
    if task not in TASKS or language not in LANGUAGES:
        raise HTTPException(422, "Unknown problem or language")
    url = os.getenv("JUDGE0_URL")
    if not url:
        raise HTTPException(
            503, "Connect your own Judge0 instance to run this language."
        )

    def encode(s):
        return base64.b64encode(s.encode()).decode()

    outputs = []
    try:
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            for stdin, _ in TASKS[task][3]:
                response = await client.post(
                    url + "/submissions?base64_encoded=true&wait=false",
                    json={
                        "source_code": encode(source),
                        "language_id": LANGUAGES[language],
                        "stdin": encode(stdin + "\n"),
                        "cpu_time_limit": 2,
                        "enable_network": False,
                    },
                )
                response.raise_for_status()
                token = response.json()["token"]
                for _ in range(22):
                    await asyncio.sleep(0.45)
                    response = await client.get(
                        url + "/submissions/" + token + "?base64_encoded=true"
                    )
                    response.raise_for_status()
                    r = response.json()
                    if r["status"]["id"] > 2:
                        break
                if r["status"]["id"] != 3:
                    raise HTTPException(422, "Runner: " + r["status"]["description"])
                outputs.append(
                    base64.b64decode(r.get("stdout") or "").decode("utf8", "replace")
                )
        return check_outputs(task, outputs)
    except (httpx.HTTPError, KeyError, ValueError):
        raise HTTPException(
            503, "Runner unavailable. Your code is still in the editor."
        )


async def run_js(task, source):
    import json
    from pathlib import Path

    if task not in TASKS:
        raise HTTPException(422, "Unknown task")
    path = Path(__file__).resolve().parents[1] / "studio" / "runner.mjs"
    proc = await asyncio.create_subprocess_exec(
        "node", str(path), stdin=-1, stdout=-1, stderr=-1
    )
    try:
        output, _ = await asyncio.wait_for(
            proc.communicate(
                json.dumps(
                    {"source": source, "inputs": [pair[0] for pair in TASKS[task][3]]}
                ).encode()
            ),
            6,
        )
    except asyncio.TimeoutError:
        proc.kill()
        await proc.wait()
        raise HTTPException(422, "Time limit exceeded")
    if proc.returncode:
        raise HTTPException(
            422, "Check syntax, time limits and the solve(input) function."
        )
    return check_outputs(task, json.loads(output))
