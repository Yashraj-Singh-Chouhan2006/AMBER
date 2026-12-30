# AMBER sensor telemetry | C5–C8

The optional dashboard demo subscribes to one synthetic device on a loopback
broker. The subscriber uses the same validation and deduplication as the wire
contract below. It operates independently of FastAPI, SQLite and incident
workflows. Hardware ingestion and storage still require a separate design.

## Review live readings on Overview

Run the [backend setup](../../README.md) on port 8000. Install Mosquitto locally,
install the simulator dependencies with `python -m pip install -r scripts/iot/requirements.txt`,
and run `npm ci` in `frontend`. Use the active Python environment and separate
terminals. Start each command from the repository root.

| Order | Command | Expected behavior |
| --- | --- | --- |
| 1 | `mosquitto -p 1883` | Start a dedicated loopback-only broker, or use an existing local test broker. |
| 2 | `python scripts/iot/dashboard_feed.py` | Subscribe to ESP32_SIM_001 and serve the read-only feed on 127.0.0.1:5196. |
| 3 | `npm --prefix frontend run dev -- --mode iot --host 127.0.0.1` | Open the printed URL and select Overview. Look for **IoT telemetry · SYNTHETIC**. |
| 4 | `python scripts/iot/publish_synthetic.py --interval 2` | The count, IST timestamp, readings and trends update without refreshing. |

Use matching `--port` and `--device-id` values on the two Python commands for
another local broker port or simulated device. Expand the panel's MQTT details
to see the topic and normalized JSON. The UI displays only supplied fields.
Raw smoke and calibrated ppm have separate units. No locations are inferred.

The Vite development proxy reads `/iot-preview/readings` once per second while
Overview is mounted. The feed keeps the last 30 accepted messages in memory
and counts accepted readings since startup. Duplicate deliveries, retained
telemetry and invalid readings do not refresh the chart. Six seconds without
a fresh reading marks the stream stale for this two-second demo. Stop the
publisher with Ctrl+C to see offline status. Stop the feed to see disconnected
status, then restart it to verify recovery. Stop each remaining process with
Ctrl+C when finished. Default Vite mode and production builds omit the panel.

Run `python -m pytest --noconftest backend/tests/test_iot_dashboard_feed.py -q`
and `npm --prefix frontend test -- src/__tests__/IoTTelemetry.test.tsx` for
focused tests without a broker.

## Message contract

Use MQTT 3.1.1 with one UTF-8 JSON object per message, at most 4,096 payload
bytes. Publish telemetry at QoS 1 without retention. Use a separate retained
QoS 1 status message. Provision one case-sensitive ID per device, starting
with an ASCII letter or digit, followed by up to 63 letters, digits, underscores
or hyphens. Avoid concurrent clients with the same identity.

| Producer | Telemetry | Presence |
| --- | --- | --- |
| ESP32 | `amber/sensors/{device_id}/telemetry` | `amber/sensors/{device_id}/status` |
| Simulator | `amber/simulated/sensors/{device_id}/telemetry` | `amber/simulated/sensors/{device_id}/status` |

A synthetic example for `amber/simulated/sensors/ESP32_SIM_001/telemetry` follows.
The values and coordinates are illustrative.

```json
{
  "device_id": "ESP32_SIM_001",
  "timestamp": "2026-12-25T18:30:00Z",
  "location": {"latitude": 22.7196, "longitude": 75.8577},
  "measurements": {"temperature_c": 42.5, "humidity_percent": 24.0, "smoke_level": 380},
  "device_status": "online",
  "is_simulated": true
}
```

[IoTSensorPayload](../../backend/app/schemas/iot.py) defines the wire fields.

* Require device ID, observation timestamp, measurements and device status.
  Use ISO date and time with seconds, optional 1–6 fractional digits and Z or
  an explicit offset. Normalize to UTC. Synchronize the device clock before
  sending. Assign a distinct timestamp to each new observation.
* Omit location or send null when unavailable. Otherwise send both coordinates
  in decimal degrees, latitude in [-90, 90] and longitude in [-180, 180].
* Require at least one non-null finite number. Accept temperature in Celsius
  from absolute zero, humidity in [0, 100] percent, nonnegative raw smoke level
  or nonnegative calibrated smoke ppm. Apply hardware-specific ranges after
  device selection. Never convert raw readings into ppm without calibration.
  Missing values are unknown. Zero is a valid measurement.
