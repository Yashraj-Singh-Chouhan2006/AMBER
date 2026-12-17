"""Structured logging configuration for AMBER."""

import logging
import sys


def setup_logging(level: str = "INFO") -> None:
    """Configure root logger with consistent structured key-value output."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    formatter = logging.Formatter(
        fmt="%(asctime)sZ | level=%(levelname)s | logger=%(name)s | msg=%(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
    )

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)

    root_logger = logging.getLogger()
    root_logger.setLevel(numeric_level)
    root_logger.handlers.clear()
    root_logger.addHandler(handler)
