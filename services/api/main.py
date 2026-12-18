"""
PromptForge eval runner — FastAPI service.

Runs a dataset against a prompt version and scores every case.
Scorers: exact, contains, regex, keyword coverage, length,
embedding-similarity (stub: token-cosine fallback, swap in a real
embedding model), and an LLM-as-judge prompt builder.

Demo mode needs no keys: pass `outputs` precomputed, or let the
built-in echo responder stand in. With a provider key in the
environment (GROQ_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY /
ANTHROPIC_API_KEY) it calls the real model.

Run:  uvicorn main:app --reload --port 8106
"""
import math
import os
import re
import time
from collections import Counter
from typing import Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="PromptForge Eval Runner", version="1.0.0")

MODEL_PRICES = {  # USD per 1M tokens (in, out)
    "llama-3.3-70b-versatile": (0.59, 0.79),
    "llama-3.1-8b-instant": (0.05, 0.08),
    "gemini-2.0-flash": (0.10, 0.40),
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4o": (2.50, 10.00),
    "claude-3-5-haiku-latest": (0.80, 4.00),
    "claude-sonnet-4-20250514": (3.00, 15.00),
}


class Case(BaseModel):
    id: str
    vars: dict[str, str] = Field(default_factory=dict)
    expected: str = ""


class EvalRequest(BaseModel):
    prompt_body: str
    version: int = 1
    model: str = "llama-3.3-70b-versatile"
    temperature: float = 0.2
    cases: list[Case]
    outputs: Optional[dict[str, str]] = None  # precomputed, keyed by case id


class ScoreRequest(BaseModel):
    output: str
    expected: str
    regex: Optional[str] = None


def render(body: str, vars_: dict[str, str]) -> str:
    return re.sub(r"\{\{\s*([\w.]+)\s*\}\}", lambda m: vars_.get(m.group(1), m.group(0)), body)


def est_tokens(text: str) -> int:
    return max(1, math.ceil(len(text) / 3.8))


def cost(model: str, tin: int, tout: int) -> float:
    pin, pout = MODEL_PRICES.get(model, (0.5, 1.0))
    return (tin * pin + tout * pout) / 1_000_000


# ---------------- scorers ----------------
STOP = set("the a an and or of to in with no on for reply ask".split())


def keyword_coverage(output: str, expected: str) -> tuple[float, str]:
    keys = {w for w in re.split(r"[\s/]+", re.sub(r"[^a-z0-9 /-]", " ", expected.lower()))
            if len(w) > 3 and w not in STOP}
    if not keys:
        return 1.0, "no keywords in expected"
    hit = [k for k in keys if k in output.lower()]
    return len(hit) / len(keys), f"{len(hit)}/{len(keys)} expected signals present"


def embedding_similarity(a: str, b: str) -> float:
    """Stub: token-cosine stands in for embedding cosine.
    Swap with sentence-transformers / an embeddings API in production."""
    def vec(s: str) -> Counter:
        return Counter(w for w in re.sub(r"[^a-z0-9 ]", " ", s.lower()).split() if len(w) > 2)
    va, vb = vec(a), vec(b)
    if not va or not vb:
        return 0.0
    dot = sum(va[w] * vb[w] for w in va.keys() & vb.keys())
    na = math.sqrt(sum(v * v for v in va.values()))
    nb = math.sqrt(sum(v * v for v in vb.values()))
    return dot / (na * nb) if na and nb else 0.0


def judge_prompt(output: str, expected: str) -> str:
    return (
        "You are grading an LLM response against an expectation.\n"
        "Score 0.0-1.0 for correctness and instruction-following.\n"
        "Reply with JSON only: {\"score\": <float>, \"reason\": \"<one line>\"}\n\n"
        f"Expectation: {expected}\n\nResponse:\n{output}"
    )


def score_case(output: str, expected: str, regex: Optional[str] = None) -> dict:
    checks = []
    cov, detail = keyword_coverage(output, expected)
    checks.append({"name": "keyword coverage", "ok": cov >= 0.4, "detail": detail})
    sim = embedding_similarity(output, expected)
    checks.append({"name": "embedding similarity (stub)", "ok": sim >= 0.3,
                   "detail": f"cosine {sim:.2f}"})
    if expected and len(expected) < 90:
        exact = output.strip().lower() == expected.strip().lower()
        contains = expected.strip().lower() in output.lower()
        checks.append({"name": "exact/contains", "ok": exact or contains or sim >= 0.45,
                       "detail": "exact" if exact else "contains" if contains else f"similarity {sim:.2f}"})
    if regex:
        ok = re.search(regex, output, re.I | re.S) is not None
        checks.append({"name": "regex", "ok": ok, "detail": regex})
    words = len(output.split())
    checks.append({"name": "length sane", "ok": 1 <= words <= 600, "detail": f"{words} words"})
    judge = min(1.0, 0.25 + cov * 0.75)  # demo judge; call a model with judge_prompt() live
    checks.append({"name": "LLM-judge (demo)", "ok": judge >= 0.6, "detail": f"judge score {judge:.2f}"})
    passed = sum(1 for c in checks if c["ok"])
    score = passed / len(checks) if checks else 0.0
    return {"checks": checks, "score": round(score, 4), "pass": score >= 0.7}


