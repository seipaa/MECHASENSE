import type { DataMode, TelemetryConfig } from './types';

const CONFIG_STORAGE_KEY = 'mechasense.telemetry.config';
const MODE_STORAGE_KEY = 'mechasense.telemetry.mode';

/** Data dianggap "live" bila pesan terakhir dari ESP lebih baru dari ini. */
export const LIVE_STALE_MS = 20_000;
/** Interval data simulasi (sama dengan interval kirim ESP). */
export const SIMULATION_INTERVAL_MS = 2_000;
/** Maks. jumlah reading yang disimpan di memori (~1 jam pada interval 2 detik). */
export const MAX_HISTORY = 1_800;

export const MOTOR_INFO = {
  id: process.env.NEXT_PUBLIC_MOTOR_ID || 'motor_1',
  name: process.env.NEXT_PUBLIC_MOTOR_NAME || 'Single-Phase Induction Motor',
  location: process.env.NEXT_PUBLIC_MOTOR_LOCATION || 'Mechatronics Lab',
  ratedPower: Number(process.env.NEXT_PUBLIC_MOTOR_RATED_POWER || 0.75),
};

export const DEFAULT_CONFIG: TelemetryConfig = {
  brokerUrl: process.env.NEXT_PUBLIC_MQTT_URL || 'wss://broker.emqx.io:8084/mqtt',
  username: process.env.NEXT_PUBLIC_MQTT_USERNAME || '',
  password: process.env.NEXT_PUBLIC_MQTT_PASSWORD || '',
  topicBase: process.env.NEXT_PUBLIC_MQTT_TOPIC_BASE || `mechasense/${MOTOR_INFO.id}`,
};

const envMode = process.env.NEXT_PUBLIC_DEFAULT_DATA_MODE;
export const DEFAULT_MODE: DataMode =
  envMode === 'live' || envMode === 'simulation' || envMode === 'auto' ? envMode : 'auto';

export function telemetryTopic(config: TelemetryConfig) {
  return `${config.topicBase.replace(/\/+$/, '')}/telemetry`;
}

export function statusTopic(config: TelemetryConfig) {
  return `${config.topicBase.replace(/\/+$/, '')}/status`;
}

export function loadStoredConfig(): TelemetryConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  try {
    const stored = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!stored) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...(JSON.parse(stored) as Partial<TelemetryConfig>) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveStoredConfig(config: TelemetryConfig | null) {
  if (config) {
    window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } else {
    window.localStorage.removeItem(CONFIG_STORAGE_KEY);
  }
}

export function loadStoredMode(): DataMode {
  if (typeof window === 'undefined') return DEFAULT_MODE;
  const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
  return stored === 'live' || stored === 'simulation' || stored === 'auto' ? stored : DEFAULT_MODE;
}

export function saveStoredMode(mode: DataMode) {
  window.localStorage.setItem(MODE_STORAGE_KEY, mode);
}
