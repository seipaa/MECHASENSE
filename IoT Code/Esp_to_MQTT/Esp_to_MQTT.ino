/*
 * MECHASENSE - ESP32 → MQTT
 *
 * Publish JSON sensor ke  <TOPIC_BASE>/telemetry  (retained, tiap 2 detik)
 * Status online/offline ke <TOPIC_BASE>/status     (retained + Last Will)
 *
 * Web (Cloudflare) subscribe ke broker yang sama via WebSocket (wss://).
 *
 * Library (Arduino Library Manager):
 *   - PubSubClient (Nick O'Leary)
 *   - PZEM004Tv30, MPU6050 (Electronic Cats / i2cdevlib),
 *     DallasTemperature + OneWire, Adafruit MLX90614
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <time.h>
#include <Wire.h>
#include <PZEM004Tv30.h>
#include <MPU6050.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_MLX90614.h>

/* =======================
       WIFI CONFIG
   ======================= */
#define WIFI_SSID     "NAMA_WIFI"
#define WIFI_PASSWORD "PASSWORD_WIFI"

/* =======================
       MQTT CONFIG
   =======================
 * Harus SAMA dengan Settings di web (broker & topic base).
 *
 * Broker publik (tanpa login, cocok untuk demo):
 *   broker.emqx.io : TCP 1883  | web pakai wss://broker.emqx.io:8084/mqtt
 *
 * Broker privat (disarankan, mis. HiveMQ Cloud / EMQX Serverless gratis):
 *   set MQTT_USE_TLS 1, port 8883, isi username & password.
 */
#define MQTT_HOST     "broker.emqx.io"
#define MQTT_PORT     1883
#define MQTT_USE_TLS  0
#define MQTT_USER     ""
#define MQTT_PASS     ""
#define TOPIC_BASE    "mechasense/motor_1"

const char* TOPIC_TELEMETRY = TOPIC_BASE "/telemetry";
const char* TOPIC_STATUS    = TOPIC_BASE "/status";

#if MQTT_USE_TLS
WiFiClientSecure netClient;
#else
WiFiClient netClient;
#endif
PubSubClient mqtt(netClient);

/* =======================
   SENSORS PINOUT & OBJECTS
   ======================= */
#define RXD2 16
#define TXD2 17
HardwareSerial pzemSerial(2);
PZEM004Tv30 pzem(pzemSerial, RXD2, TXD2);

MPU6050 mpu;
Adafruit_MLX90614 mlx;

#define ONE_WIRE_BUS 14
OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature ds18b20(&oneWire);

#define DUST_PIN 34
#define LED_PIN  4

/* =======================
   VARIABLES
   ======================= */
float dustOffset = 0.25;
float axOffset = 0, ayOffset = 0, azOffset = 0;
#define SAMPLE_COUNT 500

unsigned long lastMillis = 0;
const unsigned long interval = 2000;

/* =======================
   CALIBRATION
   ======================= */
void calibrateMPU6050() {
  Serial.println("Calibrating MPU6050...");
  long axSum = 0, aySum = 0, azSum = 0;
  for (int i = 0; i < 500; i++) {
    int16_t ax, ay, az;
    mpu.getAcceleration(&ax, &ay, &az);
    axSum += ax; aySum += ay; azSum += az;
    delay(5);
  }
  axOffset = axSum / 500.0f;
  ayOffset = aySum / 500.0f;
  azOffset = (azSum / 500.0f) - 16384.0f;
  Serial.println("MPU6050 Calibrated");
}

void calibrateDustSensor() {
  Serial.println("Calibrating Dust Sensor...");
  float sum = 0;
  for (int i = 0; i < 100; i++) {
    digitalWrite(LED_PIN, LOW);
    delayMicroseconds(280);
    int adc = analogRead(DUST_PIN);
    delayMicroseconds(40);
    digitalWrite(LED_PIN, HIGH);
    sum += adc * (3.3f / 4095.0f);
    delay(10);
  }
  dustOffset = sum / 100.0f;
  Serial.print("Dust Offset: "); Serial.println(dustOffset, 3);
}

