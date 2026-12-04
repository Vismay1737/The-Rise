import secrets
from fastapi import Header, HTTPException, status
from app.core.config import get_settings


def verify_service_key(x_service_key: str | None = Header(default=None)) -> None:
    """Verify internal service-to-service key when AI_SERVICE_KEY is configured."""
    settings = get_settings()
    if not settings.ai_service_key:
        return
    if not x_service_key or not secrets.compare_digest(x_service_key, settings.ai_service_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Service-Key",
        )
