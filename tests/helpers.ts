export const RATE = 16000;

export function silence(sec: number): Float32Array {
  const n = Math.round(sec * RATE);
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = (Math.random() - 0.5) * 0.002;
  return a;
}

export function tone(sec: number, hz = 180, amp = 0.3): Float32Array {
  const n = Math.round(sec * RATE);
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    a[i] = amp * (0.8 + 0.2 * Math.sin(2 * Math.PI * 3 * t)) * Math.sin(2 * Math.PI * hz * t);
  }
  return a;
}

export function concat(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function wav(samples: Float32Array, rate = RATE): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}

/** Build a multipart/form-data body with a `metrics` field and an `audio` file. */
export function multipart(audio: Buffer, metrics: unknown) {
  const boundary = '----vptest' + Math.random().toString(16).slice(2);
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="metrics"\r\n\r\n${JSON.stringify(metrics)}\r\n` +
      `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="a.wav"\r\nContent-Type: audio/wav\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { payload: Buffer.concat([head, audio, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}