/* =======================
   NETWORK
   ======================= */
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500); Serial.print(".");
  }
  Serial.println("\nWiFi Connected: " + WiFi.localIP().toString());
}

void syncTime() {
  // Web memakai timestamp untuk menentukan ESP online/offline → wajib sinkron NTP
  configTime(0, 0, "pool.ntp.org", "time.google.com");
  Serial.print("Sync NTP");
  time_t now = time(nullptr);
  while (now < 1700000000) {
    delay(500); Serial.print(".");
    now = time(nullptr);
  }
  Serial.println(" OK");
}

void connectMQTT() {
  while (!mqtt.connected()) {
    String clientId = "mechasense-esp32-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    Serial.print("Connecting MQTT " MQTT_HOST "...");

    // Last Will: broker otomatis publish "offline" bila ESP putus mendadak
    bool ok = mqtt.connect(
      clientId.c_str(),
      strlen(MQTT_USER) ? MQTT_USER : nullptr,
      strlen(MQTT_PASS) ? MQTT_PASS : nullptr,
      TOPIC_STATUS, 1, true, "offline"
    );

    if (ok) {
      Serial.println(" connected");
      mqtt.publish(TOPIC_STATUS, "online", true);
    } else {
      Serial.printf(" failed (rc=%d), retry 3s\n", mqtt.state());
      delay(3000);
    }
  }
}

/* =======================
   SETUP
   ======================= */
void setup() {
  Serial.begin(115200);

  pzemSerial.begin(9600, SERIAL_8N1, RXD2, TXD2);
  Wire.begin(21, 22);

  mpu.initialize();
  mlx.begin();
  ds18b20.begin();

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, HIGH);
  analogReadResolution(12);
  analogSetPinAttenuation(DUST_PIN, ADC_11db);

  calibrateMPU6050();
  calibrateDustSensor();

  connectWiFi();
  syncTime();

#if MQTT_USE_TLS
  // Untuk produksi sebaiknya pakai setCACert() dengan root CA broker
  netClient.setInsecure();
#endif
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  // Default PubSubClient cuma 256 byte, payload JSON kita ~900 byte
  mqtt.setBufferSize(1536);
  mqtt.setKeepAlive(30);
  connectMQTT();
}

/* =======================
   LOOP
   ======================= */
