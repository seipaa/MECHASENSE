/**
 * Bearing prediction yang berjalan sepenuhnya di browser:
 * - Health score berbasis formula
 * - Model ML (RandomForest) hasil ekspor ONNX (`ml_service/export_onnx.py`) via onnxruntime-web
 */

import type { InferenceSession } from 'onnxruntime-web';
import { calculateHealthScore, type HealthScoreResult, type SensorReading } from '@/lib/calculateHealthScore';

export interface VibrationReading {
  vibration_rms: number;
  timestamp?: number;
}

export interface PredictionResult {
  healthScore: HealthScoreResult;
  mlPrediction: {
    classification: {
      willFailSoon: boolean;
      failureProbability: number;
      confidence: string;
      thresholdMinutes: number;
    };
    regression: {
      minutesToFailure: number;
      hoursToFailure: number;
      status: string;
    };
    readingsUsed: number;
  } | null;
  mlError: string | null;
  timestamp: string;
}

const MODEL_BASE_PATH = '/models/ml';
const ORT_WASM_PATH = '/ort/';
/** Sama dengan window di ml_service/app.py (calculate_bearing_features) */
const FEATURE_WINDOW = 10;
const FAILURE_THRESHOLD_MINUTES = 300;

type Ort = typeof import('onnxruntime-web/wasm');
interface Models {
  ort: Ort;
  classifier: InferenceSession;
  regressor: InferenceSession;
}

let modelsPromise: Promise<Models> | null = null;

function loadModels(): Promise<Models> {
  modelsPromise ??= (async () => {
    const ort = await import('onnxruntime-web/wasm');
    ort.env.wasm.wasmPaths = ORT_WASM_PATH;
    // Multi-thread butuh header COOP/COEP; satu thread cukup untuk model sekecil ini
    ort.env.wasm.numThreads = 1;
    const [classifier, regressor] = await Promise.all([
      ort.InferenceSession.create(`${MODEL_BASE_PATH}/klasifikasi.onnx`),
      ort.InferenceSession.create(`${MODEL_BASE_PATH}/prediksi.onnx`),
    ]);
    return { ort, classifier, regressor };
  })().catch((error) => {
    modelsPromise = null;
    throw error;
  });
  return modelsPromise;
}

/** [mean, std, max, min] dari 10 reading terakhir — urutan sesuai FEATURE_COLS model. */
export function bearingFeatures(values: number[]): [number, number, number, number] {
  const window = values.slice(-FEATURE_WINDOW);
  const mean = window.reduce((sum, v) => sum + v, 0) / window.length;
  const variance = window.reduce((sum, v) => sum + (v - mean) ** 2, 0) / window.length;
  return [mean, Math.sqrt(variance), Math.max(...window), Math.min(...window)];
}

function confidenceLevel(probability: number): string {
  if (probability > 0.8 || probability < 0.2) return 'High';
  if (probability > 0.6 || probability < 0.4) return 'Medium';
  return 'Low';
}

function failureStatus(minutes: number): string {
  if (minutes < 60) return 'Critical';
  if (minutes < FAILURE_THRESHOLD_MINUTES) return 'Warning';
  return 'Normal';
}

export async function runPrediction(
  sensorData: SensorReading | null,
  readings: VibrationReading[]
): Promise<PredictionResult> {
  const healthScore = calculateHealthScore(sensorData ?? {});
  const result: PredictionResult = {
    healthScore,
    mlPrediction: null,
    mlError: null,
    timestamp: new Date().toISOString(),
  };

  if (readings.length === 0) {
    result.mlError = 'No vibration data available for ML prediction yet';
    return result;
  }

  try {
    const { ort, classifier, regressor } = await loadModels();
    const features = bearingFeatures(readings.map((r) => r.vibration_rms));
    const input = new ort.Tensor('float32', Float32Array.from(features), [1, features.length]);

    const [clfOut, regOut] = await Promise.all([
      classifier.run({ input }),
      regressor.run({ input }),
    ]);

    const failureProbability = Number(clfOut.probabilities.data[1]);
    const minutesToFailure = Math.max(0, Number(regOut.variable.data[0]));

    result.mlPrediction = {
      classification: {
        willFailSoon: Number(clfOut.label.data[0]) === 1,
        failureProbability: Number(failureProbability.toFixed(4)),
        confidence: confidenceLevel(failureProbability),
        thresholdMinutes: FAILURE_THRESHOLD_MINUTES,
      },
      regression: {
        minutesToFailure: Number(minutesToFailure.toFixed(2)),
        hoursToFailure: Number((minutesToFailure / 60).toFixed(2)),
        status: failureStatus(minutesToFailure),
      },
      readingsUsed: Math.min(readings.length, FEATURE_WINDOW),
    };
  } catch (error) {
    console.error('ML inference error:', error);
    result.mlError = error instanceof Error ? error.message : 'Failed to run the ML model';
  }

  return result;
}
