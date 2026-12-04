from app.algorithms.physics_model import arrhenius_rate_multiplier, q10_rate_multiplier
from app.schemas.prediction import (
    DynamicPriceRequest,
    DynamicPriceResponse,
    PriceRange,
    RouteComparisonRequest,
    RouteComparisonResponse,
    RouteScored,
)


def compare_routes(req: RouteComparisonRequest) -> RouteComparisonResponse:
    """Rank routes by projected freshness preservation rather than shortest distance alone."""
    scored: list[RouteScored] = []
    c = req.commodity

    for route in req.routes:
        total_h = route.durationHours + route.expectedDelayHours
        q10_m = q10_rate_multiplier(route.estimatedCargoTempC, c.referenceTempC, c.q10Factor)
        arr_m = arrhenius_rate_multiplier(
            route.estimatedCargoTempC, c.referenceTempC, c.activationEnergyJmol
        )
        eff_loss = round(total_h * (0.5 * q10_m + 0.5 * arr_m), 1)
        projected_rem = max(0.0, round(req.remainingShelfLifeHours - eff_loss, 1))

        if projected_rem <= 12.0:
            risk = "CRITICAL"
        elif projected_rem <= 36.0 or route.estimatedCargoTempC >= c.warningTempC:
            risk = "HIGH"
        elif eff_loss > total_h * 1.4:
            risk = "MODERATE"
        else:
            risk = "LOW"

        scored.append(
            RouteScored(
                routeName=route.routeName,
                distanceKm=route.distanceKm,
                totalDurationHours=round(total_h, 2),
                estimatedCargoTempC=route.estimatedCargoTempC,
                freshnessLossHours=eff_loss,
                projectedRemainingAfterRouteHours=projected_rem,
                riskOnArrival=risk,
                isSimulated=route.isSimulated,
            )
        )

    scored.sort(key=lambda r: (r.freshnessLossHours, r.totalDurationHours))
    best = scored[0]

    return RouteComparisonResponse(
        shipmentId=req.shipmentCode,
        recommendedRoute=best.routeName,
        selectionBasis="Minimum projected effective shelf-life loss (freshness-first ranking)",
        isSimulatedComparison=any(r.isSimulated for r in scored),
        routes=scored,
    )


def recommend_dynamic_price(req: DynamicPriceRequest) -> DynamicPriceResponse:
    """Generate a suggested commercial pricing adjustment based on remaining shelf life."""
    life_ratio = min(1.0, req.remainingShelfLifeHours / req.initialShelfLifeHours)
    base_price = req.marketReferencePrice if req.marketReferencePrice is not None else req.originalPricePerUnit

    if req.spoilageRisk == "CRITICAL" or life_ratio < 0.2:
        discount_pct = 35.0
        urgency = "IMMEDIATE"
        reason = "Critical spoilage risk and low remaining shelf life justify aggressive clearance pricing."
    elif req.spoilageRisk == "HIGH" or life_ratio < 0.45:
        discount_pct = 20.0
        urgency = "HIGH"
        reason = "Elevated spoilage risk suggests controlled discounting to accelerate turnover."
    elif req.spoilageRisk == "MODERATE" or life_ratio < 0.7:
        discount_pct = 8.0
        urgency = "MEDIUM"
        reason = "Moderate quality degradation suggests a modest incentive for faster buyer uptake."
    else:
        discount_pct = 0.0
        urgency = "LOW"
        reason = "Freshness remains strong; no quality-driven price reduction indicated."

    mid = base_price * (1.0 - discount_pct / 100.0)
    min_p = round(max(0.0, mid * 0.94), 2)
    max_p = round(max(0.0, mid * 1.06), 2)

    return DynamicPriceResponse(
        shipmentId=req.shipmentCode,
        commodityName=req.commodityName,
        originalPricePerUnit=req.originalPricePerUnit,
        marketReferencePrice=req.marketReferencePrice,
        suggestedPriceRange=PriceRange(min=min_p, max=max_p),
        estimatedDiscountPct=discount_pct,
        urgencyOfSale=urgency,
        reason=f"{reason} (Suggested commercial estimate only — not a guaranteed market price.)",
        isCommercialEstimateOnly=True,
    )
