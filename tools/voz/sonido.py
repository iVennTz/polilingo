"""Lo que se hace con FFmpeg."""

import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

import numpy as np

TARGET_MEAN_DB = -22.0
MAX_PEAK_DB = -1.5
EDGE = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence="
TRIM = f"{EDGE}0.05,areverse,{EDGE}0.12,areverse"  # deja 0,05 s antes y 0,12 s después
DECODE_RATE = 16000


@dataclass(frozen=True)
class Measure:
    ms: int
    peak_db: float
    long_silence: bool


def ffmpeg(*args: str) -> subprocess.CompletedProcess[bytes]:
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", *args], check=True, capture_output=True)


def _analyze(path: Path, filters: str) -> str:
    """Pasa el audio por los filtros sin escribir nada y devuelve lo que FFmpeg informa."""
    return ffmpeg("-i", str(path), "-af", filters, "-f", "null", "-").stderr.decode("utf-8", "replace")


def _volume(log: str, name: str) -> float | None:
    found = re.search(rf"{name}_volume: (-?[\d.]+) dB", log)
    return float(found[1]) if found else None


def encode(wav: Path, opus: Path) -> None:
    """Recorta los silencios, iguala el volumen y escribe el Opus."""
    log = _analyze(wav, f"{TRIM},volumedetect")
    mean, peak = _volume(log, "mean"), _volume(log, "max")
    if mean is None or peak is None:
        raise ValueError("el motor no produjo sonido")
    gain = min(TARGET_MEAN_DB - mean, MAX_PEAK_DB - peak)
    part = opus.with_name(f"{opus.name}.part")
    try:
        ffmpeg(
            "-y",
            *("-i", str(wav)),
            *("-af", f"{TRIM},volume={gain:.1f}dB"),
            *("-ac", "1", "-ar", "48000"),
            *("-c:a", "libopus", "-b:a", "24k", "-vbr", "on", "-application", "voip"),
            *("-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact"),
            *("-f", "opus", str(part)),
        )
        part.replace(opus)  # al final, para que un corte no deje un audio a medias
    finally:
        part.unlink(missing_ok=True)


def measure(path: Path) -> Measure:
    log = _analyze(path, "silencedetect=noise=-45dB:d=1,volumedetect")
    peak = _volume(log, "max")
    ms = round(len(decode(path)) * 1000 / DECODE_RATE)
    return Measure(ms, float("-inf") if peak is None else peak, "silence_start" in log)


def decode(path: Path) -> np.ndarray:
    """Las muestras en mono a 16 kHz y float32."""
    raw = ffmpeg("-i", str(path), "-ac", "1", "-ar", str(DECODE_RATE), "-f", "f32le", "-").stdout
    return np.frombuffer(raw, "<f4").astype(np.float32)
