/**
 * Reference speech via the browser's built-in speechSynthesis (offline on most
 * systems, no data leaves the device). Prefers an Australian English voice.
 */

export function voices(): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
}

export function pickVoice(preferred = ''): SpeechSynthesisVoice | null {
  const vs = voices();
  if (!vs.length) return null;
  return (
    vs.find((v) => v.name === preferred) ??
    vs.find((v) => v.lang.toLowerCase() === 'en-au') ??
    vs.find((v) => v.lang.toLowerCase() === 'en-gb') ??
    vs[0]
  );
}

export function hasAustralianVoice() {
  return voices().some((v) => v.lang.toLowerCase() === 'en-au');
}

export function speak(text: string, opts: { rate?: number; voice?: string; onEnd?: () => void } = {}) {
  if (!('speechSynthesis' in window)) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(opts.voice);
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else u.lang = 'en-AU';
  u.rate = opts.rate ?? 1;
  if (opts.onEnd) u.onend = opts.onEnd;
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/** Voices load asynchronously in Chrome; call once at startup. */
export function warmVoices(cb?: () => void) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener?.('voiceschanged', () => cb?.());
}
