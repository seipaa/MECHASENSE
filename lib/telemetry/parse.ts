import { calculateHealthScore } from '@/lib/calculateHealthScore';
import type { DataSource, RawTelemetry, SensorReading } from './types';

// 2020-01-01: timestamp di bawah ini berarti ESP belum sinkron NTP
const MIN_VALID_TS_MS = 1_577_836_800_000;

/**
 * Normalisasi timestamp ESP ke epoch milidetik.
 * ESP mengirim `time(nullptr)` (detik); return null bila tidak valid.
 */
export function normalizeTimestamp(ts: unknown): number | null {
  let value: number;
  if (typeof ts === 'number') value = ts;
  else if (typeof ts === 'string' && ts.trim() !== '') {
    value = /^\d+(\.\d+)?$/.test(ts) ? Number(ts) : new Date(ts).getTime();
  } else return null;

  if (!Number.isFinite(value)) return null;
  if (value < 1e11) value *= 1000;
  return value >= MIN_VALID_TS_MS ? value : null;
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

export function toSensorReading(raw: RawTelemetry, timestamp: number, source: DataSource): SensorReading {
  const reading: SensorReading = {
    timestamp,
    source,

    gridVoltage: num(raw.voltage),
    motorCurrent: num(raw.current),
    power: num(raw.power),
    powerFactor: num(raw.pf),
    gridFrequency: num(raw.frequency),
    dailyEnergyKwh: num(raw.energy),
    apparentPower: num(raw.apparent_power),
    loadIndex: num(raw.load_index),
    currentFreqRatio: num(raw.current_freq_ratio),

    vibrationRms: num(raw.vibration_rms_mm_s),
    vibrationPeakG: num(raw.vibration_peak_g),
    crestFactor: num(raw.crest_factor),
    faultFrequency: num(raw.fault_frequency ?? raw.faultFrequency),
    rotorUnbalanceScore: num(raw.unbalance),
    bearingHealthScore: num(raw.bearing_health),

    motorSurfaceTemp: num(raw.motor_temp),
    ambientTemp: num(raw.ambient_temp),
    bearingTemp: num(raw.bearing_temp),
    deltaTemp: num(raw.delta_temp),
    tempGradient: num(raw.temp_gradient),
    bearingMotorTempDiff: num(raw.bearing_motor_temp_diff ?? raw.bearing_motor_diff),
    hotspot: raw.hotspot === true || raw.hotspot === 'true',

    dustDensity: num(raw.dust),
    soilingLossPercent: num(raw.soiling_loss),
  };

  reading.healthIndex = calculateHealthScore(reading).score;
  return reading;
}

export function parseTelemetryPayload(payload: string): RawTelemetry | null {
  try {
    const parsed = JSON.parse(payload);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as RawTelemetry) : null;
  } catch {
    return null;
  }
}
