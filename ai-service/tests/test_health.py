from fastapi.testclient import TestClient
from app.core.config import get_settings
from app.main import app


client = TestClient(app)


def test_health_endpoint_authorized():
    settings = get_settings()
    headers = {"X-Service-Key": settings.ai_service_key} if settings.ai_service_key else {}
    response = client.get("/health", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "cold-sight-ai-service"
    assert body["status"] == "ok"
    assert body["experimentalMlEnabled"] is False


def test_health_endpoint_rejects_invalid_key(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", "test-secret-key")
    get_settings.cache_clear()
    try:
        response = client.get("/health", headers={"X-Service-Key": "wrong-key"})
        assert response.status_code == 401
    finally:
        get_settings.cache_clear()
