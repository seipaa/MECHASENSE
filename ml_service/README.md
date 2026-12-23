# ML Bearing Failure Prediction

Classification model (`model/klasifikasi.pkl`: will the bearing fail within 300 minutes) and regression model
(`model/prediksi.pkl`: how many minutes until it fails). The training notebook is in `code/`.

The Mechasense web app **does not call a Python server**. Both models are exported to ONNX
(`public/models/ml/*.onnx`) and run directly in the browser with `onnxruntime-web`.

## Input features

Computed from the last 10 `vibration_rms` values (same column order as in training):

| Column           | Content                       |
| ---------------- | ----------------------------- |
| `mean_bearing_1` | mean                          |
| `std_bearing_1`  | standard deviation (ddof=0)   |
| `max_bearing_1`  | maximum                       |
| `min_bearing_1`  | minimum                       |

Web implementation: `lib/mlPrediction.ts` (`bearingFeatures`).

## Re-export to ONNX (after retraining)

```bash
cd ml_service
pip install -r requirements.txt   # Python 3.10-3.13
python export_onnx.py
```

The script loads the `.pkl` files, drops the `TimeSeriesFeatureEngineer` step (with all its options off it does not
change the data), converts the rest of the pipeline (`SimpleImputer → StandardScaler → RandomForest`) to ONNX,
writes the result to `public/models/ml/`, and checks the ONNX output against scikit-learn.
If feature engineering was enabled during training, the script stops with an error because those extra
features are not implemented in the browser yet.

The `scikit-learn` version must match the one used to pickle the models (**1.7.x**); a different version may fail to load them.

## Local API (optional, for experiments)

`app.py` can still be run as a FastAPI service if you need an HTTP endpoint:

```bash
python app.py   # http://localhost:8001 (or the PORT env var)
```

Endpoints: `GET /health`, `POST /predict/classification`, `POST /predict/regression`, `POST /predict/both`
with body `{"readings": [{"vibration_rms": 2.5, "timestamp": 1704300000}, ...]}` (at least 10 readings).
