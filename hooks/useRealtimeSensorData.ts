"use client";

import { useMemo } from "react";
import { useTelemetry } from "@/components/TelemetryProvider";
import { MOTOR_INFO } from "@/lib/telemetry/config";
import type { DataSource, SensorReading } from "@/lib/telemetry/types";

const SPARKLINE_POINTS = 30;

interface RealtimeData {
  motor: typeof MOTOR_INFO;
  latestReading: SensorReading | null;
  recentReadings: SensorReading[];
  source: DataSource | null;
  timestamp: string;
  operatingHoursToday: number;
  dailyEnergyKwh: number;
}

/**
 * Data sensor real-time untuk dashboard.
 * Sumber data (MQTT langsung / simulasi) diatur oleh <TelemetryProvider>.
 */
export function useRealtimeSensorData() {
  const telemetry = useTelemetry();

  const data = useMemo<RealtimeData>(
    () => ({
      motor: MOTOR_INFO,
      latestReading: telemetry.latest,
      recentReadings: telemetry.history.slice(-SPARKLINE_POINTS),
      source: telemetry.source,
      timestamp: new Date(telemetry.latest?.timestamp ?? Date.now()).toISOString(),
      operatingHoursToday: telemetry.operatingHoursToday,
      dailyEnergyKwh: telemetry.dailyEnergyKwh,
    }),
    [telemetry.latest, telemetry.history, telemetry.source, telemetry.operatingHoursToday, telemetry.dailyEnergyKwh]
  );

  return {
    data,
    isLoading: !telemetry.ready,
    isConnected: telemetry.deviceOnline,
  };
}
