import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AnswerQuestion, ContentBank, Scenario, SoundItem } from '../shared/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

export class Content {
  readonly bank: ContentBank;
  private q = new Map<string, AnswerQuestion>();
  private s = new Map<string, Scenario>();
  private p = new Map<string, SoundItem>();

  constructor(bank?: ContentBank) {
    this.bank = bank ?? JSON.parse(fs.readFileSync(path.join(here, 'content', 'bank.json'), 'utf8'));
    for (const x of this.bank.questions) this.q.set(x.id, x);
    for (const x of this.bank.scenarios) this.s.set(x.id, x);
    for (const x of this.bank.sounds) this.p.set(x.id, x);
  }
  question(id: string) {
    return this.q.get(id) ?? null;
  }
  scenario(id: string) {
    return this.s.get(id) ?? null;
  }
  sound(id: string) {
    return this.p.get(id) ?? null;
  }
}
