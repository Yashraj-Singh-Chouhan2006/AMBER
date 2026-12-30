"""Loopback-only, read-only MQTT feed for the Vite IoT review mode."""

import argparse
import json
import logging
import sys
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from time import monotonic

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.services.iot.telemetry import TelemetryWindow, device_topic

LOG = logging.getLogger("amber.iot.preview")
ADDRESS = ("127.0.0.1", 5196)


class DashboardFeed:
    """One MQTT callback thread writes, HTTP readers take consistent snapshots."""

    def __init__(self, device_id: str):
        self.device_id = device_id
        self.topic = device_topic(device_id, simulated=True)
        self.presence = device_topic(device_id, simulated=True, status=True)
        self._window = TelemetryWindow()
        self._samples = deque(maxlen=30)
        self._count = 0
        self._last_seen = None
        self._lock = Lock()

    def reset(self) -> None:
        with self._lock:
            self._last_seen = None

    def receive(self, topic: str, payload: bytes, retained: bool = False) -> None:
        if topic == self.presence:
            if len(payload) > 4096:
                raise ValueError("Oversized status")
            try:
                status = json.loads(payload.decode("utf-8"))
            except RecursionError as exc:
                raise ValueError("Excessive nesting") from exc
            if status == {"device_id": self.device_id, "device_status": "offline", "is_simulated": True}:
                self.reset()
            return
        if topic != self.topic or retained:
            return
        sample = self._window.accept(topic, payload)
        if sample is None:
            return
        with self._lock:
            self._samples.append(sample.model_dump(mode="json", exclude_none=True))
            self._count += 1
            self._last_seen = monotonic() if sample.device_status != "offline" else None

    def snapshot(self) -> dict:
        with self._lock:
            if self._last_seen is None:
                state = "offline" if self._count else "waiting"
            else:
                state = "live" if monotonic() - self._last_seen < 6 else "stale"
            return {"topic": self.topic, "samples": list(self._samples), "count": self._count, "state": state}


def handler_for(feed: DashboardFeed):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/iot-preview/readings":
                self.send_error(404)
                return
            body = json.dumps(feed.snapshot(), allow_nan=False).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, fmt, *args):
            LOG.debug(fmt, *args)

    return Handler


def main():
    import paho.mqtt.client as mqtt

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device-id", default="ESP32_SIM_001")
    parser.add_argument("--port", type=int, default=1883, help="Loopback MQTT broker port")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Invalid MQTT port")
    try:
        feed = DashboardFeed(args.device_id)
    except ValueError:
        parser.error("Invalid device ID")

    def connected(client, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            LOG.warning("MQTT connection refused: %s", reason_code)
            return
        client.subscribe([(feed.topic, 1), (feed.presence, 1)])
        LOG.info("Listening for synthetic telemetry on %s", feed.topic)

    def message(client, userdata, msg):
        try:
            feed.receive(msg.topic, msg.payload, msg.retain)
        except ValueError:
            LOG.warning("Discarded invalid synthetic message")

    logging.basicConfig(level=logging.INFO)
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = connected
    client.on_message = message
    client.on_disconnect = lambda *_: feed.reset()
    client.reconnect_delay_set(1, 30)
    with ThreadingHTTPServer(ADDRESS, handler_for(feed)) as server:
        client.connect_async("127.0.0.1", args.port, keepalive=30)
        client.loop_start()
        try:
            LOG.info("Synthetic dashboard feed at http://%s:%d/iot-preview/readings", *ADDRESS)
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            client.disconnect()
            client.loop_stop()


if __name__ == "__main__":
    main()