# ---------------- model call (optional live) ----------------
def call_model(model: str, prompt: str, temperature: float) -> Optional[str]:
    """Returns None when no provider key is configured (demo mode)."""
    import json
    import urllib.request

    def post(url: str, headers: dict, payload: dict) -> dict:
        req = urllib.request.Request(url, data=json.dumps(payload).encode(),
                                     headers={"Content-Type": "application/json", **headers})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())

    if model.startswith("llama") and os.getenv("GROQ_API_KEY"):
        j = post("https://api.groq.com/openai/v1/chat/completions",
                 {"Authorization": f"Bearer {os.environ['GROQ_API_KEY']}"},
                 {"model": model, "temperature": temperature,
                  "messages": [{"role": "user", "content": prompt}]})
        return j["choices"][0]["message"]["content"]
    if model.startswith("gpt") and os.getenv("OPENAI_API_KEY"):
        j = post("https://api.openai.com/v1/chat/completions",
                 {"Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}"},
                 {"model": model, "temperature": temperature,
                  "messages": [{"role": "user", "content": prompt}]})
        return j["choices"][0]["message"]["content"]
    if model.startswith("gemini") and os.getenv("GEMINI_API_KEY"):
        j = post(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                 f"?key={os.environ['GEMINI_API_KEY']}", {},
                 {"contents": [{"parts": [{"text": prompt}]}],
                  "generationConfig": {"temperature": temperature}})
        return "".join(p.get("text", "") for p in j["candidates"][0]["content"]["parts"])
    if model.startswith("claude") and os.getenv("ANTHROPIC_API_KEY"):
        j = post("https://api.anthropic.com/v1/messages",
                 {"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01"},
                 {"model": model, "max_tokens": 1024, "temperature": temperature,
                  "messages": [{"role": "user", "content": prompt}]})
        return "".join(c.get("text", "") for c in j["content"])
    return None


# ---------------- endpoints ----------------
@app.get("/health")
def health():
    live = [k for k in ("GROQ_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY")
            if os.getenv(k)]
    return {"status": "ok", "service": "promptforge-eval-runner",
            "live_providers": live, "mode": "live" if live else "demo"}


@app.post("/score")
def score(req: ScoreRequest):
    return score_case(req.output, req.expected, req.regex)


@app.post("/judge-prompt")
def judge(req: ScoreRequest):
    return {"prompt": judge_prompt(req.output, req.expected)}


@app.post("/eval")
def run_eval(req: EvalRequest):
    results = []
    for case in req.cases:
        rendered = render(req.prompt_body, case.vars)
        t0 = time.perf_counter()
        output = (req.outputs or {}).get(case.id)
        live = False
        if output is None:
            output = call_model(req.model, rendered, req.temperature)
            live = output is not None
        if output is None:  # demo echo responder
            output = "[demo] " + " · ".join(f"{k}: {v}" for k, v in case.vars.items())
        latency_ms = round((time.perf_counter() - t0) * 1000)
        tin, tout = est_tokens(rendered), est_tokens(output)
        s = score_case(output, case.expected)
        results.append({
            "case_id": case.id, "output": output, "pass": s["pass"], "score": s["score"],
            "checks": s["checks"], "latency_ms": latency_ms,
            "tokens_in": tin, "tokens_out": tout,
            "cost_usd": round(cost(req.model, tin, tout), 8), "live": live,
        })
    n = max(1, len(results))
    return {
        "version": req.version, "model": req.model, "cases": len(results),
        "pass_rate": round(sum(r["pass"] for r in results) / n, 4),
        "avg_score": round(sum(r["score"] for r in results) / n, 4),
        "avg_latency_ms": round(sum(r["latency_ms"] for r in results) / n),
        "total_cost_usd": round(sum(r["cost_usd"] for r in results), 8),
        "results": results,
    }
