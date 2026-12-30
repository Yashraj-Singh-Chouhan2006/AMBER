"""Publish synthetic telemetry to an isolated namespace on a local MQTT broker."""

import argparse
import json
import logging
import math
import random
import signal
import sys
from datetime import datetime, timezone
from pathlib import Path
from threading import Event
from time import monotonic

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.schemas.iot import IoTSensorPayload, SensorMeasurements
from app.services.iot.telemetry import device_topic

LOG = logging.getLogger("amber.synthetic")
TIMEOUT = 10.0


def sample(device_id: str) -> IoTSensorPayload:
    return IoTSensorPayload(
        device_id=device_id,
        timestamp=datetime.now(timezone.utc),
        device_status="online",
        is_simulated=True,
        measurements=SensorMeasurements(
            temperature_c=round(random.uniform(28, 34), 1),
            humidity_percent=round(random.uniform(40, 55), 1),
            smoke_level=random.randint(120, 180),
        ),
    )


def _status(device_id: str, state: str) -> str:
    return json.dumps({"device_id": device_id, "is_simulated": True, "device_status": state})


def _await_ack(info, stop: Event, timeout: float = TIMEOUT) -> bool:
    deadline = monotonic() + timeout
    while not info.is_published():
        if stop.is_set():
            return False
        if monotonic() >= deadline:
            raise TimeoutError("No MQTT acknowledgement before timeout")
        info.wait_for_publish(timeout=0.2)
    return True


def publish(args: argparse.Namespace, stop: Event) -> int:
    import paho.mqtt.client as mqtt

    device = args.device_id
    topic = device_topic(device, simulated=True)
    status = device_topic(device, simulated=True, status=True)
    offline = _status(device, "offline")
    connected = Event()
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"sim-{device}")
    client.reconnect_delay_set(min_delay=1, max_delay=30)
    client.max_queued_messages_set(8)
    client.will_set(status, offline, qos=1, retain=True)

    def on_connect(client, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            LOG.error("Broker refused connection: %s", reason_code)
            return
        client.publish(status, _status(device, "online"), qos=1, retain=True)
        connected.set()
        LOG.info("Connected to loopback broker on port %d", args.port)

    def on_disconnect(client, userdata, flags, reason_code, properties):
        connected.clear()
        if reason_code.is_failure:
            LOG.warning("Connection lost. Retrying with backoff.")

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.connect_async("127.0.0.1", args.port, keepalive=30)
    client.loop_start()
    sent = 0
    try:
        while not stop.is_set():
            deadline = monotonic() + TIMEOUT
            while not connected.is_set():
                if stop.wait(0.1):
                    return 0
                if monotonic() >= deadline:
                    raise TimeoutError("Local MQTT broker unavailable")
            payload = sample(device).model_dump_json(exclude_none=True)
            info = client.publish(topic, payload, qos=1, retain=False)
            if not _await_ack(info, stop):
                break
            sent += 1
            LOG.info("Acknowledged synthetic reading %d on %s", sent, topic)
            if sent == args.count or stop.wait(args.interval):
                break
        return 0
    finally:
        try:
            if connected.is_set():
                info = client.publish(status, offline, qos=1, retain=True)
                _await_ack(info, Event(), timeout=2)
        finally:
            client.disconnect()
            client.loop_stop()
            LOG.info("Stopped after %d acknowledged synthetic readings", sent)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device-id", default="ESP32_SIM_001")
    parser.add_argument("--port", type=int, default=1883)
    parser.add_argument("--interval", type=float, default=5, help="Seconds between readings")
    parser.add_argument("--count", type=int, default=0, help="0 runs until interrupted")
    parser.add_argument("--dry-run", action="store_true", help="Print one sample without MQTT")
    args = parser.parse_args()
    if not math.isfinite(args.interval) or not 0.1 <= args.interval <= 86400:
        parser.error("Interval must be 0.1 to 86400 seconds")
    if args.count < 0 or not 1 <= args.port <= 65535:
        parser.error("Use a nonnegative count and a valid port")
    try:
        device_topic(args.device_id, simulated=True)
    except ValueError:
        parser.error("Use 1-64 letters, digits, underscores or hyphens, starting with a letter or digit")
    if args.dry_run:
        print(sample(args.device_id).model_dump_json(exclude_none=True))
        return 0

    logging.basicConfig(level=logging.INFO, format="%(asctime)s SYNTHETIC %(levelname)s %(message)s")
    stop = Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stop.set())
    try:
        return publish(args, stop)
    except (ImportError, OSError, RuntimeError, ValueError) as exc:
        LOG.error("Publisher stopped: %s", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())
