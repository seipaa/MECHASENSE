"use client";

import { useMemo, useState } from 'react';
import { formatDate } from '@/lib/utils';
import { useTelemetry } from '@/components/TelemetryProvider';
import { runPrediction as runMlPrediction, type PredictionResult, type VibrationReading } from '@/lib/mlPrediction';
import { symptoms } from "@/lib/expert-system/symptoms";
import { rules } from "@/lib/expert-system/rules";
import { fuzzyLevelToValue } from "@/lib/expert-system/fuzzyMembership";

/* =======================
   TYPES
======================= */
type UserAnswer = "No" | "Sometimes" | "Yes";

interface DiagnosisResult {
  id: string;
  level: "A" | "B" | "C";
  damage: string;
  solution: string;
  cfRule: number;
}

const ML_WINDOW = 50;

const ML_ENGINE_INFO = [
  {
    label: 'Classification model',
    value: 'Random Forest Classifier (300 trees, max depth 8, balanced class weight). Predicts whether the bearing fails within 300 minutes.',
  },
  {
    label: 'Regression model',
    value: 'Random Forest Regressor (300 trees, max depth 10). Estimates the remaining minutes before bearing failure.',
  },
  {
    label: 'Input features',
    value: 'Mean, standard deviation, max and min of the last 10 vibration RMS readings, preprocessed with SimpleImputer + StandardScaler.',
  },
  {
    label: 'Inference engine',
    value: 'Trained with scikit-learn 1.7, exported to ONNX, executed in the browser by ONNX Runtime Web (WebAssembly). No server required.',
  },
  {
    label: 'Health score',
    value: 'Rule-based formula (not ML): starts at 100 and subtracts a penalty for every sensor parameter in warning or critical range.',
  },
];

const EXPERT_ENGINE_INFO = [
  {
    label: 'Method',
    value: 'Rule-based expert system (forward chaining) with Certainty Factor (CF).',
  },
  {
    label: 'Knowledge base',
    value: '10 symptoms and 10 IF-THEN rules (symptom → damage & solution), each symptom weighted by an expert CF of 0.6–1.0.',
  },
  {
    label: 'Fuzzy user input',
    value: 'No = 0, Sometimes = 0.5, Yes = 1. CF of a symptom = user value × expert CF; a rule fires with the highest CF among its symptoms (OR → MAX).',
  },
  {
    label: 'Severity conclusion',
    value: 'Fired rules are scored Minor (A) = 40, Moderate (B) = 70, Severe (C) = 100 and averaged into the final severity percentage.',
  },
  {
    label: 'Engine',
    value: 'Pure TypeScript running in the browser (lib/expert-system). No server required.',
  },
];

