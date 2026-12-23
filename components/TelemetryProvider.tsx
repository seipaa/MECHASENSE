'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { connectTelemetry } from '@/lib/mqtt';
import {
  DEFAULT_CONFIG,
  DEFAULT_MODE,
  LIVE_STALE_MS,
  MAX_HISTORY,
  SIMULATION_INTERVAL_MS,
  loadStoredConfig,
  loadStoredMode,
  saveStoredConfig,
  saveStoredMode,
} from '@/lib/telemetry/config';
import { normalizeTimestamp, parseTelemetryPayload, toSensorReading } from '@/lib/telemetry/parse';
import { TelemetrySimulator } from '@/lib/telemetry/simulator';
import type {
  BrokerStatus,
  DataMode,
  DataSource,
  SensorReading,
  TelemetryConfig,
} from '@/lib/telemetry/types';

/** Di mode auto, tunggu sebentar agar pesan retained dari broker sempat masuk sebelum simulasi jalan. */
const AUTO_GRACE_MS = 4_000;
/** Selisih antar-reading di atas ini dianggap putus (tidak diintegrasikan ke energi/jam operasi). */
const MAX_GAP_MS = 60_000;

interface Snapshot {
  source: DataSource | null;
  latest: SensorReading | null;
  history: SensorReading[];
  dailyEnergyKwh: number;
  operatingHoursToday: number;
}

interface Accumulator {
  source: DataSource | null;
  history: SensorReading[];
  dayKey: string;
  energyKwh: number;
  operatingMs: number;
}

export interface TelemetryContextValue extends Snapshot {
  ready: boolean;
  mode: DataMode;
  setMode: (mode: DataMode) => void;
  config: TelemetryConfig;
  updateConfig: (config: TelemetryConfig | null) => void;
  brokerStatus: BrokerStatus;
  brokerError: string | null;
  deviceOnline: boolean;
}

const EMPTY_SNAPSHOT: Snapshot = {
  source: null,
  latest: null,
  history: [],
  dailyEnergyKwh: 0,
  operatingHoursToday: 0,
};

const TelemetryContext = createContext<TelemetryContextValue | null>(null);

const powerOf = (r: SensorReading) =>
  r.power ?? (r.gridVoltage ?? 0) * (r.motorCurrent ?? 0) * (r.powerFactor ?? 1);

const isRunning = (r: SensorReading) => (r.motorCurrent ?? 0) > 0.05 || powerOf(r) > 1;

const emptyAccumulator = (source: DataSource | null): Accumulator => ({
  source,
  history: [],
  dayKey: '',
  energyKwh: 0,
  operatingMs: 0,
});