* Device status is `online`, `degraded` or `offline`. Require a JSON boolean for
  `is_simulated` when present. It defaults to false for the ESP32 example.
  Synthetic readings require explicit true and their own namespace.
* The existing [IoTSensorReading](../../backend/app/services/iot/__init__.py)
  requires location, temperature and calibrated smoke ppm. Preserve the wire
  reading independently until the lead approves an adapter and missing-data
  policy. Never invent confidence or coordinates to satisfy DetectionEvent.

## Delivery and failure handling

1. Use one broker. For development bind only to loopback on port 1883.
   For hardware use a dedicated TLS listener (suggested port 8883), validate
   the broker certificate and hostname, disable anonymous access, and provision
   per-device credentials. Bind each principal to its own two publish topics.
   Restrict the production consumer to read `amber/sensors/+/telemetry` and
   `amber/sensors/+/status`. Deny simulator access to hardware topics.
   Keep secrets outside the repository. See [Mosquitto configuration](https://mosquitto.org/man/mosquitto-conf-5.html).
2. Configure a retained offline Last Will before connecting. Publish retained
   online on every accepted connection and offline before graceful disconnect.
   Status JSON has only `device_id`, `device_status` and `is_simulated`. Validate
   these separately from telemetry. A consumer should track the last valid
   arrival using its own clock. Mark offline after an offline message or three
   missed reporting intervals. Treat a retained online value as unconfirmed
   until fresh telemetry arrives. Offline status says nothing about fire.
3. For hardware use a 30-second keepalive, exponential retry from 1 to 30 seconds
   with jitter and reset after successful connection. Bound the device outbox,
   count dropped observations and preserve the original observation time when
   retransmitting. QoS 1 can redeliver messages. See [ESP-MQTT retransmission](https://docs.espressif.com/projects/esp-mqtt/en/latest/esp32/#mqtt-message-retransmission).
4. Give one [TelemetryWindow](../../backend/app/services/iot/telemetry.py) to
   a single consumer loop. Call `accept(topic, payload_bytes)` for each telemetry
   packet. On ValueError count and discard malformed messages, duplicate JSON
   keys, invalid fields, topic mismatches or conflicting readings. Log a reason
   code without raw location, payload or credentials. Never retry bad data.
5. A validated reading is new. A return of None marks a redelivery with the same
   topic, UTC observation time and normalized content. The first reading wins
   on conflicting content. The cache holds 4,096 entries for up to 300 seconds
   from first receipt. Eviction, expiry or restart can admit a replay. Future
   durable ingestion needs an idempotency key in its own storage transaction.

## Run the synthetic publisher locally

From the repository root with the project environment active, install the
[optional dependencies](../../scripts/iot/requirements.txt). Pydantic is already
used by AMBER. Paho MQTT 2.x is only needed for publishing and the loopback test.

```powershell
python -m pip install -r scripts/iot/requirements.txt
python scripts/iot/publish_synthetic.py --dry-run
python -m pytest --noconftest backend/tests/test_iot_telemetry.py backend/tests/test_iot_publisher.py -q
```

Dry run prints one synthetic observation without connecting. For a live local
demo use an isolated loopback Mosquitto instance. With Mosquitto and its client
tools installed, run each command in a separate terminal in order.

```powershell
mosquitto -p 1883
mosquitto_sub -h 127.0.0.1 -p 1883 -q 1 -v -t 'amber/simulated/sensors/+/+'
python scripts/iot/publish_synthetic.py --device-id ESP32_SIM_001 --interval 5 --count 3 --port 1883
```

Expect online, three synthetic readings and offline. The simulator omits location.
Count zero runs until Ctrl+C. Keep intervals between 0.1 and 86,400 seconds.
The simulator uses a clean session, no disk spool and Paho automatic reconnect
with a 1–30 second delay. It stops with a nonzero exit after 10 seconds waiting
for connection or acknowledgement. Shutdown allows two seconds for offline
acknowledgement. An acknowledgement confirms broker receipt only.
See the [Paho client reference](https://eclipse.dev/paho/files/paho.mqtt.python/html/client.html).

The loopback test uses a temporary test peer and an ephemeral local port.
It checks MQTT packets without installing a broker. Before hardware rollout
verify real broker ACLs, TLS, unexpected disconnects and expiry with the lead.
