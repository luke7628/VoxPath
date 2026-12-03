// Generates a spoken test answer (with deliberate learner errors) via Gemini TTS -> tests/fixtures/answer.wav
// Usage: node scripts/make-fixture.mjs
import 'dotenv/config';
import fs from 'node:fs';
const text = "Um, I think the council should invest more in digital inclusion. Because, er, many older residents in Burwood they don't have the skill to use online services. For example my neighbour, she need help to book a appointment online every time. So... I think it is very important for the community.";
const models = ['gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'];
for (const model of models) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Say this slowly and hesitantly, like a non-native speaker thinking while talking, with natural pauses: ${text}` }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } },
      }),
    });
    const j = await r.json();
    const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
    if (!part) { console.log(model, r.status, j.error?.message?.slice(0, 100)); if (r.status === 503) { await new Promise((s) => setTimeout(s, 3000)); continue; } break; }
    let pcm = Buffer.from(part.inlineData.data, 'base64');
    if (pcm.slice(0, 4).toString() === 'RIFF') { fs.writeFileSync('tests/fixtures/answer.wav', pcm); console.log('ok', model, 'wav'); process.exit(0); }
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType)?.[1] ?? 24000);
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
    h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
    h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync('tests/fixtures/answer.wav', Buffer.concat([h, pcm]));
    console.log('ok', model, part.inlineData.mimeType, (pcm.length / rate / 2).toFixed(1) + 's');
    process.exit(0);
  }
}
process.exit(1);
