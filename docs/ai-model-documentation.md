# COLD SIGHT — AI & Decision-Support Models

## 1. Physics-Based Degradation Baseline
Located in `ai-service/app/algorithms/physics_model.py`:
- **Q10 Model:** $\text{RateMultiplier}(T) = Q_{10}^{(T - T_{\text{ref}}) / 10}$
- **Arrhenius Model:** $k(T)/k(T_{\text{ref}}) = \exp\left(-\frac{E_a}{R}\left(\frac{1}{T_K} - \frac{1}{T_{\text{ref}, K}}\right)\right)$
- Discrete interval integration over sensor readings or sensorless environmental exposure estimates computes effective equivalent hours consumed and remaining shelf life.
- Bounded penalties apply for humidity deviations (when applicable) and chilling injury on tropical fruits below optimal lower temperature bounds.

## 2. Uncertainty & Confidence
Uncertainty intervals widen automatically in `sensorless` mode, when sample counts are low (`< 3`), or when thermal excursions occur.

## 3. Experimental Scikit-learn Correction Layer
Located in `ai-service/app/algorithms/ml_correction.py`:
- Uses an explicitly generated synthetic dataset (`ai-service/app/data/synthetic_spoilage_data.csv`).
- Disabled by default (`ENABLE_EXPERIMENTAL_ML=false`) and labelled experimental if enabled.

## 4. Quality vs. Food Safety Boundary
Every prediction includes `foodSafetyDisclaimer`: quality degradation estimates must never be used alone to certify food safety.
