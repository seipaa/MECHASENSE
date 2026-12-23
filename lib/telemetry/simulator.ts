import type { RawTelemetry } from './types';

const FAULT_CYCLE_S = 180;
const FAULT_DURATION_S = 45;

const noise = (amplitude: number) => (Math.random() * 2 - 1) * amplitude;
const round = (value: number, decimals = 2) => Number(value.toFixed(decimals));

/**
 * Generator data sensor sintetis dengan format payload yang sama persis dengan ESP32.
 * Kondisi normal dengan drift halus, plus episode gangguan bearing berkala
 * (getaran & suhu naik) supaya alert, health score, dan AI Center ikut teruji.
 */
export class TelemetrySimulator {
  private readonly startedAt = Date.now();
  private lastTickAt = Date.now();
  private energyKwh = 12 + Math.random() * 3;

  next(now = Date.now()): RawTelemetry {
    const t = (now - this.startedAt) / 1000;
    const dtHours = Math.max(0, now - this.lastTickAt) / 3_600_000;
    this.lastTickAt = now;

    // 0 → 1 → 0 selama episode gangguan (bentuk sinus)
    const cyclePos = t % FAULT_CYCLE_S;
    const faultStart = FAULT_CYCLE_S - FAULT_DURATION_S;
    const fault = cyclePos > faultStart ? Math.sin(((cyclePos - faultStart) / FAULT_DURATION_S) * Math.PI) : 0;

    const voltage = 220 + 3 * Math.sin(t / 90) + noise(1.2);
    const current = 2.6 + 0.15 * Math.sin(t / 45) + 0.6 * fault + noise(0.05);
    const pf = Math.min(0.99, 0.86 - 0.06 * fault + noise(0.01));
    const frequency = 50 + noise(0.05);
    const apparentPower = voltage * current;
    const power = apparentPower * pf;
    this.energyKwh += (power / 1000) * dtHours;

    const ambientTemp = 29 + 0.5 * Math.sin(t / 600) + noise(0.1);
    const motorTemp = ambientTemp + 5 + Math.sin(t / 300) + 9 * fault + noise(0.2);
    const bearingTemp = ambientTemp + 3.5 + 11 * fault + noise(0.2);
    const tempGradient = motorTemp - ambientTemp;

    const dust = Math.max(0, 45 + 10 * Math.sin(t / 200) + noise(4));

    const vibrationRms = Math.max(0.3, 2.1 + 0.2 * Math.sin(t / 30) + 3.2 * fault + noise(0.15));
    const crestFactor = 3 + 2.2 * fault + noise(0.2);
    const unbalance = Math.min((vibrationRms / 6) * 100, 100);

    return {
      voltage: round(voltage, 1),
      current: round(current),
      power: round(power, 1),
      energy: round(this.energyKwh, 3),
      frequency: round(frequency),
      pf: round(pf),
      apparent_power: round(apparentPower, 1),
      load_index: round(power / apparentPower),
      current_freq_ratio: round(current / frequency, 4),

      motor_temp: round(motorTemp),
      ambient_temp: round(ambientTemp),
      bearing_temp: round(bearingTemp),
      delta_temp: round(bearingTemp - ambientTemp),
      temp_gradient: round(tempGradient),
      bearing_motor_temp_diff: round(bearingTemp - motorTemp),
      hotspot: tempGradient > 15,

      dust: round(dust, 1),
      soiling_loss: round(Math.min((dust / 300) * 100, 100), 1),

      vibration_rms_mm_s: round(vibrationRms),
      vibration_peak_g: round(Math.max(0, 0.08 + 0.4 * fault + noise(0.01)), 4),
      crest_factor: round(crestFactor),
      fault_frequency: round(fault > 0.2 ? 162 + noise(3) : 49.5 + noise(0.5), 1),
      unbalance: round(unbalance, 1),
      bearing_health: round(100 - unbalance, 1),

      timestamp: now,
    };
  }
}
