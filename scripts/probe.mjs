import 'dotenv/config';
import fs from 'node:fs';
const wav = fs.readFileSync('tests/fixtures/answer.wav').toString('base64');
for (const model of process.argv.slice(2)) {
  const t0 = Date.now();
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(90000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: 'audio/wav', data: wav } }, { text: 'Transcribe this English speech verbatim, keep fillers and errors. Output only the transcript.' }] }], generationConfig: { temperature: 0 } }),
    });
    const j = await r.json();
    console.log(model, r.status, ((Date.now() - t0) / 1000).toFixed(1) + 's', (j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? j.error?.message ?? '').slice(0, 160));
  } catch (e) { console.log(model, 'ERR', ((Date.now() - t0) / 1000).toFixed(1) + 's', e.name); }
}
