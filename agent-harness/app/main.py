from __future__ import annotations

import asyncio
import json
from dataclasses import asdict
from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from .agent import stream_agent_events
from .config import load_settings
from .evals import GOLDEN_SCENARIOS, run_golden_evals
from .registry import fetch_mcp_prompt_details, list_ollama_models, probe_common_mcp, probe_product

app = FastAPI(title="Batch Ops Agent Harness", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

settings = load_settings()


class ChatRequest(BaseModel):
    prompt: str
    product: Optional[str] = "AUTO"
    model: Optional[str] = None


class EvalRequest(BaseModel):
    model: Optional[str] = None


@app.get("/api/health")
async def health():
    return {"status": "ok", "defaultModel": settings.default_model}


@app.get("/api/products")
async def get_products():
    statuses = await asyncio.gather(*(probe_product(p) for p in settings.products))
    return [asdict(s) for s in statuses]


@app.get("/api/common")
async def get_common_mcp():
    if settings.common_mcp is None:
        return {"configured": False}
    status = await probe_common_mcp(settings.common_mcp)
    return {"configured": True, **asdict(status)}


@app.get("/api/models")
async def get_models():
    models = await list_ollama_models(settings.ollama_base_url)
    return {
        "ollamaBaseUrl": settings.ollama_base_url,
        "defaultModel": settings.default_model,
        "models": models or [settings.default_model],
    }


@app.get("/api/prompts")
async def get_server_prompts():
    tasks = [fetch_mcp_prompt_details(p.name, p.mcp_url) for p in settings.products]
    if settings.common_mcp is not None:
        tasks.append(fetch_mcp_prompt_details(settings.common_mcp.name, settings.common_mcp.mcp_url))
    prompt_lists = await asyncio.gather(*tasks)
    merged = []
    for plist in prompt_lists:
        merged.extend(plist)
    return merged


@app.get("/api/evals/scenarios")
async def get_scenarios():
    return [asdict(s) for s in GOLDEN_SCENARIOS]


@app.post("/api/evals/run")
async def execute_evals(req: EvalRequest):
    results = await run_golden_evals(settings, model_name=req.model)
    passed = sum(1 for r in results if r["passed"])
    return {
        "model": req.model or settings.default_model,
        "total": len(results),
        "passed": passed,
        "results": results,
    }


@app.post("/api/chat/stream")
async def chat_stream(req: ChatRequest):
    async def event_generator():
        async for event in stream_agent_events(
            prompt=req.prompt,
            settings=settings,
            explicit_product=req.product,
            model_name=req.model,
        ):
            yield f"data: {json.dumps(event)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")
