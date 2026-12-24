/**
 * Key themes: the short word groups that many survey responses repeat.
 *
 * The ICCC+ slide used to show one long comment from a single survey as a
 * topic's "key highlight". Piden asked for a few words that come back again and
 * again across many surveys instead. This file finds those words.
 *
 * A theme is counted once per survey response (unique Survey ID), so a long
 * comment that says "on time" three times still counts as one response.
 */

import type { SentimentType } from '../types';

export interface KeyTheme {
  /** The words, as shown on the slide, e.g. "delivered on time". */
  phrase: string;
  /** How many different survey responses say it. */
  count: number;
  /** Every response that says it: its Survey ID and the customer's full comment. */
  examples: ThemeExample[];
}

export interface ThemeExample {
  surveyId: string;
  text: string;
}

export interface ThemeSource {
  surveyId?: string;
  id?: string;
  phrase?: string;
  comment?: string;
  sentiment: SentimentType;
}

export type ThemePolarity = 'positive' | 'negative' | 'any';

/** Words that carry no meaning on their own. They may sit inside a theme ("on time") but never start or end one. */
const STOP_WORDS = new Set(
  (
    'a an the and or but so if then than that this these those there here it its it\'s is are was were be been being ' +
    'am do does did doing have has had having i me my we our us you your he she they them their his her ' +
    'to of in on at by for with from as into about over after before up down out off again also just only ' +
    'very really quite too more most much many some any all each every other such own same can could would should will ' +
    'shall may might must not no nor yes ok okay please thank thanks however although though because while when where ' +
    'which who whom what how why always never still even ever well get got make made let one two three overall ' +
    'dhl express cambodia company team customer customers time times rate rating number score give giving gave ' +
    'like im ive dont didnt cant wont isnt wasnt etc'
  ).split(/\s+/),
);

/** Common words that only mean something next to another word ("good service", not "service"). */
const NOT_ALONE = new Set(
  (
    'service good great nice best excellent shipment package parcel item delivered delivery deliver pickup ' +
    'satisfied happy process experience staff people support thing way like use used using provide provided ' +
    'handled handle ensuring high low'
  ).split(/\s+/),
);

/** Linking words allowed in the middle of a three-word theme ("smooth and fast"). */
const LINKS = new Set(['and', 'to', 'of', 'with', 'for']);

/** Words that end in "s" but are not plurals. */
const NOT_PLURAL = new Set(['customs', 'process', 'news', 'express', 'address', 'business', 'always', 'thanks', 'series']);

/** Words that look like stop words but make a theme on their own. */
const KEEP_SHORT = new Set(['fast', 'slow', 'late', 'kind', 'easy', 'help', 'fee', 'tax', 'app', 'sms', 'pod']);

/** Spelling the surveys often use, folded so the same idea is counted together. */
const FOLD: [RegExp, string][] = [
  // "price is high", "cost too high", "expensive" → one idea: "high price"
  [/\b(?:prices?|costs?|rates?|charges?|fees?|tariffs?)\s+(?:(?:is|are|was|were|seems?|a|bit|little|too|very|so|quite|really|rather|kind|of)\s+)*(?:high|expensive|costly)\b/g, ' high price '],
  [/\b(?:high|expensive|costly)\s+(?:prices?|costs?|rates?|charges?|fees?|tariffs?)\b/g, ' high price '],
  [/\b(?:expensive|costly|pricey|overpriced)\b/g, ' high price '],
  [/\bpu\s*\/\s*del\b/g, ' pickup delivery '],
  [/\bon[\s-]+timed?\b/g, ' on-time '],
  [/\bin[\s-]+time\b/g, ' on-time '],
  [/\bdoor[\s-]+to[\s-]+door\b/g, ' door-to-door '],
  [/\bcustom\s+clearance\b/g, ' customs clearance '],
  [/\bcustoms?\s+duty\b/g, ' customs duty '],
  [/\bcouriers?\b/g, ' courier '],
  [/\bsatisf(?:ying|ied|y)\b/g, ' satisfied '],
  [/\bdissatisf(?:ying|ied|y)\b/g, ' dissatisfied '],
  [/\bfriendlys?\b/g, ' friendly '],
];

const DISPLAY: Record<string, string> = {
  'on-time': 'on time',
  'door-to-door': 'door to door',
};

