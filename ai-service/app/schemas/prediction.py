from typing import Literal, Optional
from pydantic import BaseModel, Field


class CommodityParams(BaseModel):
    name: str
    category: str = "fruit"
    recommendedTempMinC: float
    recommendedTempMaxC: float
    recommendedHumidityMinPct: float = 80.0
    recommendedHumidityMaxPct: float = 95.0
    humidityApplicable: bool = True
    baselineShelfLifeHours: float = Field(gt=0)
    referenceTempC: float
    q10Factor: float = Field(ge=1.0, le=5.0)
    activationEnergyJmol: float = Field(ge=10000.0)
    humiditySensitivity: float = Field(ge=0.0, le=2.0, default=0.3)
    warningTempC: float
    criticalTempC: float
    maxExcursionMinutes: float = Field(ge=1.0, default=45.0)


class ReadingPoint(BaseModel):
    temperatureC: float
    humidityPct: Optional[float] = None
    doorOpen: Optional[bool] = None
    recordedAt: str


class EnvironmentalPoint(BaseModel):
    ambientTempC: float
    estimatedCargoExposureTempC: float
    ambientHumidityPct: Optional[float] = None
    trafficDelayMinutes: float = 0.0
    recordedAt: str


class PredictionRequest(BaseModel):
    shipmentCode: str
    commodity: CommodityParams
    monitoringMode: Literal["iot", "sensorless"] = "iot"
    dataSource: str = "IOT_SIMULATED"
    elapsedHours: float = Field(ge=0.0, default=0.0)
    delayHours: float = Field(ge=0.0, default=0.0)
    readings: list[ReadingPoint] = Field(default_factory=list)
    environmentalEstimates: list[EnvironmentalPoint] = Field(default_factory=list)
    deviceStatus: Optional[str] = "online"
    lastLocationAt: Optional[str] = None
    gpsSignalLost: bool = False
    nowIso: Optional[str] = None


class DataQualityReport(BaseModel):
    score: float
    grade: Literal["HIGH", "DEGRADED", "POOR"]
    issues: list[str] = Field(default_factory=list)
    staleTelemetry: bool = False
    gpsDisconnected: bool = False
    sensorOffline: bool = False
    hasSpikes: bool = False
    hasInvalidValues: bool = False
    latestReadingAgeMinutes: Optional[float] = None
    recommendManualInspection: bool = False


class UncertaintyInterval(BaseModel):
    lower: float
    upper: float


class ExposureSummary(BaseModel):
    degreeHoursAboveThreshold: float
    excursionMinutes: float
    meanTempC: Optional[float] = None
    maxTempC: Optional[float] = None
    minTempC: Optional[float] = None
    humidityDeviationPct: float = 0.0
    doorOpenCount: int = 0
    sampleCount: int = 0


class ShelfLifeResponse(BaseModel):
    shipmentId: str
    commodity: str
    initialShelfLifeHours: float
    remainingShelfLifeHours: float
    qualityDegradationPct: float
    spoilageProbabilityPct: float
    spoilageRisk: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]
    freshnessTrend: Literal["STABLE", "GRADUAL_DECLINE", "ACCELERATED_DECAY", "CRITICAL_DROP"]
    confidence: Literal["LOW", "MEDIUM", "HIGH"]
    uncertaintyHours: UncertaintyInterval
    mainFactors: list[str]
    recommendedAction: str
    modelType: str
    dataSource: str
    exposureSummary: ExposureSummary
    dataQuality: Optional[DataQualityReport] = None
    foodSafetyDisclaimer: str


class SpoilageRiskRequest(BaseModel):
    commodity: CommodityParams
    remainingShelfLifeHours: float
    exposureSummary: ExposureSummary
    delayHours: float = 0.0
    monitoringMode: Literal["iot", "sensorless"] = "iot"
    dataSource: str = "IOT_SIMULATED"


class SpoilageRiskResponse(BaseModel):
    spoilageRisk: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]
    riskScore: float
    factors: list[str]
    foodSafetyDisclaimer: str


class VoIAnalysis(BaseModel):
    currentUncertaintyHours: float
    missingInfo: list[str]
    suggestedMeasurement: str
    expectedDecisionImprovement: str
    inspectionPriority: Literal["LOW", "MEDIUM", "HIGH"]


class CoolerHealthEstimate(BaseModel):
    status: Literal["NORMAL", "RECOVERING", "UNSTABLE", "DEGRADED", "UNKNOWN"]
    avgRecoveryMinutes: Optional[float] = None
    warningEvents: int = 0
    maintenanceRecommendation: str
    isEstimatedIndicator: bool = True
    disclaimer: str


class RecommendationResponse(BaseModel):
    actionCode: str
    recommendedAction: str
    reason: str
    supportingData: dict
    urgency: Literal["LOW", "MEDIUM", "HIGH", "IMMEDIATE"]
    expectedBenefit: str
    confidence: Literal["LOW", "MEDIUM", "HIGH"]
    voiAnalysis: VoIAnalysis
    coolerHealth: CoolerHealthEstimate


class RouteCandidate(BaseModel):
    routeName: str
    distanceKm: float = Field(gt=0)
    durationHours: float = Field(gt=0)
    expectedDelayHours: float = Field(ge=0.0, default=0.0)
    estimatedCargoTempC: float
    isSimulated: bool = True


class RouteComparisonRequest(BaseModel):
    shipmentCode: str
    commodity: CommodityParams
    remainingShelfLifeHours: float = Field(ge=0.0)
    routes: list[RouteCandidate] = Field(min_length=1)


class RouteScored(BaseModel):
    routeName: str
    distanceKm: float
    totalDurationHours: float
    estimatedCargoTempC: float
    freshnessLossHours: float
    projectedRemainingAfterRouteHours: float
    riskOnArrival: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]
    isSimulated: bool


class RouteComparisonResponse(BaseModel):
    shipmentId: str
    recommendedRoute: str
    selectionBasis: str
    isSimulatedComparison: bool
    routes: list[RouteScored]


class DynamicPriceRequest(BaseModel):
    shipmentCode: str
    commodityName: str
    originalPricePerUnit: float = Field(ge=0.0)
    marketReferencePrice: Optional[float] = Field(default=None, ge=0.0)
    initialShelfLifeHours: float = Field(gt=0.0)
    remainingShelfLifeHours: float = Field(ge=0.0)
    spoilageRisk: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]


class PriceRange(BaseModel):
    min: float
    max: float


class DynamicPriceResponse(BaseModel):
    shipmentId: str
    commodityName: str
    originalPricePerUnit: float
    marketReferencePrice: Optional[float] = None
    suggestedPriceRange: PriceRange
    estimatedDiscountPct: float
    urgencyOfSale: Literal["LOW", "MEDIUM", "HIGH", "IMMEDIATE"]
    reason: str
    isCommercialEstimateOnly: bool = True
