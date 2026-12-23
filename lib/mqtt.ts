import type { MqttClient } from 'mqtt';
import { statusTopic, telemetryTopic } from '@/lib/telemetry/config';
import type { BrokerStatus, TelemetryConfig } from '@/lib/telemetry/types';

export interface TelemetryHandlers {
  onStatus: (status: BrokerStatus, error?: string) => void;
  onTelemetry: (payload: string) => void;
  onDeviceStatus: (status: string) => void;
}

export interface TelemetryConnection {
  close: () => void;
}

/**
 * Koneksi MQTT over WebSocket langsung dari browser ke broker
 * (tanpa backend). Subscribe ke `<topicBase>/telemetry` dan `<topicBase>/status`.
 */
export function connectTelemetry(config: TelemetryConfig, handlers: TelemetryHandlers): TelemetryConnection {
  let client: MqttClient | null = null;
  let closed = false;

  const url = config.brokerUrl.trim();
  if (!/^wss?:\/\//i.test(url)) {
    handlers.onStatus('error', 'Broker URL must start with ws:// or wss://');
    return { close: () => {} };
  }
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && url.startsWith('ws://')) {
    handlers.onStatus('error', 'This page is served over HTTPS, so the broker must use wss:// (browsers block ws://)');
    return { close: () => {} };
  }

  handlers.onStatus('connecting');

  import('mqtt')
    .then(({ default: mqtt }) => {
      if (closed) return;

      client = mqtt.connect(url, {
        clientId: `mechasense-web-${Math.random().toString(16).slice(2, 10)}`,
        username: config.username || undefined,
        password: config.password || undefined,
        clean: true,
        connectTimeout: 10_000,
        reconnectPeriod: 5_000,
      });

      const topics = [telemetryTopic(config), statusTopic(config)];

      client.on('connect', () => {
        handlers.onStatus('connected');
        client?.subscribe(topics, { qos: 0 }, (err) => {
          if (err) handlers.onStatus('error', `Subscribe failed: ${err.message}`);
        });
      });
      client.on('reconnect', () => handlers.onStatus('reconnecting'));
      client.on('offline', () => handlers.onStatus('offline'));
      client.on('error', (err) => handlers.onStatus('error', err.message));
      client.on('message', (topic, message) => {
        const payload = message.toString();
        if (topic === topics[0]) handlers.onTelemetry(payload);
        else if (topic === topics[1]) handlers.onDeviceStatus(payload.trim().toLowerCase());
      });
    })
    .catch((err: unknown) => {
      handlers.onStatus('error', err instanceof Error ? err.message : 'Failed to load the MQTT library');
    });

  return {
    close: () => {
      closed = true;
      client?.end(true);
      client = null;
    },
  };
}
