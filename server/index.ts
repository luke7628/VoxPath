import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { openDb } from './db.ts';
import { Content } from './content.ts';
import { Repo } from './repo.ts';
import { createProviders } from './providers/index.ts';
import { buildApp } from './app.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.resolve(root, process.env.DATA_DIR || './data');
const db = openDb(dataDir);
const repo = new Repo(db, new Content(), path.join(dataDir, 'audio'));
const providers = createProviders({
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL,
  geminiSttModel: process.env.GEMINI_STT_MODEL,
  geminiFallbacks: process.env.GEMINI_FALLBACK_MODELS,
  stt: process.env.STT_PROVIDER,
  llm: process.env.LLM_PROVIDER,
});

const app = await buildApp({ repo, providers, providerStatus: providers.status, logger: true });

// In production, serve the built web app from /dist.
const dist = path.join(root, 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(dist)) {
  await app.register(fastifyStatic, { root: dist });
  app.setNotFoundHandler((req, reply) => (req.url.startsWith('/api') ? reply.status(404).send({ error: 'Not found' }) : reply.sendFile('index.html')));
}

const port = Number(process.env.API_PORT || 8787);
// Bind to localhost only: personal data must not be exposed on the network.
await app.listen({ port, host: '127.0.0.1' });
console.log(`VoxPath API on http://localhost:${port}  (AI: ${providers.status.demo ? 'DEMO MODE' : providers.status.llm})`);
