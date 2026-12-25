"""Free translation for Langtalk.

Choose the provider with TRANSLATOR in backend/.env:

  TRANSLATOR=google       (default) free `deep-translator` library (Google Translate).
                          No key, no account. Needs internet.
  TRANSLATOR=nllb         Meta's open-source NLLB-200 AI model, runs on YOUR laptop.
                          pip install transformers sentencepiece torch
  TRANSLATOR=indictrans2  AI4Bharat IndicTrans2, open-source AI made for Indian languages.
                          pip install transformers sentencepiece torch IndicTransToolkit

translate_text() never raises: if translation fails it returns the original
text with ok=False, so a call is never interrupted by a translation problem.
"""
import os
import threading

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
def _translate_google(text, src, dst):
    from deep_translator import GoogleTranslator

    return GoogleTranslator(source=src, target=dst).translate(text)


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
    "google": _translate_google,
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


if PROVIDER in ("nllb", "indictrans2"):
    threading.Thread(target=_preload, daemon=True).start()
    