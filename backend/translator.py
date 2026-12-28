"""Free translation for Langtalk.

Choose the provider with TRANSLATOR in backend/.env:

  TRANSLATOR=google       (default) free `deep-translator` library (Google Translate).
                          No key, no account. Needs internet. If Google says "too many
                          requests", it rests for 2 minutes and the free MyMemory
                          service is used meanwhile.
  TRANSLATOR=azure        Microsoft Azure Translator (free F0 tier: 2 million characters a
                          month). Needs a key in backend/.env:
                            AZURE_TRANSLATOR_KEY=...
                            AZURE_TRANSLATOR_REGION=...   (e.g. centralindia)
                          If Azure fails or the monthly free quota is used up, it falls
                          back to Google Translate and then MyMemory, so calls keep working.
  TRANSLATOR=nllb         Meta's open-source NLLB-200 AI model, runs on YOUR laptop.
                          pip install transformers sentencepiece torch
  TRANSLATOR=indictrans2  AI4Bharat IndicTrans2, open-source AI made for Indian languages.
                          pip install transformers sentencepiece torch IndicTransToolkit

translate_text() never raises: if translation fails it returns the original
text with ok=False, so a call is never interrupted by a translation problem.
"""
import os
import threading
import time

SUPPORTED_LANGUAGES = {"en", "hi", "kn", "ta", "te", "mr"}

PROVIDER = os.getenv("TRANSLATOR", "google").strip().lower()

# Flores-style language codes, used by both NLLB and IndicTrans2
LANG_CODES = {
    "en": "eng_Latn",
    "hi": "hin_Deva",
    "kn": "kan_Knda",
    "ta": "tam_Taml",
    "te": "tel_Telu",
    "mr": "mar_Deva",
}
NLLB_CODES = LANG_CODES  # kept for older imports

_lock = threading.RLock()
_nllb = None
_indic = {}   # model name -> (tokenizer, model)
_indic_processor = None
_cache = {}


# ---------- provider 1: Google Translate through deep-translator ----------
GOOGLE_REST = 120  # seconds to leave Google alone after "too many requests"
_google_lock = threading.Lock()
_google_last_call = 0.0
_google_blocked_until = 0.0

# MyMemory (free, no key) uses region codes
MYMEMORY_CODES = {
    "en": "en-GB",
    "hi": "hi-IN",
    "kn": "kn-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "mr": "mr-IN",
}


def _translate_google(text, src, dst):
    global _google_last_call, _google_blocked_until
    if time.time() < _google_blocked_until:
        raise RuntimeError("Google is resting after 'too many requests'")

    with _google_lock:  # keep to about 4 requests per second
        wait = 0.25 - (time.time() - _google_last_call)
        if wait > 0:
            time.sleep(wait)
        _google_last_call = time.time()

    from deep_translator import GoogleTranslator

    try:
        return GoogleTranslator(source=src, target=dst).translate(text)
    except Exception as err:
        if type(err).__name__ == "TooManyRequests" or "too many requests" in str(err).lower():
            _google_blocked_until = time.time() + GOOGLE_REST
        raise


def _translate_mymemory(text, src, dst):
    from deep_translator import MyMemoryTranslator

    result = MyMemoryTranslator(
        source=MYMEMORY_CODES[src], target=MYMEMORY_CODES[dst]
    ).translate(text)
    if result and result.upper().startswith("MYMEMORY WARNING"):
        raise RuntimeError("MyMemory daily free limit reached")
    return result


def _translate_google_with_backup(text, src, dst):
    try:
        return _translate_google(text, src, dst)
    except Exception as first:
        try:
            return _translate_mymemory(text, src, dst)
        except Exception as second:
            raise RuntimeError(f"Google: {first} | MyMemory: {second}")


# ---------- provider: Microsoft Azure Translator (free F0 tier) ----------
AZURE_KEY = os.getenv("AZURE_TRANSLATOR_KEY", "").strip()
AZURE_REGION = os.getenv("AZURE_TRANSLATOR_REGION", "").strip()
AZURE_ENDPOINT = (
    os.getenv("AZURE_TRANSLATOR_ENDPOINT", "https://api.cognitive.microsofttranslator.com")
    .strip()
    .rstrip("/")
)
AZURE_REST = 600  # seconds to leave Azure alone after a quota / key error
_azure_blocked_until = 0.0


def _translate_azure(text, src, dst):
    global _azure_blocked_until
    if not AZURE_KEY:
        raise RuntimeError("AZURE_TRANSLATOR_KEY is not set in backend/.env")
    if time.time() < _azure_blocked_until:
        raise RuntimeError("Azure is resting after a quota or key error")

    import requests

    headers = {
        "Ocp-Apim-Subscription-Key": AZURE_KEY,
        "Content-Type": "application/json; charset=UTF-8",
    }
    if AZURE_REGION:  # needed for regional resources (the usual case)
        headers["Ocp-Apim-Subscription-Region"] = AZURE_REGION

    resp = requests.post(
        f"{AZURE_ENDPOINT}/translate",
        params={"api-version": "3.0", "from": src, "to": dst},
        headers=headers,
        json=[{"Text": text}],
        timeout=8,
    )
    if resp.status_code in (401, 403, 429):
        # 401 = wrong key/region, 403 = free quota used up, 429 = too fast
        _azure_blocked_until = time.time() + AZURE_REST
        hint = {
            401: "key or region is wrong",
            403: "free monthly quota is probably used up",
            429: "too many requests",
        }[resp.status_code]
        raise RuntimeError(f"Azure {resp.status_code}: {hint}")
    resp.raise_for_status()
    return resp.json()[0]["translations"][0]["text"]


