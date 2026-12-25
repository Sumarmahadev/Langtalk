// Languages supported for subtitles/translation.
//   code   : used by the backend (must match backend/translator.py)
//   speech : BCP-47 tag used by the browser's speech recognition
export const LANGUAGES = [
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ", speech: "kn-IN" },
  { code: "hi", name: "Hindi", native: "हिन्दी", speech: "hi-IN" },
  { code: "en", name: "English", native: "English", speech: "en-IN" },
  { code: "ta", name: "Tamil", native: "தமிழ்", speech: "ta-IN" },
  { code: "te", name: "Telugu", native: "తెలుగు", speech: "te-IN" },
  { code: "mr", name: "Marathi", native: "मराठी", speech: "mr-IN" },
];

export function getLanguage(code) {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES.find((l) => l.code === "en");
}