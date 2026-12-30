"""Run the simulator as a CLI. The MQTT peer is local and requires no broker."""

import json
import socket
import subprocess
import sys
from pathlib import Path

import pytest

from app.services.iot.telemetry import parse_telemetry

CLI = [sys.executable, str(Path(__file__).resolve().parents[2] / "scripts/iot/publish_synthetic.py")]
TOPIC = "amber/simulated/sensors/TEST_1/telemetry"


def test_dry_run():
    result = subprocess.run(CLI + ["--dry-run", "--device-id", "TEST_1"], capture_output=True,
                            timeout=10, check=True)
    assert parse_telemetry(TOPIC, result.stdout).is_simulated


@pytest.mark.parametrize("args", [
    ["--interval", "0"], ["--interval", "nan"], ["--device-id", "test/#"], ["--count", "-2"],
])
def test_bad_options(args):
    result = subprocess.run(CLI + args + ["--dry-run"], capture_output=True, timeout=10)
    assert result.returncode == 2


def packet(stream):
    """Read one MQTT control packet including multi-byte remaining lengths."""
    header = stream.read(1)[0]
    size = 0
    for shift in (0, 7, 14, 21):
        digit = stream.read(1)[0]
        size += (digit & 127) << shift
        if digit < 128:
            return header, stream.read(size)
    raise AssertionError("Invalid MQTT packet length")


@pytest.mark.parametrize("drop_first_connection", [False, True])
def test_local_qos1_publish_and_shutdown(drop_first_connection):
    pytest.importorskip("paho.mqtt.client")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        listener.settimeout(10)
        port = listener.getsockname()[1]
        args = ["--device-id", "TEST_1", "--port", str(port), "--interval", "0.1", "--count", "2"]
        proc = subprocess.Popen(CLI + args, stderr=subprocess.PIPE)
        try:
            if drop_first_connection:
                first, _ = listener.accept()
                with first, first.makefile("rb") as stream:
                    first.settimeout(5)
                    assert packet(stream)[0] == 0x10
                    # Simulate a broker restart before CONNACK.
            conn, _ = listener.accept()
            with conn, conn.makefile("rb") as stream:
                conn.settimeout(10)
                header, connect = packet(stream)
                assert header == 0x10 and connect[7] & 0x2C == 0x2C  # retained QoS 1 will
                assert b'"offline"' in connect
                conn.sendall(b"\x20\x02\x00\x00")  # CONNACK
                for expected in ("online", None, None, "offline"):
                    header, body = packet(stream)
                    assert header == (0x33 if expected else 0x32)
                    end = 2 + int.from_bytes(body[:2], "big")
                    topic = body[2:end].decode()
                    message_id = body[end:end + 2]
                    payload = body[end + 2:]
                    if expected:
                        assert topic == TOPIC.replace("telemetry", "status")
                        assert json.loads(payload) == {
                            "device_id": "TEST_1", "device_status": expected, "is_simulated": True
                        }
                    else:
                        assert topic == TOPIC
                        assert parse_telemetry(topic, payload).is_simulated
                    conn.sendall(b"\x40\x02" + message_id)  # PUBACK
                assert packet(stream) == (0xE0, b"")
            _, log = proc.communicate(timeout=5)
            assert proc.returncode == 0, log
            assert b"2 acknowledged synthetic readings" in log
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