function EngineInfo({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm">
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
          <dd className="text-gray-700 mt-0.5">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* =======================
   LEVEL SCORE
======================= */
const levelScore: Record<"A" | "B" | "C", number> = {
  A: 40,
  B: 70,
  C: 100,
};

export default function AICenterPage() {
  /* ===== ML PREDICTION STATE ===== */
  const [predictionResult, setPredictionResult] = useState<PredictionResult | null>(null);
  const [isLoadingPrediction, setIsLoadingPrediction] = useState(false);
  const { history, latest, source } = useTelemetry();

  const vibrationHistory = useMemo<VibrationReading[]>(
    () =>
      history
        .filter((r) => typeof r.vibrationRms === 'number')
        .slice(-ML_WINDOW)
        .map((r) => ({ vibration_rms: r.vibrationRms as number, timestamp: r.timestamp })),
    [history]
  );
  
  /* ===== EXPERT SYSTEM STATE ===== */
  const [answers, setAnswers] = useState<Record<number, UserAnswer>>({});
  const [results, setResults] = useState<DiagnosisResult[]>([]);
  const [conclusion, setConclusion] = useState<{
    percent: number;
    label: string;
  } | null>(null);
  
  /* =======================
     ML PREDICTION
  ======================= */
  const runPrediction = async () => {
    setIsLoadingPrediction(true);
    try {
      setPredictionResult(await runMlPrediction(latest, vibrationHistory));
    } catch (error) {
      console.error('Error running prediction:', error);
    } finally {
      setIsLoadingPrediction(false);
    }
  };

  /* =======================
     EXPERT SYSTEM - UI HELPERS
  ======================= */
  const getLevelLabel = (level: "A" | "B" | "C") =>
    level === "A" ? "Minor" : level === "B" ? "Moderate" : "Severe";

  const getLevelColor = (level: "A" | "B" | "C") =>
    level === "A"
      ? "bg-green-100 text-green-800"
      : level === "B"
      ? "bg-yellow-100 text-yellow-800"
      : "bg-red-100 text-red-800";

  /* =======================
     EXPERT SYSTEM - DIAGNOSIS
  ======================= */
  const runDiagnosis = () => {
    const output: DiagnosisResult[] = [];

    rules.forEach((rule) => {
      const cfValues: number[] = [];

      rule.symptoms.forEach((sid) => {
        const userAnswer = answers[sid];
        const expertCF = symptoms.find((s) => s.id === sid)?.cfExpert;

        if (userAnswer && expertCF !== undefined) {
          const userCF = fuzzyLevelToValue(userAnswer);
          cfValues.push(userCF * expertCF);
        }
      });

      if (cfValues.length === 0) return;

      const cfRule =
        rule.operator === "OR"
          ? Math.max(...cfValues)
          : Math.min(...cfValues);

      if (cfRule > 0) {
        output.push({
          id: rule.id,
          level: rule.level,
          damage: rule.damage,
          solution: rule.solution,
          cfRule: Number(cfRule.toFixed(2)),
        });
      }
    });

    setResults(output);
    calculateConclusion(output);
  };
  
  /* =======================
     ML PREDICTION - UI HELPERS  
  ======================= */
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Healthy':
      case 'Normal':
        return 'text-status-normal';
      case 'At Risk':
      case 'Warning':
        return 'text-status-warning';
      case 'Critical':
        return 'text-status-critical';
      default:
        return 'text-gray-500';
    }
  };
  
  const getStatusBgColor = (status: string) => {
    switch (status) {
      case 'Healthy':
      case 'Normal':
        return 'bg-status-normal';
      case 'At Risk':
      case 'Warning':
        return 'bg-status-warning';
      case 'Critical':
        return 'bg-status-critical';
      default:
        return 'bg-gray-500';
    }
  };

  /* =======================
     EXPERT SYSTEM - CONCLUSION
  ======================= */
  const calculateConclusion = (data: DiagnosisResult[]) => {
    if (data.length === 0) {
      setConclusion(null);
      return;
    }

    const totalScore = data.reduce(
      (sum, r) => sum + levelScore[r.level],
      0
    );

    const percent = (totalScore / (data.length * 100)) * 100;

    let label: string;

    if (percent <= 40) {
      label = "Minor";
    } else if (percent <= 70) {
      label = "Moderate";
    } else {
      label = "Severe";
    }

    setConclusion({
      percent: Number(percent.toFixed(1)),
      label,
    });
  };
  
  /* =======================
     UI
  ======================= */
  return (
    <div className="min-h-screen bg-lightgray">
      <div className="container mx-auto px-4 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-800">AI Center</h1>
          <p className="text-gray-600 mt-1">Bearing Failure Prediction & Motor Health Analysis</p>
          
          <div className="mt-2 flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${vibrationHistory.length > 0 ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`}></div>
            <span className="text-sm text-gray-600">
              {vibrationHistory.length} vibration readings collected
              {source && ` (${source === 'simulation' ? 'simulated data' : 'live data'})`}
            </span>
          </div>
        </div>
        
        {/* ===== BEARING FAILURE PREDICTION (ML) ===== */}
        <div className="card mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-xl font-semibold text-gray-800">Bearing Failure Prediction</h2>
              <p className="text-sm text-gray-600 mt-1">ML model for bearing failure prediction & formula-based health score</p>
            </div>
            <button
              onClick={runPrediction}
              disabled={isLoadingPrediction}
              className="btn-primary shrink-0 w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoadingPrediction ? 'Analyzing...' : 'Run Analysis'}
            </button>
          </div>

          <EngineInfo items={ML_ENGINE_INFO} />
          
          {predictionResult ? (
            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Health Score Gauge */}
                <div className="bg-gray-50 p-6 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-800 mb-4">Motor Health Score</h3>
                  <div className="flex items-center gap-6">
                    <div className="relative w-32 h-32">
                      <svg className="transform -rotate-90 w-32 h-32">
                        <circle cx="64" cy="64" r="56" stroke="#e5e7eb" strokeWidth="12" fill="none" />
                        <circle
                          cx="64" cy="64" r="56"
                          stroke={
                            predictionResult.healthScore.score >= 80 ? '#10b981' :
                            predictionResult.healthScore.score >= 60 ? '#f59e0b' : '#ef4444'
                          }
                          strokeWidth="12" fill="none"
                          strokeDasharray={`${predictionResult.healthScore.score * 3.52} 352`}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className={`text-3xl font-bold ${getStatusColor(predictionResult.healthScore.category)}`}>
                          {predictionResult.healthScore.score}
                        </span>
                        <span className="text-xs text-gray-600">/ 100</span>
                      </div>
                    </div>
                    
                    <div>
                      <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full ${getStatusBgColor(predictionResult.healthScore.category)} text-white font-semibold mb-3`}>
                        {predictionResult.healthScore.category}
                      </div>
                      <p className="text-sm text-gray-600">Formula-based calculation</p>
                      <p className="text-xs text-gray-500 mt-1">
                        Analyzed at: {formatDate(predictionResult.timestamp)}
                      </p>
                    </div>
                  </div>
                  
                  {predictionResult.healthScore.factors.length > 0 && (
                    <div className="mt-4">
                      <p className="text-sm font-medium text-gray-700 mb-2">Contributing factors:</p>
                      <div className="space-y-2">
                        {predictionResult.healthScore.factors.slice(0, 5).map((factor, idx) => (
                          <div key={idx} className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">{factor.parameter}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-gray-800">{factor.value.toFixed(2)}</span>
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                factor.status === 'critical' ? 'bg-red-100 text-red-700' :
                                factor.status === 'warning' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-green-100 text-green-700'
                              }`}>
                                -{factor.penalty}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                
                {/* ML Prediction Results */}
                <div className="bg-gray-50 p-6 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-800 mb-4">ML Bearing Analysis</h3>
                  
                  {predictionResult.mlPrediction ? (
                    <div className="space-y-4">
                      <div className="bg-white p-4 rounded-lg border border-gray-200">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-gray-700">Will Fail Soon?</span>
                          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
                            predictionResult.mlPrediction.classification.willFailSoon
                              ? 'bg-red-100 text-red-700'
                              : 'bg-green-100 text-green-700'
                          }`}>
                            {predictionResult.mlPrediction.classification.willFailSoon ? 'YES' : 'NO'}
                          </span>
                        </div>
                        
                        <div className="mt-3">
                          <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                            <span>Failure Probability</span>
                            <span>{(predictionResult.mlPrediction.classification.failureProbability * 100).toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full transition-all ${
                                predictionResult.mlPrediction.classification.failureProbability > 0.7 ? 'bg-red-500' :
                                predictionResult.mlPrediction.classification.failureProbability > 0.4 ? 'bg-yellow-500' : 'bg-green-500'
                              }`}
                              style={{ width: `${predictionResult.mlPrediction.classification.failureProbability * 100}%` }}
                            ></div>
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-xs text-gray-500">
                              Confidence: {predictionResult.mlPrediction.classification.confidence}
                            </span>
                            <span className="text-xs text-gray-500">
                              Threshold: {predictionResult.mlPrediction.classification.thresholdMinutes} min
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="bg-white p-4 rounded-lg border border-gray-200">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-gray-700">Time to Failure</span>
                          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${getStatusBgColor(predictionResult.mlPrediction.regression.status)} text-white`}>
                            {predictionResult.mlPrediction.regression.status}
                          </span>
                        </div>
                        
                        <div className="text-center py-4">
                          <span className={`text-4xl font-bold ${getStatusColor(predictionResult.mlPrediction.regression.status)}`}>
                            {predictionResult.mlPrediction.regression.hoursToFailure.toFixed(1)}
                          </span>
                          <span className="text-lg text-gray-600 ml-1">hours</span>
                          <p className="text-sm text-gray-500 mt-1">
                            ({predictionResult.mlPrediction.regression.minutesToFailure.toFixed(0)} minutes)
                          </p>
                        </div>
                        
                        <p className="text-xs text-gray-500 text-center">
                          Based on {predictionResult.mlPrediction.readingsUsed} vibration readings
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
                      <p className="text-sm font-medium text-yellow-800">ML prediction unavailable</p>
                      <p className="text-sm text-yellow-700 mt-1">
                        {predictionResult.mlError || 'Failed to run the ML model'}
                      </p>
                      <p className="text-xs text-yellow-600 mt-2">
                        The health score is still calculated without the ML model.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              <p className="mb-2">Click &quot;Run Analysis&quot; to analyze motor health and bearing condition</p>
              <p className="text-sm text-gray-400">
                {vibrationHistory.length > 0 
                  ? `${vibrationHistory.length} vibration readings ready for analysis`
                  : 'Collecting vibration data from sensors...'}
              </p>
            </div>
          )}
        </div>
        
        {/* ===== EXPERT SYSTEM DIAGNOSIS ===== */}
        <div className="card mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-semibold text-gray-800">Expert System Motor Diagnosis</h2>
              <p className="text-sm text-gray-600 mt-1">Rule engine-based analysis for motor problem diagnosis</p>
            </div>
          </div>

          <div className="mb-6">
            <EngineInfo items={EXPERT_ENGINE_INFO} />
          </div>
          
          {/* Symptom Questions */}
          <div className="space-y-4">
            {symptoms.map((symptom) => (
              <div
                key={symptom.id}
                className="p-4 border rounded bg-gray-50"
              >
                <p className="font-medium mb-2">
                  {symptom.question}
                </p>

                <div className="flex gap-4">
                  {(["No", "Sometimes", "Yes"] as UserAnswer[]).map(
                    (option) => (
                      <label
                        key={option}
                        className="flex items-center gap-1 cursor-pointer"
                      >
                        <input
                          type="radio"
                          name={`symptom-${symptom.id}`}
                          checked={answers[symptom.id] === option}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [symptom.id]: option,
                            }))
                          }
                          className="w-4 h-4 text-primary"
                        />
                        {option}
                      </label>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={runDiagnosis}
            className="btn-secondary w-full mt-6"
          >
            Run Diagnosis
          </button>

          {/* ===== DIAGNOSIS RESULTS ===== */}
          {results.length > 0 && (
            <div className="mt-6 space-y-4">
              <h3 className="text-xl font-bold text-gray-800">
                Diagnosis Results
              </h3>

              {results.map((r) => (
                <div key={r.id} className="p-4 border rounded bg-white">
                  <span
                    className={`px-3 py-1 rounded text-sm font-medium ${getLevelColor(
                      r.level
                    )}`}
                  >
                    {getLevelLabel(r.level)}
                  </span>

                  <p className="mt-2 font-medium text-gray-800">{r.damage}</p>
                  <p className="text-sm text-gray-600">
                    {r.solution}
                  </p>

                  <p className="text-sm font-semibold mt-2 text-primary">
                    CF Rule: {r.cfRule} / 1
                  </p>
                </div>
              ))}

              {conclusion && (
                <div className="mt-6 p-4 border rounded bg-blue-50">
                  <h4 className="font-bold text-lg mb-1 text-gray-800">
                    Final Conclusion
                  </h4>

                  <p className="text-md mt-1 text-gray-700">
                    <strong>{conclusion.label}</strong> with severity score{" "}
                    <strong>{conclusion.percent}%</strong>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
