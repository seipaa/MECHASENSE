'use client';

import { useTelemetry } from '@/components/TelemetryProvider';
import type { DataMode } from '@/lib/telemetry/types';

export const DATA_MODES: { value: DataMode; label: string; description: string }[] = [
  { value: 'auto', label: 'Auto', description: 'Use ESP data when available, fall back to simulation when the ESP is offline' },
  { value: 'live', label: 'Live', description: 'Only live data from the ESP via MQTT' },
  { value: 'simulation', label: 'Simulation', description: 'Synthetic data, no device required' },
];

export function DataModeSwitch() {
  const { mode, setMode } = useTelemetry();

  return (
    <div className="flex items-center rounded-full bg-secondary p-0.5" role="radiogroup" aria-label="Data source">
      {DATA_MODES.map((m) => (
        <button
          key={m.value}
          type="button"
          role="radio"
          aria-checked={mode === m.value}
          title={m.description}
          onClick={() => setMode(m.value)}
          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
            mode === m.value ? 'bg-white text-primary' : 'text-lightgray hover:text-white'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

export function useDataSourceStatus(): { dot: string; label: string } {
  const { source, deviceOnline, mode, brokerStatus, ready } = useTelemetry();

  if (!ready) return { dot: 'bg-gray-400', label: 'Loading…' };
  if (source === 'live' && deviceOnline) return { dot: 'bg-status-normal animate-pulse', label: 'LIVE · ESP Online' };
  if (source === 'simulation' || mode === 'simulation') return { dot: 'bg-status-warning animate-pulse', label: 'SIMULATION' };
  if (brokerStatus !== 'connected') return { dot: 'bg-gray-400', label: 'Broker disconnected' };
  if (source === 'live') return { dot: 'bg-gray-400', label: 'ESP Offline' };
  return { dot: 'bg-gray-400', label: 'Waiting for ESP' };
}

export function DataSourceBadge() {
  const { dot, label } = useDataSourceStatus();

  return (
    <div className="flex items-center gap-2 px-3 py-1 bg-secondary rounded-full">
      <div className={`status-dot ${dot}`}></div>
      <span className="text-xs text-white font-medium whitespace-nowrap">{label}</span>
    </div>
  );
}
