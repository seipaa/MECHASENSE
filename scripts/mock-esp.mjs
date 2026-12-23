/**
 * Pura-pura jadi ESP32: publish telemetry ke broker via TCP (sama seperti firmware).
 * Berguna untuk ngetes mode Live tanpa perangkat.
 *
 *   npm run mock:esp
 *   MQTT_HOST=mqtt://broker.emqx.io:1883 TOPIC_BASE=mechasense/motor_1 npm run mock:esp
 */
import mqtt from 'mqtt';

const host = process.env.MQTT_HOST || 'mqtt://broker.emqx.io:1883';
const topicBase = (process.env.TOPIC_BASE || 'mechasense/motor_1').replace(/\/+$/, '');
const statusTopic = `${topicBase}/status`;

const client = mqtt.connect(host, {
  clientId: `mechasense-mock-esp-${Math.random().toString(16).slice(2, 8)}`,
  username: process.env.MQTT_USERNAME,
  password: process.env.MQTT_PASSWORD,
  will: { topic: statusTopic, payload: 'offline', retain: true, qos: 1 },
});

const jitter = (base, amp) => Number((base + (Math.random() * 2 - 1) * amp).toFixed(2));
let energy = 5;

client.on('connect', () => {
  console.log(`Connected to ${host}, publishing to ${topicBase}/telemetry every 2s (Ctrl+C to stop)`);
  client.publish(statusTopic, 'online', { retain: true, qos: 1 });

  setInterval(() => {
    const voltage = jitter(221, 1.5);
    const current = jitter(2.4, 0.05);
    const pf = jitter(0.88, 0.01);
    const power = Number((voltage * current * pf).toFixed(1));
    energy += power / 1000 / 1800;
    const ambient = jitter(28.5, 0.1);
    const motor = jitter(33.5, 0.3);
    const bearing = jitter(31.8, 0.3);
    const vib = jitter(1.9, 0.15);
    const unbalance = Math.min((vib / 6) * 100, 100);

    const payload = {
      voltage, current, power, energy: Number(energy.toFixed(3)), frequency: jitter(50, 0.05), pf,
      apparent_power: Number((voltage * current).toFixed(1)), load_index: pf,
      current_freq_ratio: Number((current / 50).toFixed(4)),
      motor_temp: motor, ambient_temp: ambient, bearing_temp: bearing,
      delta_temp: Number((bearing - ambient).toFixed(2)), temp_gradient: Number((motor - ambient).toFixed(2)),
      bearing_motor_temp_diff: Number((bearing - motor).toFixed(2)), hotspot: false,
      dust: jitter(40, 5), soiling_loss: 13.3,
      vibration_rms_mm_s: vib, vibration_peak_g: jitter(0.07, 0.01), crest_factor: jitter(3, 0.2),
      unbalance: Number(unbalance.toFixed(1)), bearing_health: Number((100 - unbalance).toFixed(1)),
      timestamp: Math.floor(Date.now() / 1000),
    };
    client.publish(`${topicBase}/telemetry`, JSON.stringify(payload), { retain: true });
  }, 2000);
});

client.on('error', (err) => console.error('MQTT error:', err.message));

process.on('SIGINT', () => {
  client.publish(statusTopic, 'offline', { retain: true, qos: 1 }, () => client.end(false, () => process.exit(0)));
});
