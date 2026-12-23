/**
 * Telemetry types shared by the MQTT client, the simulator and the UI.
 */

export type DataMode = 'auto' | 'live' | 'simulation';
export type DataSource = 'live' | 'simulation';

export type BrokerStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'offline'
  | 'error';

/**
 * Payload JSON yang dipublish ESP32 (nama field sama dengan versi Firebase lama).
 * `timestamp` boleh detik (Unix) atau milidetik.
 */
export interface RawTelemetry {
  voltage?: number;
  current?: number;
  power?: number;
  energy?: number;
  frequency?: number;
  pf?: number;
  apparent_power?: number;
  load_index?: number;
  current_freq_ratio?: number;

  motor_temp?: number;
  ambient_temp?: number;
  bearing_temp?: number;
  delta_temp?: number;
  temp_gradient?: number;
  bearing_motor_temp_diff?: number;
  bearing_motor_diff?: number;
  hotspot?: boolean | string;

  dust?: number;
  soiling_loss?: number;

  vibration_rms_mm_s?: number;
  vibration_peak_g?: number;
  crest_factor?: number;
  fault_frequency?: number;
  faultFrequency?: number;
  unbalance?: number;
  bearing_health?: number;
  health_index?: number;

  timestamp?: number | string;
}

export interface SensorReading {
  /** Epoch milliseconds */
  timestamp: number;
  source: DataSource;

  // Electrical
  gridVoltage?: number;
  motorCurrent?: number;
  power?: number;
  powerFactor?: number;
  gridFrequency?: number;
  dailyEnergyKwh?: number;
  apparentPower?: number;
  loadIndex?: number;
  currentFreqRatio?: number;

  // Mechanical
  vibrationRms?: number;
  vibrationPeakG?: number;
  crestFactor?: number;
  faultFrequency?: number;
  rotorUnbalanceScore?: number;
  bearingHealthScore?: number;

  // Thermal
  motorSurfaceTemp?: number;
  ambientTemp?: number;
  bearingTemp?: number;
  deltaTemp?: number;
  tempGradient?: number;
  bearingMotorTempDiff?: number;
  hotspot?: boolean;

  // Environmental
  dustDensity?: number;
  soilingLossPercent?: number;

  // Health
  healthIndex?: number;
}

export interface TelemetryConfig {
  /** WebSocket URL broker, wajib wss:// saat web di-hosting via HTTPS */
  brokerUrl: string;
  username: string;
  password: string;
  /** Prefix topic, mis. "mechasense/motor_1" → telemetry di "<prefix>/telemetry" */
  topicBase: string;
}
