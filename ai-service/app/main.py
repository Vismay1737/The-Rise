from datetime import datetime, timezone
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.algorithms.exposure import compute_exposure_summary
from app.algorithms.intelligence import compare_routes, recommend_dynamic_price
from app.algorithms.ml_correction import ensure_synthetic_dataset, get_experimental_ml_adjustment
from app.algorithms.physics_model import compute_physics_degradation
from app.algorithms.recommendations import (
    analyze_cooler_health,
    build_recommendation,
    compute_uncertainty_and_confidence,
)
from app.algorithms.risk_engine import FOOD_SAFETY_DISCLAIMER, classify_spoilage_risk
from app.core.config import get_settings
from app.core.security import verify_service_key
from app.simulation.demo_scenarios import DEMO_SCENARIOS_META
from app.simulation.simulated_market_data import SIMULATED_MARKET_PRICES
from app.schemas.health import HealthResponse
from app.schemas.prediction import (
    DynamicPriceRequest,
    DynamicPriceResponse,
    ExposureSummary,
    PredictionRequest,
    RecommendationResponse,
    RouteComparisonRequest,
    RouteComparisonResponse,
    ShelfLifeResponse,
    SpoilageRiskRequest,
    SpoilageRiskResponse,
    UncertaintyInterval,
)

settings = get_settings()
ensure_synthetic_dataset()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Physics-based cold-chain shelf-life prediction, risk analysis, and decision-support service.",
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "success": False,
            "error": {
                "code": "AI_VALIDATION_ERROR",
                "message": "Invalid prediction request payload",
                "details": exc.errors(),
            },
        },
    )


@app.get("/health", response_model=HealthResponse, dependencies=[Depends(verify_service_key)])
async def health_check() -> HealthResponse:
    return HealthResponse(
        service="cold-sight-ai-service",
        status="ok",
        version=settings.app_version,
        experimentalMlEnabled=settings.enable_experimental_ml,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@app.post(
    "/predict/exposure",
    response_model=ExposureSummary,
    dependencies=[Depends(verify_service_key)],
)
async def predict_exposure(req: PredictionRequest) -> ExposureSummary:
    summary, _ = compute_exposure_summary(
        req.commodity,
        req.readings,
        req.environmentalEstimates,
        req.monitoringMode,
        req.elapsedHours,
    )
    return summary


@app.post(
    "/predict/shelf-life",
    response_model=ShelfLifeResponse,
    dependencies=[Depends(verify_service_key)],
)
async def predict_shelf_life(req: PredictionRequest) -> ShelfLifeResponse:
    summary, segments = compute_exposure_summary(
        req.commodity,
        req.readings,
        req.environmentalEstimates,
        req.monitoringMode,
        req.elapsedHours,
    )
    physics = compute_physics_degradation(req.commodity, segments, summary, req.delayHours)
    remaining = physics["remainingShelfLifeHours"]
    model_type = "Physics-based (Q10 + Arrhenius)"

    if settings.enable_experimental_ml and summary.meanTempC is not None:
        ml_adj = get_experimental_ml_adjustment(
            summary.meanTempC - req.commodity.referenceTempC,
            summary.excursionMinutes / 60.0,
            summary.humidityDeviationPct,
        )
        remaining = max(0.0, min(physics["initialShelfLifeHours"], round(remaining + ml_adj, 1)))
        model_type = "Physics-based + Experimental Synthetic ML (Unvalidated)"

    risk, _score, factors = classify_spoilage_risk(
        req.commodity, remaining, summary, req.delayHours, req.monitoringMode
    )
    confidence, lower, upper = compute_uncertainty_and_confidence(
        remaining, physics["initialShelfLifeHours"], req.monitoringMode, summary
    )
    cooler_health = analyze_cooler_health(req.commodity, req.readings, req.monitoringMode)
    rec = build_recommendation(
        risk, remaining, req.monitoringMode, confidence, lower, upper, summary, cooler_health
    )

    return ShelfLifeResponse(
        shipmentId=req.shipmentCode,
        commodity=req.commodity.name,
        initialShelfLifeHours=physics["initialShelfLifeHours"],
        remainingShelfLifeHours=remaining,
        qualityDegradationPct=physics["qualityDegradationPct"],
        spoilageRisk=risk,
        confidence=confidence,
        uncertaintyHours=UncertaintyInterval(lower=lower, upper=upper),
        mainFactors=factors,
        recommendedAction=rec["recommendedAction"],
        modelType=model_type,
        dataSource=req.dataSource,
        exposureSummary=summary,
        foodSafetyDisclaimer=FOOD_SAFETY_DISCLAIMER,
    )


@app.post(
    "/predict/spoilage-risk",
    response_model=SpoilageRiskResponse,
    dependencies=[Depends(verify_service_key)],
)
async def predict_spoilage_risk(req: SpoilageRiskRequest) -> SpoilageRiskResponse:
    level, score, factors = classify_spoilage_risk(
        req.commodity,
        req.remainingShelfLifeHours,
        req.exposureSummary,
        req.delayHours,
        req.monitoringMode,
    )
    return SpoilageRiskResponse(
        spoilageRisk=level,
        riskScore=score,
        factors=factors,
        foodSafetyDisclaimer=FOOD_SAFETY_DISCLAIMER,
    )


@app.post(
    "/predict/recommendations",
    response_model=RecommendationResponse,
    dependencies=[Depends(verify_service_key)],
)
async def predict_recommendations(req: PredictionRequest) -> RecommendationResponse:
    summary, segments = compute_exposure_summary(
        req.commodity,
        req.readings,
        req.environmentalEstimates,
        req.monitoringMode,
        req.elapsedHours,
    )
    physics = compute_physics_degradation(req.commodity, segments, summary, req.delayHours)
    remaining = physics["remainingShelfLifeHours"]
    risk, _score, _factors = classify_spoilage_risk(
        req.commodity, remaining, summary, req.delayHours, req.monitoringMode
    )
    confidence, lower, upper = compute_uncertainty_and_confidence(
        remaining, physics["initialShelfLifeHours"], req.monitoringMode, summary
    )
    cooler_health = analyze_cooler_health(req.commodity, req.readings, req.monitoringMode)
    rec = build_recommendation(
        risk, remaining, req.monitoringMode, confidence, lower, upper, summary, cooler_health
    )
    return RecommendationResponse(**rec)


@app.post(
    "/predict/route-comparison",
    response_model=RouteComparisonResponse,
    dependencies=[Depends(verify_service_key)],
)
async def predict_route_comparison(req: RouteComparisonRequest) -> RouteComparisonResponse:
    return compare_routes(req)


@app.post(
    "/predict/dynamic-price",
    response_model=DynamicPriceResponse,
    dependencies=[Depends(verify_service_key)],
)
async def predict_dynamic_price(req: DynamicPriceRequest) -> DynamicPriceResponse:
    return recommend_dynamic_price(req)


@app.get("/demo/scenarios", dependencies=[Depends(verify_service_key)])
async def get_demo_scenarios():
    return {"label": "DEMO DATA", "scenarios": DEMO_SCENARIOS_META}


@app.get("/demo/market-prices", dependencies=[Depends(verify_service_key)])
async def get_demo_market_prices():
    return {
        "label": "ILLUSTRATIVE MARKET PRICE",
        "disclaimer": "Synthetic demonstration ranges only; not live market quotations.",
        "prices": SIMULATED_MARKET_PRICES,
    }