export function TelemetryProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setModeState] = useState<DataMode>(DEFAULT_MODE);
  const [config, setConfig] = useState<TelemetryConfig>(DEFAULT_CONFIG);
  const [brokerStatus, setBrokerStatus] = useState<BrokerStatus>('idle');
  const [brokerError, setBrokerError] = useState<string | null>(null);
  const [deviceOnline, setDeviceOnline] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY_SNAPSHOT);

  const modeRef = useRef<DataMode>(mode);
  const accRef = useRef<Accumulator>(emptyAccumulator(null));
  const lastLiveAtRef = useRef<number | null>(null);
  const lastLiveReadingRef = useRef<SensorReading | null>(null);

  const isLiveFresh = useCallback(
    () => lastLiveAtRef.current !== null && Date.now() - lastLiveAtRef.current < LIVE_STALE_MS,
    []
  );

  const resetBuffers = useCallback(() => {
    accRef.current = emptyAccumulator(null);
    setSnapshot(EMPTY_SNAPSHOT);
  }, []);

  const ingest = useCallback((reading: SensorReading) => {
    if (accRef.current.source !== reading.source) {
      accRef.current = emptyAccumulator(reading.source);
    }
    const acc = accRef.current;

    const dayKey = new Date(reading.timestamp).toDateString();
    if (acc.dayKey !== dayKey) {
      acc.dayKey = dayKey;
      acc.energyKwh = 0;
      acc.operatingMs = 0;
    }

    const prev = acc.history[acc.history.length - 1];
    if (prev) {
      const dt = reading.timestamp - prev.timestamp;
      // Duplikat (mis. pesan retained terkirim ulang saat reconnect)
      if (dt <= 0) return;
      if (dt < MAX_GAP_MS) {
        acc.energyKwh += (((powerOf(prev) + powerOf(reading)) / 2) * (dt / 3_600_000)) / 1000;
        if (isRunning(reading)) acc.operatingMs += dt;
      }
    }

    acc.history.push(reading);
    if (acc.history.length > MAX_HISTORY) acc.history.splice(0, acc.history.length - MAX_HISTORY);

    setSnapshot({
      source: reading.source,
      latest: reading,
      history: acc.history.slice(),
      dailyEnergyKwh: acc.energyKwh,
      operatingHoursToday: acc.operatingMs / 3_600_000,
    });
  }, []);

  /* ===== Load preferensi dari localStorage (client only) ===== */
  useEffect(() => {
    const storedMode = loadStoredMode();
    modeRef.current = storedMode;
    setModeState(storedMode);
    setConfig(loadStoredConfig());
    setReady(true);
  }, []);

  const setMode = useCallback(
    (next: DataMode) => {
      modeRef.current = next;
      setModeState(next);
      saveStoredMode(next);
      resetBuffers();

      const cached = lastLiveReadingRef.current;
      if (cached && (next === 'live' || (next === 'auto' && isLiveFresh()))) ingest(cached);
    },
    [ingest, isLiveFresh, resetBuffers]
  );

  const updateConfig = useCallback(
    (next: TelemetryConfig | null) => {
      saveStoredConfig(next);
      setConfig(next ?? DEFAULT_CONFIG);
      lastLiveAtRef.current = null;
      lastLiveReadingRef.current = null;
      setDeviceOnline(false);
      resetBuffers();
    },
    [resetBuffers]
  );

  /* ===== Data langsung: MQTT over WebSocket ===== */
  const mqttEnabled = ready && mode !== 'simulation';

  useEffect(() => {
    if (!mqttEnabled) {
      setBrokerStatus('idle');
      setBrokerError(null);
      return;
    }

    const connection = connectTelemetry(config, {
      onStatus: (status, error) => {
        setBrokerStatus(status);
        if (status === 'connected') setBrokerError(null);
        else if (error) setBrokerError(error);
      },
      onTelemetry: (payload) => {
        const raw = parseTelemetryPayload(payload);
        if (!raw) return;

        const now = Date.now();
        const deviceTs = normalizeTimestamp(raw.timestamp);
        // ESP belum sinkron NTP → pakai waktu terima
        const timestamp = deviceTs ?? now;
        const fresh = now - timestamp < LIVE_STALE_MS;

        const reading = toSensorReading(raw, timestamp, 'live');
        lastLiveReadingRef.current = reading;
        if (fresh) {
          lastLiveAtRef.current = now;
          setDeviceOnline(true);
        }

        const currentMode = modeRef.current;
        if (currentMode === 'live' || (currentMode === 'auto' && fresh)) ingest(reading);
      },
      onDeviceStatus: (status) => {
        if (status === 'offline') {
          lastLiveAtRef.current = null;
          setDeviceOnline(false);
        }
      },
    });

    return () => connection.close();
  }, [mqttEnabled, config, ingest]);

  /* ===== Data simulasi ===== */
  const simulationEnabled = ready && mode !== 'live';

  useEffect(() => {
    if (!simulationEnabled) return;

    const simulator = new TelemetrySimulator();
    const startedAt = Date.now();

    const tick = () => {
      if (modeRef.current === 'auto' && (isLiveFresh() || Date.now() - startedAt < AUTO_GRACE_MS)) return;
      const now = Date.now();
      ingest(toSensorReading(simulator.next(now), now, 'simulation'));
    };

    if (modeRef.current === 'simulation') tick();
    const interval = setInterval(tick, SIMULATION_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [simulationEnabled, ingest, isLiveFresh]);

  /* ===== Watchdog status ESP ===== */
  useEffect(() => {
    const interval = setInterval(() => setDeviceOnline(isLiveFresh()), 1_000);
    return () => clearInterval(interval);
  }, [isLiveFresh]);

  const value = useMemo<TelemetryContextValue>(
    () => ({
      ...snapshot,
      ready,
      mode,
      setMode,
      config,
      updateConfig,
      brokerStatus,
      brokerError,
      deviceOnline,
    }),
    [snapshot, ready, mode, setMode, config, updateConfig, brokerStatus, brokerError, deviceOnline]
  );

  return <TelemetryContext.Provider value={value}>{children}</TelemetryContext.Provider>;
}

export function useTelemetry() {
  const ctx = useContext(TelemetryContext);
  if (!ctx) throw new Error('useTelemetry must be used inside <TelemetryProvider>');
  return ctx;
}
