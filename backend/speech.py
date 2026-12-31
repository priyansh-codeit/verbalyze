"""Optional, local-only inference. No recording is written by the application."""

from functools import lru_cache
from threading import Lock
import os, io
from fastapi import HTTPException

lock = Lock()


@lru_cache(maxsize=1)
def model():
    from faster_whisper import WhisperModel

    return WhisperModel(os.environ["WHISPER_MODEL"], device="cpu", compute_type="int8")


def transcribe(data):
    if not os.getenv("WHISPER_MODEL"):
        raise HTTPException(404, "Transcription disabled.")
    if len(data) > 3000000:
        raise HTTPException(413, "Try a shorter take.")
    try:
        with lock:
            segments, _ = model().transcribe(
                io.BytesIO(data), beam_size=1, language="en"
            )
            cues = [{"text": s.text.strip(), "time": s.start} for s in segments]
            return {"cues": cues}
    except Exception:
        raise HTTPException(
            422, "Whisper could not transcribe this take. Type the answer instead."
        )
