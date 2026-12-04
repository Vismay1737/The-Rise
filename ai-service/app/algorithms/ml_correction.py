"""
Optional Experimental Scikit-learn ML Correction Layer.

IMPORTANT:
- Uses an explicitly synthetic demonstration dataset (no validated field dataset is bundled).
- Disabled by default (ENABLE_EXPERIMENTAL_ML=false).
- Never claim synthetic accuracy represents real-world food spoilage performance.
"""
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor

SYNTHETIC_DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "synthetic_spoilage_data.csv"

_model: GradientBoostingRegressor | None = None


def ensure_synthetic_dataset() -> Path:
    if not SYNTHETIC_DATA_PATH.exists():
        SYNTHETIC_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
        rng = np.random.default_rng(42)
        n = 200
        mean_temp_delta = rng.uniform(-2.0, 12.0, size=n)
        excursion_hours = rng.uniform(0.0, 10.0, size=n)
        humidity_dev = rng.uniform(0.0, 20.0, size=n)
        # Illustrative synthetic correction factor in hours
        correction_hours = (
            -0.8 * np.maximum(0.0, mean_temp_delta)
            - 1.4 * excursion_hours
            - 0.15 * humidity_dev
            + rng.normal(0, 0.5, size=n)
        )
        df = pd.DataFrame(
            {
                "mean_temp_delta_c": np.round(mean_temp_delta, 2),
                "excursion_hours": np.round(excursion_hours, 2),
                "humidity_deviation_pct": np.round(humidity_dev, 2),
                "synthetic_correction_hours": np.round(correction_hours, 2),
                "dataset_label": "SYNTHETIC_DEMONSTRATION_ONLY",
            }
        )
        df.to_csv(SYNTHETIC_DATA_PATH, index=False)
    return SYNTHETIC_DATA_PATH


def get_experimental_ml_adjustment(
    mean_temp_delta_c: float, excursion_hours: float, humidity_dev_pct: float
) -> float:
    global _model
    if _model is None:
        path = ensure_synthetic_dataset()
        df = pd.read_csv(path)
        X = df[["mean_temp_delta_c", "excursion_hours", "humidity_deviation_pct"]].values
        y = df["synthetic_correction_hours"].values
        _model = GradientBoostingRegressor(random_state=42, max_depth=3, n_estimators=40)
        _model.fit(X, y)

    pred = float(_model.predict([[mean_temp_delta_c, excursion_hours, humidity_dev_pct]])[0])
    # Clamp experimental correction strictly so physics model remains bounded anchor
    return max(-12.0, min(6.0, round(pred, 2)))
