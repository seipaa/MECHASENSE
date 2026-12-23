'use client';

import { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTelemetry } from '@/components/TelemetryProvider';
import { WaitingForData } from '@/components/WaitingForData';

type RangeKey = '5m' | '15m' | '30m' | '1h';

const RANGES: Record<RangeKey, { label: string; ms: number }> = {
  '5m': { label: 'Last 5 Minutes', ms: 5 * 60_000 },
  '15m': { label: 'Last 15 Minutes', ms: 15 * 60_000 },
  '30m': { label: 'Last 30 Minutes', ms: 30 * 60_000 },
  '1h': { label: 'Last 1 Hour', ms: 60 * 60_000 },
};

interface ChartPoint {
  time: string;
  gridVoltage: number;
  motorCurrent: number;
  powerConsumption: number;
  motorSurfaceTemp: number;
  bearingTemp: number;
  vibrationRms: number;
  dailyEnergyKwh: number;
}

export default function AnalyticsPage() {
  const { history, latest, source, ready } = useTelemetry();
  const [dateRange, setDateRange] = useState<RangeKey>('5m');

  const data = useMemo<ChartPoint[]>(() => {
    const since = (latest?.timestamp ?? Date.now()) - RANGES[dateRange].ms;
    return history
      .filter((r) => r.timestamp >= since)
      .map((r) => ({
        time: new Date(r.timestamp).toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        gridVoltage: r.gridVoltage ?? 0,
        motorCurrent: r.motorCurrent ?? 0,
        powerConsumption: r.power ?? 0,
        motorSurfaceTemp: r.motorSurfaceTemp ?? 0,
        bearingTemp: r.bearingTemp ?? 0,
        vibrationRms: r.vibrationRms ?? 0,
        dailyEnergyKwh: r.dailyEnergyKwh ?? 0,
      }));
  }, [history, latest, dateRange]);

  if (ready && data.length === 0) {
    return <WaitingForData />;
  }

  return (
    <div className="min-h-screen bg-lightgray">
      <div className="container mx-auto px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800">Analytics & Historical Data</h1>
            <p className="text-gray-600 mt-1">
              {RANGES[dateRange].label} - {data.length} readings (
              {source === 'simulation' ? 'simulated data' : 'live data'})
            </p>
            <p className="text-xs text-gray-400 mt-1">
              History is kept in the browser while the page is open (max. ~1 hour).
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2 w-full sm:w-auto">
            {(Object.keys(RANGES) as RangeKey[]).map((range) => (
              <button
                key={range}
                onClick={() => setDateRange(range)}
                className={`px-4 py-2 rounded-md font-medium transition-colors ${
                  dateRange === range ? 'bg-primary text-white' : 'bg-white text-gray-700 hover:bg-gray-100'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        <div className="card mb-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Voltage, Current & Power</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" minTickGap={40} />
                <YAxis yAxisId="left" />
                <YAxis yAxisId="right" orientation="right" />
                <Tooltip />
                <Legend />
                <Line yAxisId="left" type="monotone" dataKey="gridVoltage" stroke="#1B3C53" name="Voltage (V)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="motorCurrent" stroke="#ef4444" name="Current (A)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="powerConsumption" stroke="#f59e0b" name="Power (W)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card mb-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Temperature Trends</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" minTickGap={40} />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="motorSurfaceTemp" stroke="#ef4444" name="Motor Temp (°C)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="bearingTemp" stroke="#f59e0b" name="Bearing Temp (°C)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card mb-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Vibration RMS Over Time</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" minTickGap={40} />
                <YAxis domain={[0, 'auto']} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="vibrationRms" stroke="#8b5cf6" name="Vibration RMS (mm/s)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card mb-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Energy Consumption</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" minTickGap={40} />
                <YAxis domain={['auto', 'auto']} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="dailyEnergyKwh" stroke="#10b981" name="Energy (kWh)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">Avg Voltage</p>
            <p className="text-2xl font-bold text-primary">
              {data.length > 0 ? (data.reduce((sum, d) => sum + d.gridVoltage, 0) / data.length).toFixed(1) : '0.0'} V
            </p>
          </div>
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">Avg Current</p>
            <p className="text-2xl font-bold text-primary">
              {data.length > 0 ? (data.reduce((sum, d) => sum + d.motorCurrent, 0) / data.length).toFixed(2) : '0.00'} A
            </p>
          </div>
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">Max Temp</p>
            <p className="text-2xl font-bold text-status-warning">
              {data.length > 0 ? Math.max(...data.map((d) => d.motorSurfaceTemp)).toFixed(1) : '0.0'} °C
            </p>
          </div>
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">Current Energy</p>
            <p className="text-2xl font-bold text-status-normal">
              {(data[data.length - 1]?.dailyEnergyKwh || 0).toFixed(2)} kWh
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
