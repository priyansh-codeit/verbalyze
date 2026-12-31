"""Read a bounded sample of public source. Never clone, import or execute it."""

import os, re, base64, math
from pathlib import PurePosixPath
from urllib.parse import quote
import httpx
from fastapi import HTTPException
from tree_sitter import Language, Parser
import tree_sitter_python, tree_sitter_javascript, tree_sitter_typescript

LANG = {
    ".py": tree_sitter_python.language,
    ".js": tree_sitter_javascript.language,
    ".jsx": tree_sitter_javascript.language,
    ".ts": tree_sitter_typescript.language_typescript,
    ".tsx": tree_sitter_typescript.language_tsx,
}


def symbols(path, source):
    parser = Parser(Language(LANG[PurePosixPath(path).suffix]()))
    tree = parser.parse(source)
    stack = [tree.root_node]
    found = []
    while stack and len(found) < 24:
        node = stack.pop()
        if node.type in {
            "function_definition",
            "class_definition",
            "function_declaration",
            "class_declaration",
            "method_definition",
            "variable_declarator",
        }:
            name = node.child_by_field_name("name")
            if name and (
                node.type != "variable_declarator"
                or any(
                    c.type in {"arrow_function", "function_expression"}
                    for c in node.children
                )
            ):
                found.append(
                    (
                        path,
                        name.text.decode("utf8", "replace")[:80],
                        node.start_point.row + 1,
                        node.text[:1000].decode("utf8", "replace"),
                    )
                )
        stack.extend(reversed(node.named_children))
    return found


def rank(found, query):
    def terms(text):
        return set(
            re.findall("[a-z]{3,}", re.sub("([a-z])([A-Z])", r"\1 \2", text).lower())
        )

    keys = terms(query)

    def relevance(item):
        path, name, _, snippet = item
        tokens = terms(snippet)
        return 3 * len(keys & terms(path + " " + name)) + len(
            keys & tokens
        ) / math.sqrt(1 + len(tokens))

    ranked = sorted(found, key=relevance, reverse=True)
    first = {}
    for row in ranked:
        first.setdefault(row[0], row)
    return list(first.values()) + [row for row in ranked if row != first[row[0]]]


async def github(repo, query):
    match = re.fullmatch(
        r"(?:https://github\.com/)?([A-Za-z0-9_-]{1,60})/([a-zA-Z0-9_.-]{1,100})/?",
        repo.strip(),
    )
    if not match or match[2].strip(".") == "":
        raise HTTPException(422, "Use a public github.com/owner/repo URL.")
    root = (
        "https://api.github.com/repos/" + match[1] + "/" + match[2].removesuffix(".git")
    )
    token = os.getenv("GITHUB_READ_TOKEN")
    headers = {
        "User-Agent": "Verbalyze-Studio",
        "Accept": "application/vnd.github+json",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        async with httpx.AsyncClient(
            headers=headers, timeout=10, trust_env=False
        ) as client:

            async def get(path):
                r = await client.get(root + path)
                r.raise_for_status()
                return r.json()

            meta = await get("")
            if meta.get("private") or (token and meta.get("visibility") != "public"):
                raise HTTPException(422, "Only public repositories are supported.")
            branch = meta["default_branch"]
            tree = (await get("/git/trees/" + quote(branch, safe="") + "?recursive=1"))[
                "tree"
            ]
            files = [
                f
                for f in tree
                if f["type"] == "blob"
                and f.get("mode") != "120000"
                and 120 < f.get("size", 0) < 100000
                and PurePosixPath(f["path"]).suffix in LANG
                and not re.search(
                    r"(^|/)(node_modules|vendor|dist|build|\.venv|coverage)/|\.min\.|\.d\.ts$",
                    f["path"],
                )
            ]
            files.sort(
                key=lambda f: (
                    not f["path"].startswith("src/"),
                    f["path"].count("/"),
                    f["path"],
                )
            )
            found = []
            for f in files[:6]:
                blob = await get("/git/blobs/" + f["sha"])
                found.extend(symbols(f["path"], base64.b64decode(blob["content"])))
            if not found:
                raise HTTPException(
                    422,
                    "No supported functions found. Try pasting a Python, JS or TS snippet.",
                )
            return rank(found, query)
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            422,
            f"GitHub returned HTTP {exc.response.status_code}. Check access and request limits or paste code.",
        )
    except (httpx.HTTPError, KeyError, ValueError):
        raise HTTPException(
            422,
            "GitHub could not load this repository. Check public access or rate limits, or paste code.",
        )


async def semantic(sources, query):
    """Rerank the lexical shortlist with optional normalized Ollama embeddings."""
    import os

    model = os.getenv("EMBED_MODEL")
    if not model or not sources:
        return sources
    items = sources[:16]
    try:
        async with httpx.AsyncClient(timeout=35, trust_env=False) as client:
            r = await client.post(
                os.getenv("OLLAMA_URL", "http://127.0.0.1:11434") + "/api/embed",
                json={
                    "model": model,
                    "input": [query[:1500]] + [x[1] + " " + x[3] for x in items],
                },
            )
            r.raise_for_status()
            search, *vectors = r.json()["embeddings"]
            if len(vectors) != len(items):
                return sources
            paired = zip(items, vectors)
            return [
                x
                for x, v in sorted(
                    paired,
                    key=lambda row: sum(a * b for a, b in zip(search, row[1])),
                    reverse=True,
                )
            ]
    except (ValueError, TypeError, KeyError, httpx.HTTPError):
        return sources