/** Light singular form: "shipments" → "shipment", "taxes" → "tax", "fees" → "fee". */
function singular(word: string): string {
  if (word.length <= 3 || NOT_PLURAL.has(word)) return word;
  if (/(ss|us|is|ous)$/.test(word)) return word;
  if (/(x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  let t = ` ${text.toLowerCase()} `;
  for (const [re, to] of FOLD) t = t.replace(re, to);
  return t
    .replace(/[’']/g, '')
    .replace(/[^a-z\-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(w => (w.includes('-') ? w : singular(w)));
}

function isContent(word: string): boolean {
  if (STOP_WORDS.has(word)) return false;
  if (word.length < 3 && !KEEP_SHORT.has(word)) return false;
  return true;
}

function matchesPolarity(s: SentimentType, polarity: ThemePolarity): boolean {
  if (polarity === 'any') return true;
  if (polarity === 'positive') return s === 'POSITIVE' || s === 'STRONGLY_POSITIVE';
  return s === 'NEGATIVE'; // uploads map STRONGLY_NEGATIVE to NEGATIVE
}

/**
 * The themes most repeated across the given responses.
 *
 * Word groups of 1–3 words are counted per response; a group must start and end
 * with a meaningful word. Longer groups are preferred when they are almost as
 * common, and a theme that is part of one already picked is skipped, so the
 * list reads "good service, delivered on time" and not "good service, service".
 */
export function keyThemes(
  records: ThemeSource[],
  polarity: ThemePolarity = 'any',
  limit = 5,
): KeyTheme[] {
  // gram -> set of response keys
  const seen = new Map<string, Set<string>>();
  // response key -> the fullest text we have for it (the whole comment, else the phrase)
  const texts = new Map<string, string>();

  for (const r of records) {
    if (!matchesPolarity(r.sentiment, polarity)) continue;
    const text = (r.phrase && r.phrase !== 'Invitation survey comment' ? r.phrase : r.comment) || '';
    if (!text.trim()) continue;
    const key = r.surveyId || r.id || text;
    const full = (r.comment || '').trim() || text.trim();
    if (full.length > (texts.get(key)?.length ?? 0)) texts.set(key, full);
    const words = tokenize(text);

    for (let n = 1; n <= 3; n++) {
      for (let i = 0; i + n <= words.length; i++) {
        const gram = words.slice(i, i + n);
        if (!isContent(gram[0]) || !isContent(gram[n - 1])) continue;
        if (n === 1 && NOT_ALONE.has(gram[0])) continue;
        if (n === 3 && !isContent(gram[1]) && !LINKS.has(gram[1])) continue;
        if (new Set(gram).size < gram.length) continue; // "service service"
        const g = gram.join(' ');
        let set = seen.get(g);
        if (!set) seen.set(g, (set = new Set()));
        set.add(key);
      }
    }
  }

  const candidates = [...seen.entries()]
    .map(([gram, set]) => ({ gram, count: set.size, words: gram.split(' '), keys: [...set] }))
    .filter(c => c.count > 0);
  if (candidates.length === 0) return [];

  const top = Math.max(...candidates.map(c => c.count));
  // A theme must come back at least twice when anything does; otherwise take what there is.
  const minCount = top >= 2 ? 2 : 1;

  // Longer groups win when they are nearly as common as their shorter parts.
  const weight = (c: { count: number; words: string[] }) => c.count * (1 + 0.6 * (c.words.length - 1));

  const ranked = candidates
    .filter(c => c.count >= minCount)
    .sort((a, b) => weight(b) - weight(a) || b.count - a.count || a.gram.localeCompare(b.gram));

  const picked: typeof ranked = [];
  // Two themes overlap when one holds the other, or they share two meaningful words.
  const overlaps = (a: string[], b: string[]) => {
    if (a.every(w => b.includes(w)) || b.every(w => a.includes(w))) return true;
    return a.filter(w => isContent(w) && b.includes(w)).length >= 2;
  };

  for (const c of ranked) {
    if (picked.length >= limit) break;
    if (picked.some(p => overlaps(p.words, c.words))) continue;
    picked.push(c);
  }

  return picked
    .sort((a, b) => b.count - a.count)
    .map(c => ({
      phrase: c.words.map(w => DISPLAY[w] || w).join(' '),
      count: c.count,
      examples: c.keys.map(k => ({ surveyId: k, text: texts.get(k) || '' })),
    }));
}

/** Number of different survey responses among these records that match the polarity. */
export function responsesWith(records: ThemeSource[], polarity: ThemePolarity = 'any'): number {
  const keys = new Set<string>();
  for (const r of records) {
    if (matchesPolarity(r.sentiment, polarity)) keys.add(r.surveyId || r.id || '');
  }
  keys.delete('');
  return keys.size;
}
