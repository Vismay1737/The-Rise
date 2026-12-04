from pydantic import BaseModel


class HealthResponse(BaseModel):
    service: str
    status: str
    version: str
    experimentalMlEnabled: bool
    timestamp: str