void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWiFi();
  if (!mqtt.connected()) connectMQTT();
  mqtt.loop();

  if (millis() - lastMillis < interval) return;
  lastMillis = millis();

  // --- ELECTRICAL ---
  float voltage = pzem.voltage();
  float current = pzem.current();
  float power   = pzem.power();
  float energy  = pzem.energy();
  float freq    = pzem.frequency();
  float pf      = pzem.pf();

  if (isnan(voltage)) voltage = 0.0f;
  if (isnan(current)) current = 0.0f;
  if (isnan(power))   power = 0.0f;
  if (isnan(energy))  energy = 0.0f;
  if (isnan(freq))    freq = 0.0f;
  if (isnan(pf))      pf = 0.0f;

  float apparentPower = voltage * current;
  float loadIndex = (apparentPower > 0) ? (power / apparentPower) : 0.0f;
  float currentFreqRatio = (freq > 0) ? (current / freq) : 0.0f;

  // --- TEMPERATURE ---
  float ambientTemp = mlx.readAmbientTempC();
  float motorTemp   = mlx.readObjectTempC();
  ds18b20.requestTemperatures();
  float bearingTemp = ds18b20.getTempCByIndex(0);

  float deltaTemp = bearingTemp - ambientTemp;
  float tempGradient = motorTemp - ambientTemp;
  float bearingMotorTempDiff = bearingTemp - motorTemp;
  bool hotspot = tempGradient > 15.0f;

  // --- DUST ---
  digitalWrite(LED_PIN, LOW);
  delayMicroseconds(280);
  int adcDust = analogRead(DUST_PIN);
  delayMicroseconds(40);
  digitalWrite(LED_PIN, HIGH);

  float vDust = adcDust * (3.3f / 4095.0f);
  float dust = (vDust - dustOffset) * 1000.0f;
  if (dust < 0) dust = 0.0f;
  float soilingLoss = min((dust / 300.0f) * 100.0f, 100.0f);

  // --- VIBRATION ---
  float sumSq = 0, peak = 0;
  for (int i = 0; i < SAMPLE_COUNT; i++) {
    int16_t ax, ay, az;
    mpu.getAcceleration(&ax, &ay, &az);
    float x = (ax - axOffset) / 16384.0f;
    float y = (ay - ayOffset) / 16384.0f;
    float z = (az - azOffset) / 16384.0f;
    float res = fabs(sqrt(x*x + y*y + z*z) - 1.0f);
    sumSq += res * res;
    if (res > peak) peak = res;
    delayMicroseconds(1000);
    // Sampling ~0.5 detik: jaga koneksi MQTT tetap hidup
    if (i % 100 == 0) mqtt.loop();
  }

  float rms_g = sqrt(sumSq / SAMPLE_COUNT);
  float rms_mm_s = rms_g * 9.81f * 1000.0f;
  float crestFactor = (rms_g > 0) ? (peak / rms_g) : 0.0f;
  float unbalance = min((rms_mm_s / 6.0f) * 100.0f, 100.0f);
  float bearingHealth = 100.0f - unbalance;

  float healthIndex = 100.0f
                    - (0.35f * unbalance)
                    - (0.30f * max(tempGradient, 0.0f))
                    - (0.20f * max((1.0f - pf) * 100.0f, 0.0f))
                    - (0.15f * soilingLoss);
  healthIndex = constrain(healthIndex, 0.0f, 100.0f);

  // --- PUBLISH MQTT ---
  char payload[1024];
  int len = snprintf(payload, sizeof(payload),
    "{"
    "\"voltage\":%.2f,\"current\":%.3f,\"power\":%.2f,\"energy\":%.3f,"
    "\"frequency\":%.2f,\"pf\":%.2f,\"apparent_power\":%.2f,\"load_index\":%.3f,"
    "\"current_freq_ratio\":%.4f,"
    "\"motor_temp\":%.2f,\"ambient_temp\":%.2f,\"bearing_temp\":%.2f,"
    "\"delta_temp\":%.2f,\"temp_gradient\":%.2f,\"bearing_motor_temp_diff\":%.2f,"
    "\"hotspot\":%s,"
    "\"dust\":%.2f,\"soiling_loss\":%.2f,"
    "\"vibration_rms_mm_s\":%.3f,\"vibration_peak_g\":%.4f,\"crest_factor\":%.2f,"
    "\"unbalance\":%.2f,\"bearing_health\":%.2f,\"health_index\":%.2f,"
    "\"timestamp\":%lu"
    "}",
    voltage, current, power, energy,
    freq, pf, apparentPower, loadIndex,
    currentFreqRatio,
    motorTemp, ambientTemp, bearingTemp,
    deltaTemp, tempGradient, bearingMotorTempDiff,
    hotspot ? "true" : "false",
    dust, soilingLoss,
    rms_mm_s, peak, crestFactor,
    unbalance, bearingHealth, healthIndex,
    (unsigned long)time(nullptr)
  );

  // retained = web yang baru dibuka langsung dapat data terakhir
  if (len > 0 && len < (int)sizeof(payload) && mqtt.publish(TOPIC_TELEMETRY, payload, true)) {
    Serial.printf("✓ Published %d bytes → %s\n", len, TOPIC_TELEMETRY);
  } else {
    Serial.println("X Publish failed (cek koneksi / buffer size)");
  }

  Serial.println(payload);
}