def _translate_azure_with_backup(text, src, dst):
    try:
        return _translate_azure(text, src, dst)
    except Exception as first:
        try:
            return _translate_google_with_backup(text, src, dst)
        except Exception as second:
            raise RuntimeError(f"Azure: {first} | {second}")


# ---------- provider 2: NLLB-200 open-source AI model, run locally ----------
def _get_nllb():
    global _nllb
    with _lock:
        if _nllb is None:
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

            name = os.getenv("NLLB_MODEL", "facebook/nllb-200-distilled-600M")
            print(f"⏳ Loading translation model {name} (first time downloads ~2.5 GB)...")
            tokenizer = AutoTokenizer.from_pretrained(name)
            model = AutoModelForSeq2SeqLM.from_pretrained(name)
            model.eval()
            _nllb = (tokenizer, model)
            print("✅ Translation model ready")
        return _nllb


def _translate_nllb(text, src, dst):
    import torch

    tokenizer, model = _get_nllb()
    with _lock:  # the tokenizer keeps the source language as state
        tokenizer.src_lang = LANG_CODES[src]
        inputs = tokenizer(text, return_tensors="pt")
        with torch.no_grad():
            output = model.generate(
                **inputs,
                forced_bos_token_id=tokenizer.convert_tokens_to_ids(LANG_CODES[dst]),
                max_new_tokens=200,
                num_beams=2,
            )
        return tokenizer.batch_decode(output, skip_special_tokens=True)[0]


# ---------- provider 3: IndicTrans2 (AI4Bharat), run locally ----------
def indic_model_name(src, dst):
    """Which IndicTrans2 model handles this direction."""
    if src == "en":
        return os.getenv("INDICTRANS2_EN_INDIC", "ai4bharat/indictrans2-en-indic-dist-200M")
    if dst == "en":
        return os.getenv("INDICTRANS2_INDIC_EN", "ai4bharat/indictrans2-indic-en-dist-200M")
    return os.getenv("INDICTRANS2_INDIC_INDIC", "ai4bharat/indictrans2-indic-indic-dist-320M")


def _get_indic(name):
    global _indic_processor
    with _lock:
        if name not in _indic:
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

            print(f"⏳ Loading {name} (first time it downloads the model)...")
            tokenizer = AutoTokenizer.from_pretrained(name, trust_remote_code=True)
            model = AutoModelForSeq2SeqLM.from_pretrained(name, trust_remote_code=True)
            model.eval()
            _indic[name] = (tokenizer, model)
            print(f"✅ {name} ready")
        if _indic_processor is None:
            from IndicTransToolkit.processor import IndicProcessor

            _indic_processor = IndicProcessor(inference=True)
        return _indic[name]


def _translate_indictrans2(text, src, dst):
    import torch

    tokenizer, model = _get_indic(indic_model_name(src, dst))
    src_code, dst_code = LANG_CODES[src], LANG_CODES[dst]
    with _lock:
        batch = _indic_processor.preprocess_batch([text], src_lang=src_code, tgt_lang=dst_code)
        inputs = tokenizer(
            batch,
            truncation=True,
            padding="longest",
            return_tensors="pt",
            return_attention_mask=True,
        )
        options = dict(min_length=0, max_length=256, num_beams=4, num_return_sequences=1)
        with torch.no_grad():
            try:
                output = model.generate(**inputs, use_cache=True, **options)
            except Exception:
                # some transformers versions break the model's cache code
                output = model.generate(**inputs, use_cache=False, **options)
        decoded = tokenizer.batch_decode(
            output, skip_special_tokens=True, clean_up_tokenization_spaces=True
        )
        return _indic_processor.postprocess_batch(decoded, lang=dst_code)[0]


PROVIDERS = {
    "google": _translate_google_with_backup,
    "azure": _translate_azure_with_backup,
    "nllb": _translate_nllb,
    "indictrans2": _translate_indictrans2,
}


# ---------- public function ----------
def translate_text(text, src, dst):
    """Returns (translated_text, ok)."""
    text = (text or "").strip()
    if not text or src == dst:
        return text, True
    if src not in SUPPORTED_LANGUAGES or dst not in SUPPORTED_LANGUAGES:
        return text, False

    key = (text, src, dst, PROVIDER)
    if key in _cache:
        return _cache[key], True

    try:
        result = PROVIDERS.get(PROVIDER, _translate_google)(text, src, dst)
    except Exception as err:  # network down, rate limit, model missing...
        print(f"⚠️ Translation failed ({PROVIDER}): {err}")
        return text, False

    result = (result or "").strip()
    if not result:
        return text, False

    if len(_cache) > 500:
        _cache.clear()
    _cache[key] = result
    return result, True


def _preload():
    """Load the AI model in the background so the first caption is not delayed."""
    try:
        if PROVIDER == "nllb":
            _get_nllb()
        elif PROVIDER == "indictrans2":
            # the three models are loaded on first use of each direction
            _get_indic(indic_model_name("en", "kn"))
    except Exception as err:
        print(f"⚠️ Could not preload translation model: {err}")


if PROVIDER == "azure" and not AZURE_KEY:
    print("⚠️ TRANSLATOR=azure but AZURE_TRANSLATOR_KEY is empty - using Google/MyMemory instead")

if PROVIDER in ("nllb", "indictrans2"):
    threading.Thread(target=_preload, daemon=True).start()