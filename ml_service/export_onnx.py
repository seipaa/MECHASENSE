"""
Ekspor model .pkl → ONNX supaya prediksi jalan langsung di browser (onnxruntime-web),
tanpa server Python. Jalankan ulang setiap kali model dilatih ulang:

    pip install -r requirements.txt skl2onnx onnxruntime
    python export_onnx.py

Output: public/models/ml/klasifikasi.onnx dan public/models/ml/prediksi.onnx
"""

import warnings
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pandas as pd
from joblib import load
from skl2onnx import to_onnx
from skl2onnx.common.data_types import FloatTensorType
from sklearn.pipeline import Pipeline

# TimeSeriesFeatureEngineer harus ter-import agar pickle bisa di-load
from app import FEATURE_COLS, MODEL_DIR, TimeSeriesFeatureEngineer  # noqa: F401

warnings.filterwarnings("ignore")

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "models" / "ml"
TARGET_OPSET = {"": 17, "ai.onnx.ml": 3}


def strip_feature_engineering(pipeline: Pipeline) -> Pipeline:
    """Step feature_engineering hasil training tidak menambah fitur apa pun, jadi aman dibuang."""
    fe = pipeline.named_steps["feature_engineering"]
    if fe.rolling_windows or fe.lag_periods or fe.create_interactions or getattr(fe, "create_diffs", True):
        raise SystemExit(
            "feature_engineering menghasilkan fitur tambahan; implementasikan juga di lib/mlPrediction.ts"
        )
    return Pipeline(pipeline.steps[1:])


def sample_inputs(n: int = 2000) -> pd.DataFrame:
    rng = np.random.default_rng(42)
    std = rng.uniform(0.0, 5.0, n)
    mean = rng.uniform(-0.05, 6.0, n)
    return pd.DataFrame(
        {
            "mean_bearing_1": mean,
            "std_bearing_1": std,
            "max_bearing_1": mean + rng.uniform(0, 5, n),
            "min_bearing_1": mean - rng.uniform(0, 5, n),
        }
    )[FEATURE_COLS]


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    X = sample_inputs()

    for name in ("klasifikasi", "prediksi"):
        pipeline = load(MODEL_DIR / f"{name}.pkl")
        core = strip_feature_engineering(pipeline)
        estimator = core.steps[-1][1]
        is_classifier = hasattr(estimator, "predict_proba")

        onx = to_onnx(
            core,
            initial_types=[("input", FloatTensorType([None, len(FEATURE_COLS)]))],
            options={type(estimator): {"zipmap": False}} if is_classifier else None,
            target_opset=TARGET_OPSET,
        )
        out_path = OUT_DIR / f"{name}.onnx"
        out_path.write_bytes(onx.SerializeToString())

        # Verifikasi: ONNX harus sama dengan pipeline asli
        session = ort.InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
        outputs = session.run(None, {"input": X.to_numpy(dtype=np.float32)})
        if is_classifier:
            expected = pipeline.predict_proba(X)[:, 1]
            got = outputs[1][:, 1]
            label_match = (pipeline.predict(X) == outputs[0]).mean()
            print(f"{name}: {out_path.stat().st_size / 1e6:.2f} MB | label cocok {label_match:.2%} "
                  f"| selisih prob maks {np.abs(expected - got).max():.5f}")
        else:
            expected = pipeline.predict(X)
            got = outputs[0].ravel()
            print(f"{name}: {out_path.stat().st_size / 1e6:.2f} MB | selisih menit maks "
                  f"{np.abs(expected - got).max():.4f} (rentang {expected.min():.1f}-{expected.max():.1f})")
        print(f"  inputs={[i.name for i in session.get_inputs()]} outputs={[o.name for o in session.get_outputs()]}")


if __name__ == "__main__":
    main()
