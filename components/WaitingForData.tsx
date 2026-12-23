'use client';

import Link from 'next/link';
import { useTelemetry } from '@/components/TelemetryProvider';
import { telemetryTopic } from '@/lib/telemetry/config';

const BROKER_STATUS_LABEL: Record<string, string> = {
  idle: 'Inactive',
  connecting: 'Connecting…',
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  offline: 'Offline',
  error: 'Error',
};

/** Ditampilkan saat mode Live aktif tapi belum ada data dari ESP. */
export function WaitingForData() {
  const { config, brokerStatus, brokerError, setMode } = useTelemetry();

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="card max-w-lg w-full text-center">
        <div className="animate-pulse rounded-full h-12 w-12 bg-primary/20 mx-auto mb-4 flex items-center justify-center">
          <div className="h-4 w-4 rounded-full bg-primary"></div>
        </div>
        <h2 className="text-xl font-bold text-gray-800 mb-2">Waiting for data from the ESP…</h2>
        <p className="text-sm text-gray-600 mb-4">
          The web app is ready. It only needs the device to publish data to the MQTT broker.
        </p>

        <div className="text-left text-sm bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-1 mb-4">
          <p>
            <span className="text-gray-500">Broker:</span>{' '}
            <code className="text-xs break-all">{config.brokerUrl}</code>
          </p>
          <p>
            <span className="text-gray-500">Topic:</span>{' '}
            <code className="text-xs break-all">{telemetryTopic(config)}</code>
          </p>
          <p>
            <span className="text-gray-500">Broker status:</span>{' '}
            <span className="font-medium">{BROKER_STATUS_LABEL[brokerStatus] ?? brokerStatus}</span>
          </p>
          {brokerError && <p className="text-status-critical text-xs">{brokerError}</p>}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <button type="button" onClick={() => setMode('simulation')} className="btn-primary">
            Use Simulated Data
          </button>
          <Link href="/settings" className="btn-secondary">
            Configure MQTT
          </Link>
        </div>
      </div>
    </div>
  );
}
