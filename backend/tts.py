"""AI voice (text to speech) with Google Gemini, used when the listener's device
has no voice of its own for their language (for example Kannada on Windows).

Uses the same GEMINI_API_KEY as translation. Optional settings:
  GEMINI_TTS_MODELS=gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts,gemini-3.8-flash-lite-tts
  GEMINI_TTS_VOICE=Kore
Models that are retired or over their limit are skipped automatically.
"""
import base64
import os
import re
import struct
import threading
import time
from collections import OrderedDict

from translator import GEMINI_KEY, GEMINI_URL

TTS_MODELS = []
for _name in os.getenv(
    "GEMINI_TTS_MODELS",
    "gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts,gemini-3.8-flash-lite-tts",
).split(","):
    _name = _name.strip()
    if _name and _name not in TTS_MODELS:
        TTS_MODELS.append(_name)

TTS_VOICE = os.getenv("GEMINI_TTS_VOICE", "Kore").strip() or "Kore"

# A short, safe list of prebuilt Gemini voices the person can pick from.
# (Full list: ai.google.dev speech generation docs.) Kore/Puck cover
# "female"/"male" without letting the browser send an arbitrary string.
VOICE_CHOICES = {
    "female": "Kore",
    "male": "Puck",
}

RATE_REST = 60       # seconds to skip a model after "too many requests"
GONE_REST = 3600     # seconds to skip a model that does not exist (retired)
KEY_REST = 600       # seconds to stop trying after the key was refused
MAX_SECONDS = 25     # give up on one request after this long in total

_blocked = {}
_key_blocked_until = 0.0
_cache = OrderedDict()   # (voice, text) -> wav bytes
_cache_lock = threading.Lock()


def wav_from_pcm(pcm, rate=24000, channels=1, bits=16):
    """Wrap raw 16-bit PCM audio in a WAV header so browsers can play it."""
    byte_rate = rate * channels * bits // 8
    block = channels * bits // 8
    return (
        b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVE"
        + b"fmt " + struct.pack("<IHHIIHH", 16, 1, channels, rate, byte_rate, block, bits)
        + b"data" + struct.pack("<I", len(pcm)) + pcm
    )


def audio_from_reply(data):
    """WAV bytes from a Gemini reply (it may already be WAV, or raw PCM)."""
    candidates = data.get("candidates") or []
    if not candidates:
        reason = (data.get("promptFeedback") or {}).get("blockReason", "no answer")
        raise RuntimeError(f"no audio ({reason})")
    for part in (candidates[0].get("content") or {}).get("parts") or []:
        inline = part.get("inlineData") or part.get("inline_data")
        if inline and inline.get("data"):
            raw = base64.b64decode(inline["data"])
            if raw[:4] == b"RIFF":
                return raw
            mime = inline.get("mimeType") or inline.get("mime_type") or ""
            found = re.search(r"rate=(\d+)", mime)
            return wav_from_pcm(raw, int(found.group(1)) if found else 24000)
    raise RuntimeError("no audio in the answer")


def _error_text(resp):
    try:
        return str(resp.json()["error"]["message"])[:150]
    except Exception:
        return (resp.text or "")[:150]


def synthesize_speech(text, voice=None):
    """Returns WAV bytes for `text`. `voice` is "male" or "female" (or None
    for the default). Raises RuntimeError with a readable reason."""
    global _key_blocked_until
    text = (text or "").strip()[:300]
    if not text:
        raise RuntimeError("nothing to say")
    if not GEMINI_KEY:
        raise RuntimeError("GEMINI_API_KEY is not set")
    if time.time() < _key_blocked_until:
        raise RuntimeError("Gemini key was refused recently")

    voice_name = VOICE_CHOICES.get((voice or "").strip().lower(), TTS_VOICE)
    cache_key = (voice_name, text)
    with _cache_lock:
        if cache_key in _cache:
            _cache.move_to_end(cache_key)
            return _cache[cache_key]

    import requests

    body = {
        "contents": [{"parts": [{"text": text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}},
        },
    }
    headers = {"x-goog-api-key": GEMINI_KEY, "Content-Type": "application/json"}

    started = time.time()
    problems = []
    for model in TTS_MODELS:
        if time.time() < _blocked.get(model, 0):
            continue
        if time.time() - started > MAX_SECONDS:
            problems.append("took too long")
            break
        try:
            resp = requests.post(GEMINI_URL.format(model=model), headers=headers, json=body, timeout=20)
        except Exception as err:
            problems.append(f"{model}: {type(err).__name__}")
            continue

        code = resp.status_code
        if code == 200:
            try:
                wav = audio_from_reply(resp.json())
            except Exception as err:
                problems.append(f"{model}: {err}")
                continue
            with _cache_lock:
                _cache[cache_key] = wav
                while len(_cache) > 40:
                    _cache.popitem(last=False)
            return wav
        if code in (401, 403):
            _key_blocked_until = time.time() + KEY_REST
            raise RuntimeError(f"Gemini {code}: key refused. {_error_text(resp)}")
        if code == 429:
            _blocked[model] = time.time() + RATE_REST
            problems.append(f"{model}: too many requests")
        elif code in (400, 404):
            _blocked[model] = time.time() + GONE_REST
            problems.append(f"{model}: {code} {_error_text(resp)}")
        else:
            problems.append(f"{model}: {code}")

    raise RuntimeError("Gemini voice: " + (" | ".join(problems) or "all models are resting"))