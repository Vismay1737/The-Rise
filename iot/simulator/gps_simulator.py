"""
COLD SIGHT — Coastal Karnataka GPS Movement & Signal Loss Simulator
"""
import random


COASTAL_WAYPOINTS = {
    "MANGALURU": (12.9141, 74.8560),
    "UDUPI": (13.3409, 74.7421),
    "MANIPAL": (13.3525, 74.7868),
    "KUNDAPURA": (13.6213, 74.6900),
    "PUTTUR": (12.7595, 75.2033),
    "BANTWAL": (12.8919, 75.0352),
}


def simulate_gps_step(
    origin: tuple[float, float],
    destination: tuple[float, float],
    progress: float,
    rng: random.Random,
    signal_loss: bool = False,
) -> dict:
    if signal_loss:
        return {
            "latitude": None,
            "longitude": None,
            "speedKmh": None,
            "gpsStatus": "SIMULATED_SIGNAL_LOSS",
        }
    p = max(0.0, min(1.0, progress))
    jitter_lat = rng.uniform(-0.0015, 0.0015)
    jitter_lng = rng.uniform(-0.0015, 0.0015)
    lat = round(origin[0] + (destination[0] - origin[0]) * p + jitter_lat, 5)
    lng = round(origin[1] + (destination[1] - origin[1]) * p + jitter_lng, 5)
    return {
        "latitude": lat,
        "longitude": lng,
        "speedKmh": round(rng.uniform(38.0, 54.0), 1),
        "gpsStatus": "SIMULATED_GPS",
    }
