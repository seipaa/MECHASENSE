'use client';

import { useState, useEffect } from 'react';
import { timeAgo } from '@/lib/utils';
import type { DataSource } from '@/lib/telemetry/types';

interface RealtimeStatusBarProps {
  isConnected: boolean;
  lastUpdate: Date | string | number | null;
  motorName: string;
  source: DataSource | null;
}

export function RealtimeStatusBar({ isConnected, lastUpdate, motorName, source }: RealtimeStatusBarProps) {
  const [timeAgoText, setTimeAgoText] = useState<string>('');

  // Auto-update time ago setiap detik untuk real-time display
  useEffect(() => {
    if (!lastUpdate) {
      setTimeAgoText('');
      return;
    }

    // Timestamp bisa dalam format:
    // - Number (milliseconds): 1234567890123
    // - Number (seconds): 1234567890 (jika < 10000000000)
    // - String ISO: "2024-01-01T00:00:00.000Z"
    // - Date object
    const parseTimestamp = (ts: Date | string | number): Date => {
      if (ts instanceof Date) {
        // Validasi Date object
        return isNaN(ts.getTime()) ? new Date() : ts;
      }
      if (typeof ts === 'number') {
        // Jika timestamp dalam detik (Unix timestamp), convert ke milliseconds
        // Timestamp dalam detik biasanya < 10000000000 (tahun 2286)
        // Timestamp dalam milliseconds biasanya > 1000000000000 (tahun 2001)
        if (ts < 10000000000) {
          // Unix timestamp dalam detik
          return new Date(ts * 1000);
        } else {
          // Timestamp dalam milliseconds
          return new Date(ts);
        }
      }
      if (typeof ts === 'string') {
        const parsed = new Date(ts);
        // Validasi hasil parsing
        return isNaN(parsed.getTime()) ? new Date() : parsed;
      }
      // Fallback ke waktu sekarang
      return new Date();
    };

    const updateTimeAgo = () => {
      try {
        const date = parseTimestamp(lastUpdate);
        // Validasi: pastikan date tidak di masa depan dan tidak terlalu lama (lebih dari 1 tahun)
        const now = new Date();
        const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        
        if (date > now) {
          // Timestamp di masa depan - gunakan waktu sekarang
          console.warn('⚠️ Timestamp is in the future, using the current time');
          setTimeAgoText(timeAgo(now));
        } else if (date < oneYearAgo) {
          // Timestamp terlalu lama - mungkin invalid
          console.warn('⚠️ Timestamp is too old, probably invalid');
          setTimeAgoText('');
        } else {
          setTimeAgoText(timeAgo(date));
        }
      } catch (error) {
        console.error('Error parsing timestamp:', error, 'Raw timestamp:', lastUpdate);
        setTimeAgoText('');
      }
    };

    // Update immediately
    updateTimeAgo();

    // Update setiap detik untuk real-time
    const interval = setInterval(updateTimeAgo, 1000);

    return () => clearInterval(interval);
  }, [lastUpdate]);

  return (
    <div className="bg-white border-b border-gray-200 shadow-sm">
      <div className="container mx-auto px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            {/* ESP Connection Status */}
            <div className="flex items-center gap-2">
              <div className={`status-dot ${isConnected ? 'bg-status-normal animate-pulse' : 'bg-gray-400'}`}></div>
              <span className="text-sm font-medium text-gray-700">
                ESP: {isConnected ? 'Online' : 'Offline'}
              </span>
            </div>
            
            {/* Last Update */}
            {lastUpdate && timeAgoText && (
              <span className="text-sm text-gray-600">
                Last update: <span className="font-medium">{timeAgoText}</span>
              </span>
            )}
            
            {/* Motor Being Monitored */}
            <span className="text-sm text-gray-600">
              Motor: <span className="font-medium text-gray-800">{motorName}</span>
            </span>
          </div>
          
          {/* Data Source Indicator */}
          <div className="flex items-center gap-2">
            {source === 'simulation' ? (
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold">
                Simulated data
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-green-100 text-green-800 text-xs font-semibold">
                Live data (MQTT)
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

