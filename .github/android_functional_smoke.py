#!/usr/bin/env python3
"""Offline functional exercise of Unified Studio's authenticated application API.

External LLM/image/search services are replaced with deterministic fixtures here;
this verifies the app's routing, validation, persistence, file handling and outputs.
"""
from __future__ import annotations

import asyncio
import base64
import io
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
WORK = Path(tempfile.mkdtemp(prefix="unified-functional-"))
os.environ.update({
    "UNIFIED_DB_PATH": str(WORK / "data" / "unified.db"),
    "UNIFIED_AUTH_DB_PATH": str(WORK / "data" / "auth.db"),
    "UNIFIED_OUTPUTS_DIR": str(WORK / "outputs"),
    "UNIFIED_FRONTEND_DIR": str(ROOT / "frontend"),
    "UNIFIED_ROOT_DIR": str(ROOT),
    "ALLOW_REGISTRATION": "true",
    "ENABLE_CODE_EXECUTION": "true",
    "COOKIE_SECURE_ONLY": "false",
})
sys.path.insert(0, str(ROOT / "backend"))

from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from PIL import Image
import server

passed: list[str] = []


def check(condition: bool, label: str) -> None:
    if not condition:
        raise AssertionError("FAIL: " + label)
    passed.append(label)
    print("PASS: " + label, flush=True)


def image_fixture(**kwargs):
    return Image.new("RGB", (64, 64), color=(24, 120, 200)), None


def mocked_chat(user_message, session_id, agent_override=None):
    server.mem.save_message(session_id, "user", user_message)
    server.mem.save_message(session_id, "assistant", "QA reply", "general")
    return {"response": "QA reply", "agent": "general"}


def production_fixture(messages, **kwargs):
    prompt_text = messages[-1]["content"]
    count = 1 if "ASSET COUNT: 1" in prompt_text and "image_prompts must contain exactly 1" in prompt_text else 0
    return json.dumps({
        "title": "QA production package",
        "creative_direction": "Clear, coherent direction based only on the supplied brief.",
        "deliverable_text": "Complete test deliverable for functional validation.",
        "missing_information": [],
        "production_stages": [{"stage": "Draft", "completion_criteria": "Reviewed and complete."}],
        "image_prompts": ["Test image prompt with clear subject and composition."] if count else [],
        "quality_checklist": ["Required fields complete", "Output matches brief"],
    })


