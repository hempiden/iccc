/**
 * The in-browser AI step of concern grouping (see concerns.ts).
 *
 * A small sentence model (all-MiniLM-L6-v2, ~23 MB, served from this site under
 * /models/) turns each sentence into numbers that capture its meaning. A comment
 * joins a concern when one of its sentences means nearly the same as one of the
 * concern's example sentences. Everything runs on the computer: comments are
 * never sent anywhere.
 *
 * If the model can't load (old browser, files missing) the rules in concerns.ts
 * still group the comments; nothing breaks.
 */

import { CONCERNS, type AiMatches } from './concerns';

/** How close in meaning a sentence must be to a concern's example (cosine, 0–1). */
export const MATCH_AT = 0.58;

type Embed = (texts: string[]) => Promise<number[][]>;

let embedder: Promise<Embed | null> | null = null;
const cache = new Map<string, number[]>();

function loadEmbedder(): Promise<Embed | null> {
  if (!embedder) {
    embedder = (async () => {
      try {
        const t = await import('@huggingface/transformers');
        t.env.allowRemoteModels = false; // only this site's copy, never a third-party host
        t.env.allowLocalModels = true;
        t.env.localModelPath = '/models/';
        const wasm = t.env.backends.onnx.wasm;
        if (wasm) wasm.wasmPaths = '/ort/';
        const extract = await t.pipeline('feature-extraction', 'all-MiniLM-L6-v2', { dtype: 'q8' });
        return async (texts: string[]) => {
          const out = await extract(texts, { pooling: 'mean', normalize: true });
          return out.tolist() as number[][];
        };
      } catch (err) {
        console.warn('Concern AI model not available; using rules only.', err);
        return null;
      }
    })();
  }
  return embedder;
}

async function embedAll(embed: Embed, texts: string[]): Promise<number[][]> {
  const missing = [...new Set(texts.filter(t => !cache.has(t)))];
  for (let i = 0; i < missing.length; i += 32) {
    const batch = missing.slice(i, i + 32);
    const vecs = await embed(batch);
    batch.forEach((t, j) => cache.set(t, vecs[j]));
  }
  return texts.map(t => cache.get(t)!);
}

const dot = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** A comment split into short sentences / clauses, the size the model reads best. */
export function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+|;\s*|,\s*(?:but|however|and then|so)\s+/i)
    .map(s => s.trim())
    .filter(s => s.split(/\s+/).length >= 3)
    .slice(0, 12);
}

export interface AiInput {
  key: string;
  text: string;
  polarity: 'positive' | 'negative';
}

/**
 * Concern ids per response, by meaning. Resolves to null when the model can't
 * run, so callers keep the rule-only grouping.
 */
export async function matchConcerns(inputs: AiInput[]): Promise<AiMatches | null> {
  const embed = await loadEmbedder();
  if (!embed) return null;

  const examples = CONCERNS.flatMap(c => c.examples.map(e => ({ id: c.id, polarity: c.polarity, text: e })));
  const exVecs = await embedAll(embed, examples.map(e => e.text));

  const result: AiMatches = new Map();
  for (const input of inputs) {
    const sents = sentencesOf(input.text);
    if (sents.length === 0) continue;
    const vecs = await embedAll(embed, sents);
    const best = new Map<string, number>();
    examples.forEach((ex, i) => {
      if (ex.polarity !== input.polarity) return;
      for (const v of vecs) {
        const s = dot(v, exVecs[i]);
        if (s > (best.get(ex.id) ?? 0)) best.set(ex.id, s);
      }
    });
    const ids = [...best.entries()].filter(([, s]) => s >= MATCH_AT).map(([id]) => id);
    if (ids.length) result.set(input.key, ids);
  }
  return result;
}
