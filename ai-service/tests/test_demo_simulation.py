from fastapi.testclient import TestClient
from app.core.config import get_settings
from app.main import app

client = TestClient(app)


def _headers():
    key = get_settings().ai_service_key
    return {"X-Service-Key": key} if key else {}


def test_demo_scenarios_and_market_prices_endpoints():
    sc_res = client.get("/demo/scenarios", headers=_headers())
    assert sc_res.status_code == 200
    body = sc_res.json()
    assert body["label"] == "DEMO DATA"
    codes = [s["shipmentCode"] for s in body["scenarios"]]
    assert codes == ["CS-1001", "CS-1002", "CS-1003", "CS-1004", "CS-1005", "CS-1006"]

    px_res = client.get("/demo/market-prices", headers=_headers())
    assert px_res.status_code == 200
    px_body = px_res.json()
    assert px_body["label"] == "ILLUSTRATIVE MARKET PRICE"
    assert px_body["prices"]["Tomato"]["minInrPerKg"] == 18
    assert px_body["prices"]["Fresh Fish"]["maxInrPerKg"] == 250