async def run() -> None:
    transport = ASGITransport(app=server.app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/health")
        check(response.status_code == 200 and response.json().get("ok") is True, "process health")

        response = await client.get("/api/auth/status")
        check(response.status_code == 200 and not response.json()["authenticated"], "signed-out auth state")
        response = await client.get("/api/memories")
        check(response.status_code == 401, "private API rejects unauthenticated access")

        response = await client.post("/api/auth/register", json={
            "username": "functional_qa", "display_name": "Functional QA", "password": "StudioTest12345"
        })
        check(response.status_code == 200 and response.json().get("success"), "account registration")
        check("httponly" in response.headers.get("set-cookie", "").lower(), "secure session cookie issued")
        response = await client.get("/api/auth/status")
        check(response.status_code == 200 and response.json()["authenticated"], "authenticated session")
        response = await client.get("/api/status")
        check(response.status_code == 200 and response.json().get("status") == "healthy", "system status")
        response = await client.get("/api/config")
        check(response.status_code == 200 and {"pollinations", "stable_horde"} <= set(response.json()["engines"]), "engine and provider configuration")
        response = await client.get("/api/providers/health")
        check(response.status_code == 200, "provider health/configuration")
        response = await client.get("/api/providers/fallback")
        check(response.status_code == 200 and isinstance(response.json().get("chain"), list), "provider fallback read")
        response = await client.post("/api/providers/test", json={"provider": "not-a-provider"})
        check(response.status_code == 400, "unknown provider rejected")

        response = await client.post("/api/providers/configure", json={"provider": "groq", "api_key": "qa-secret-key"})
        check(response.status_code == 401, "provider key setup requires authentication")

        with patch.object(server.agent, "process_message", side_effect=mocked_chat):
            response = await client.post("/api/chat", json={"message": "Functional QA prompt", "session_id": "qa-session"})
        check(response.status_code == 200 and response.json().get("response") == "QA reply", "chat request and response contract")
        original_groq_key = os.environ.get("GROQ_API_KEY")
        with patch.object(server.agent, "_write_env_key") as persist_key:
            response = await client.post("/api/providers/configure", json={
                "provider": "groq", "api_key": "functional-qa-secret-key"
            })
            check(
                response.status_code == 200
                and response.json().get("configured") is True
                and "api_key" not in response.json()
                and "functional-qa-secret-key" not in response.text,
                "provider key saved without exposing the secret",
            )
            persist_key.assert_called_once_with("GROQ_API_KEY", "functional-qa-secret-key")
            with patch.object(server.agent, "_call_provider", return_value="PROVIDER_OK"):
                response = await client.post("/api/providers/test", json={"provider": "groq"})
            check(response.status_code == 200 and response.json().get("success") is True, "configured provider completion test")
        if original_groq_key is None:
            os.environ.pop("GROQ_API_KEY", None)
        else:
            os.environ["GROQ_API_KEY"] = original_groq_key
        response = await client.post("/api/providers/configure", json={
            "provider": "ollama", "api_key": "not-applicable"
        })
        check(response.status_code == 400, "local provider correctly rejects API key setup")

        response = await client.get("/api/history/qa-session")
        check(response.status_code == 200 and len(response.json().get("messages", [])) == 2, "conversation persistence and history")
        response = await client.get("/api/history/qa-session/search", params={"q": "Functional"})
        check(response.status_code == 200 and len(response.json().get("messages", [])) == 1, "conversation search")
        response = await client.get("/api/sessions")
        check(response.status_code == 200 and len(response.json().get("sessions", [])) == 1, "user-scoped session list")

        response = await client.post("/api/memories", json={"key": "qa_favorite", "value": {"color": "blue"}})
        check(response.status_code == 200 and response.json().get("success"), "memory create/update")
        response = await client.get("/api/memories")
        memory_entry = response.json().get("memories", {}).get("qa_favorite", {})
        check(response.status_code == 200 and memory_entry.get("value") == {"color": "blue"} and bool(memory_entry.get("updated_at")), "memory persistence and list")
        response = await client.delete("/api/memories/qa_favorite")
        check(response.status_code == 200 and response.json().get("success"), "memory delete")

        response = await client.post("/api/prompts/transform", json={
            "prompts": "A test portrait\nA test landscape", "style": "cinematic"
        })
        check(response.status_code == 200 and response.json().get("success") and response.json()["prompts"].count("cinematic") == 2, "prompt transform")

        response = await client.post("/api/import-prompts", files={
            "file": ("qa-prompts.txt", b"First prompt\nSecond prompt", "text/plain")
        })
        check(response.status_code == 200 and response.json().get("success") is True, "prompt file import")

        with patch.object(server.tools, "web_search", return_value=[
            {"title": "QA result", "url": "https://example.test", "snippet": "Fixture result"}
        ]):
            response = await client.get("/api/search", params={"q": "latest Android"})
        check(response.status_code == 200 and response.json()["results"][0]["title"] == "QA result", "web search integration contract")

        response = await client.post("/api/execute-code", json={"language": "python", "code": "print(6 * 7)"})
        check(response.status_code == 200 and "42" in str(response.json()), "safe code execution")
        response = await client.post("/api/execute-code", json={"language": "python", "code": "import os\nprint(os.getcwd())"})
        check(response.status_code in (400, 422) or response.json().get("success") is False, "restricted code execution")

        response = await client.get("/api/talent/jobs")
        check(response.status_code == 200 and len(response.json().get("jobs", [])) >= 3, "talent job catalogue")
        cv = b"""Jane Example
Experience: customer service and technical support 2020-2025
Skills: troubleshooting, customer service, communication, problem solving
Education: Technical diploma
Achievements: Promoted for excellent customer outcomes
"""
        response = await client.post("/api/talent/candidates", files={
            "file": ("qa-cv.txt", cv, "text/plain")
        })
        check(response.status_code == 200 and response.json().get("success"), "candidate CV import and analysis")
        candidate_id = response.json()["candidate"]["id"]
        response = await client.post("/api/talent/evaluate", json={"candidate_id": candidate_id, "job_id": "technical-support"})
        check(response.status_code == 200 and response.json()["selected"]["job_id"] == "technical-support", "candidate-job evaluation")
        response = await client.post("/api/talent/placements", json={"candidate_id": candidate_id, "job_id": "technical-support"})
        check(response.status_code == 200 and response.json().get("success"), "candidate placement creation")
        placement_id = response.json()["placement"]["id"]
        response = await client.patch(f"/api/talent/placements/{placement_id}", json={
            "milestone": "day_1", "status": "completed", "notes": "QA completed"
        })
        check(response.status_code == 200 and response.json()["placement"]["milestones"]["day_1"]["status"] == "completed", "placement milestone update")
        response = await client.get(f"/api/talent/placements/{placement_id}/report")
        check(response.status_code == 200 and response.json()["report"]["placement_success_score"] == 20, "placement report")
        response = await client.post("/api/talent/advertisements", json={
            "offer": "Job title: QA Support Advisor. Help customers solve technical issues.",
            "preferences": {"tone": "friendly"}
        })
        check(response.status_code == 200 and response.json().get("success"), "recruitment advertisement generation")

        response = await client.get("/api/creative/workflows")
        check(response.status_code == 200 and len(response.json()) >= 8, "creative studio workflow catalogue")
        with patch.object(server.agent, "_llm", side_effect=production_fixture):
            response = await client.post("/api/creative/production", json={
                "studio": "content", "deliverable": "campaign_copy",
                "brief": "Create a concise test campaign for a fictional notebook.",
                "asset_count": 1, "generate_assets": False
            })
        check(response.status_code == 200 and response.json().get("status") == "completed", "production package generation and QA")
        with patch.object(server.agent, "_llm", side_effect=production_fixture), patch.object(
            server.tools.ImageGenerator, "generate", side_effect=image_fixture
        ):
            response = await client.post("/api/creative/production", json={
                "studio": "image", "deliverable": "hero_image",
                "brief": "Create a hero image for a fictional notebook.",
                "asset_count": 1, "generate_assets": True
            })
        check(response.status_code == 200 and response.json()["assets"][0].get("success"), "production visual asset generation")

        response = await client.get("/api/local-sd/status")
        check(response.status_code == 200 and "available" in response.json(), "local Stable Diffusion readiness reporting")
        response = await client.post("/api/local-sd/generate", json={"prompt": "QA local generation", "steps": 1, "width": 64, "height": 64})
        check(response.status_code == 200 and response.json().get("success") is False, "local Stable Diffusion unavailable state is reported safely")

        with patch.object(server.tools.ImageGenerator, "generate", side_effect=image_fixture):
            response = await client.post("/api/generate-image", json={
                "prompt": "QA generated image", "width": 64, "height": 64, "session_id": "qa-session"
            })
            check(response.status_code == 200 and response.json().get("success"), "image generation and output persistence")
            image_filename = response.json()["filename"]
            comic = await client.post("/api/generate-comic", json={
                "prompts": ["Panel one", "Panel two"], "width": 64, "height": 64, "session_id": "qa-session"
            })
        check(comic.status_code == 200 and len(comic.json().get("images", [])) == 2, "multi-panel comic generation")
        response = await client.get("/api/images/qa-session")
        check(response.status_code == 200 and len(response.json().get("images", [])) >= 3, "generated image gallery")
        response = await client.post("/api/edit-image", json={
            "filename": image_filename, "filter": "grayscale", "caption": "QA caption", "session_id": "qa-session"
        })
        check(response.status_code == 200 and response.json().get("success"), "image edit and save")
        edited = response.json()["filename"]
        png = io.BytesIO()
        Image.new("RGB", (8, 8), color=(255, 0, 0)).save(png, format="PNG")
        response = await client.post("/api/save-edited-image", json={
            "image_data": "data:image/png;base64," + base64.b64encode(png.getvalue()).decode(),
            "session_id": "qa-session"
        })
        check(response.status_code == 200 and response.json().get("success"), "edited image upload/save")
        response = await client.get("/outputs/" + edited)
        check(response.status_code == 200 and response.headers.get("content-type", "").startswith("image/"), "authenticated generated output download")
        response = await client.post("/api/export-comic", json={"images": comic.json()["images"]})
        check(response.status_code == 200 and response.json().get("success"), "comic HTML export")

        response = await client.post("/api/process-file", data={"operation": "analyze"}, files={
            "file": ("qa.txt", b"Unified Studio file processing functional test.", "text/plain")
        })
        check(response.status_code == 200 and response.json().get("success"), "uploaded file processing")

        response = await client.get("/api/automations")
        check(response.status_code == 200 and response.json().get("automations") == [], "automation list")
        response = await client.post("/api/automations", json={
            "name": "QA manual task", "trigger_type": "manual", "action": "Record a smoke-test run"
        })
        check(response.status_code == 200 and response.json().get("success"), "automation creation")
        task_id = response.json()["automation"]["id"]
        response = await client.post(f"/api/automations/{task_id}/run")
        check(response.status_code == 200 and response.json().get("success"), "automation execution")
        response = await client.delete(f"/api/automations/{task_id}")
        check(response.status_code == 200 and response.json().get("success"), "automation deletion")

        response = await client.get("/api/workflows")
        check(response.status_code == 200, "workflow list")
        response = await client.post("/api/workflows", json={
            "name": "QA workflow", "steps": [{"name": "First"}, {"name": "Second"}]
        })
        check(response.status_code == 200 and response.json().get("success"), "workflow creation")
        workflow_id = response.json()["workflow"]["id"]
        response = await client.post(f"/api/workflows/{workflow_id}/run")
        check(response.status_code == 200 and len(response.json().get("results", [])) == 2, "workflow execution")

        response = await client.get("/")
        check(response.status_code == 200 and "Unified Studio" in response.text, "main frontend page")
        response = await client.get("/promptvault")
        check(response.status_code == 200 and len(response.text) > 1000, "PromptVault Pro page delivery")
        response = await client.delete("/api/history/qa-session")
        check(response.status_code == 200 and response.json().get("deleted") == 2, "conversation clear")
        response = await client.post("/api/auth/logout")
        check(response.status_code == 200 and response.json().get("success"), "sign out")
        response = await client.get("/api/auth/status")
        check(response.status_code == 200 and not response.json()["authenticated"], "signed-out state restored")
        response = await client.post("/api/auth/login", json={
            "username": "functional_qa", "password": "StudioTest12345"
        })
        check(response.status_code == 200 and response.json().get("success"), "sign in with saved account")
        response = await client.post("/api/auth/logout")
        check(response.status_code == 200 and response.json().get("success"), "sign out after login")

    print(f"FUNCTIONAL_RESULT passed={len(passed)} failed=0", flush=True)
    for label in passed:
        print("VERIFIED " + label, flush=True)


if __name__ == "__main__":
    try:
        asyncio.run(run())
    except Exception as error:
        print(f"FUNCTIONAL_TEST_FAILED: {type(error).__name__}: {error}", file=sys.stderr, flush=True)
        raise
