'use client';

import { useEffect, useState } from 'react';
import { useTelemetry } from '@/components/TelemetryProvider';
import { DATA_MODES, DataModeSwitch } from '@/components/DataModeSwitch';
import { DEFAULT_CONFIG, statusTopic, telemetryTopic } from '@/lib/telemetry/config';
import type { TelemetryConfig } from '@/lib/telemetry/types';

const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary';

const BROKER_STATUS_LABEL: Record<string, { text: string; dot: string }> = {
  idle: { text: 'Inactive (simulation mode)', dot: 'bg-gray-400' },
  connecting: { text: 'Connecting…', dot: 'bg-status-warning animate-pulse' },
  connected: { text: 'Connected', dot: 'bg-status-normal animate-pulse' },
  reconnecting: { text: 'Reconnecting…', dot: 'bg-status-warning animate-pulse' },
  offline: { text: 'Offline', dot: 'bg-gray-400' },
  error: { text: 'Error', dot: 'bg-status-critical' },
};

const PAYLOAD_EXAMPLE = `{
  "voltage": 220.4, "current": 2.61, "power": 495.2,
  "energy": 12.345, "frequency": 50.0, "pf": 0.86,
  "motor_temp": 34.2, "ambient_temp": 29.1, "bearing_temp": 32.6,
  "dust": 45.3, "soiling_loss": 15.1,
  "vibration_rms_mm_s": 2.15, "vibration_peak_g": 0.08,
  "crest_factor": 3.1, "unbalance": 35.8, "bearing_health": 64.2,
  "timestamp": 1766450000
}`;

export default function SettingsPage() {
  const { config, updateConfig, brokerStatus, brokerError, deviceOnline, ready } = useTelemetry();
  const [form, setForm] = useState<TelemetryConfig>(config);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm(config);
  }, [config]);

  const set = (key: keyof TelemetryConfig) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setSaved(false);
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleSave = () => {
    updateConfig({
      ...form,
      brokerUrl: form.brokerUrl.trim(),
      topicBase: form.topicBase.trim().replace(/\/+$/, ''),
    });
    setSaved(true);
  };

  const handleReset = () => {
    updateConfig(null);
    setForm(DEFAULT_CONFIG);
    setSaved(true);
  };

  const status = BROKER_STATUS_LABEL[brokerStatus] ?? BROKER_STATUS_LABEL.idle;

  return (
    <div className="min-h-screen bg-lightgray">
      <div className="container mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-800">Settings</h1>
          <p className="text-gray-600 mt-1">
            Data source & MQTT connection. Saved in this browser, no redeploy needed.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Data source */}
            <div className="card">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Data Source</h2>
              <div className="bg-primary rounded-lg p-3 inline-block mb-3">
                <DataModeSwitch />
              </div>
              <ul className="text-sm text-gray-600 space-y-1 list-disc pl-5">
                {DATA_MODES.map((m) => (
                  <li key={m.value}><strong>{m.label}</strong>: {m.description}.</li>
                ))}
              </ul>
            </div>

            {/* MQTT */}
            <div className="card">
              <h2 className="text-xl font-semibold text-gray-800 mb-4">MQTT Connection (WebSocket)</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Broker URL</label>
                  <input type="text" value={form.brokerUrl} onChange={set('brokerUrl')} className={inputClass} placeholder="wss://broker.emqx.io:8084/mqtt" />
                  <p className="text-xs text-gray-500 mt-1">
                    <code>wss://</code> is required when the site is served over HTTPS (Cloudflare). The ESP still connects to the same broker over TCP (port 1883/8883).
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Username (optional)</label>
                    <input type="text" value={form.username} onChange={set('username')} className={inputClass} autoComplete="off" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Password (optional)</label>
                    <input type="password" value={form.password} onChange={set('password')} className={inputClass} autoComplete="new-password" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Topic Base</label>
                  <input type="text" value={form.topicBase} onChange={set('topicBase')} className={inputClass} placeholder="mechasense/motor_1" />
                  <p className="text-xs text-gray-500 mt-1">
                    Telemetry: <code>{telemetryTopic(form)}</code> · Status: <code>{statusTopic(form)}</code>
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleSave} className="btn-primary">Save & Reconnect</button>
              <button type="button" onClick={handleReset} className="btn-secondary">Reset to Default</button>
              {saved && <span className="self-center text-sm text-status-normal">Saved.</span>}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-800 mb-3">Connection Status</h3>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <div className={`status-dot ${status.dot}`}></div>
                  <span className="text-gray-700">Broker: {ready ? status.text : '…'}</span>
                </div>
                {brokerError && <p className="text-xs text-status-critical break-words">{brokerError}</p>}
                <div className="flex items-center gap-2">
                  <div className={`status-dot ${deviceOnline ? 'bg-status-normal animate-pulse' : 'bg-gray-400'}`}></div>
                  <span className="text-gray-700">ESP: {deviceOnline ? 'Online' : 'Offline'}</span>
                </div>
              </div>
            </div>

            <div className="card">
              <h3 className="text-lg font-semibold text-gray-800 mb-3">ESP Payload Format</h3>
              <p className="text-sm text-gray-600 mb-2">
                Publish JSON to <code className="text-xs break-all">{telemetryTopic(config)}</code>. <code>timestamp</code> may be in seconds or milliseconds.
              </p>
              <pre className="text-xs bg-gray-100 rounded p-2 overflow-x-auto">{PAYLOAD_EXAMPLE}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
