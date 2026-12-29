// AI voice: plays audio made by the server (Gemini) when this device has no voice
// of its own for the listener's language. Lines are played one after another.
import { API_URL } from "./config";

let chain = Promise.resolve();
let generation = 0;
let current = null;

async function playOne(text, gen, voice) {
  if (gen !== generation) return;
  const res = await fetch(`${API_URL}/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice }),
  });
  if (!res.ok) throw new Error(`voice server answered ${res.status}`);
  const blob = await res.blob();
  if (gen !== generation) return;

  const url = URL.createObjectURL(blob);
  try {
    await new Promise((resolve, reject) => {
      const audio = new Audio(url);
      current = audio;
      audio.onended = resolve;
      audio.onerror = () => reject(new Error("could not play the audio"));
      audio.play().catch(reject);
    });
  } finally {
    URL.revokeObjectURL(url);
    current = null;
  }
}

// Resolves to true when the line was spoken, false when it could not be.
// voice: "male" or "female" (optional; the server picks a default voice otherwise).
export function playAiVoice(text, voice) {
  const gen = generation;
  const job = chain.then(() => playOne(text, gen, voice)).then(
    () => true,
    (err) => {
      console.warn("AI voice:", err.message || err);
      return false;
    }
  );
  chain = job;
  return job;
}

// Stop the current line and forget the waiting ones.
export function stopAiVoice() {
  generation += 1;
  if (current) {
    const audio = current;
    audio.pause();
    if (audio.onended) audio.onended();
  }
}