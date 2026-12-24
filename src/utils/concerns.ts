/**
 * Customer concerns: survey comments grouped by what they MEAN, not by the
 * words they share.
 *
 * Piden (2026-12-24): counting a repeated word ("charge 3", "decided 2") tells
 * nobody what customers think. Group comments by meaning instead, e.g. every
 * comment that complains the clearance tax was too high goes under
 * "High duty and tax charges", however it is worded.
 *
 * Each concern has:
 *  - cues: patterns that clearly say it (rules, always on, run on the computer);
 *  - examples: plain sentences that say it, which the in-browser AI model
 *    (concernAi.ts) compares each comment with, so wording the rules don't know
 *    still lands in the right group.
 *
 * Survey comments never leave the computer: both the rules and the model run in
 * the browser.
 */

import type { SentimentType } from '../types';
import type { ThemeSource, ThemePolarity } from './keyThemes';

export interface Concern {
  id: string;
  label: string;
  polarity: 'positive' | 'negative';
  /** A broad "happy overall" group: shown only when there is room after the specific ones. */
  generic?: boolean;
  cues: RegExp[];
  examples: string[];
}

export interface ConcernGroup {
  id: string;
  /** What the customers are saying, e.g. "High duty and tax charges". */
  phrase: string;
  /** How many different survey responses say it (shown in the hover box, not on the chip). */
  count: number;
  examples: { surveyId: string; text: string }[];
  /** Patterns to mark in the comments shown on hover. */
  cues: RegExp[];
}

const TAX = '(?:tax(?:es)?|dut(?:y|ies)|vat|tariffs?|customs (?:fee|charge)s?)';
const MONEY = '(?:charges?|fees?|costs?|prices?|rates?|amount|payment|bill)';

export const CONCERNS: Concern[] = [
  // ---- What customers complain about ----
  {
    id: 'high-tax',
    label: 'High duty and tax charges',
    polarity: 'negative',
    cues: [
      new RegExp(`\\b(?:high|expensive|too much|so much|a lot of|heavy|costly|huge|big)\\b[^.!?]{0,30}\\b${TAX}`, 'i'),
      new RegExp(`\\b${TAX}\\b[^.!?]{0,40}\\b(?:high|expensive|too much|costly|heavy|huge)\\b`, 'i'),
      new RegExp(`\\b(?:high|expensive|too much)\\b[^.!?]{0,15}\\b(?:clearance|customs)\\b[^.!?]{0,15}\\b${MONEY}`, 'i'),
    ],
    examples: [
      'The duty and tax I had to pay was too high.',
      'Customs charges were very expensive for a small parcel.',
      'I paid a lot of tax to receive my shipment.',
    ],
  },
  {
    id: 'unclear-charges',
    label: 'Charges not explained or unexpected',
    polarity: 'negative',
    cues: [
      new RegExp(`\\b(?:unexpected|hidden|extra|additional|unclear|surprise|surprising|not informed|no breakdown|no explanation)\\b[^.!?]{0,30}\\b(?:${MONEY}|${TAX})`, 'i'),
      new RegExp(`\\b(?:${MONEY}|${TAX})\\b[^.!?]{0,40}\\b(?:not explained|without explanation|no explanation|unclear|not clear|didn.?t know|did not know)\\b`, 'i'),
      /\b(?:did ?n.?t|did not) know (?:i|we) (?:had|have|need(?:ed)?) to pay\b/i,
    ],
    examples: [
      'Nobody explained why I had to pay these charges.',
      'I was surprised by extra fees I did not know about.',
      'The invoice amount was not clear and had no breakdown.',
    ],
  },
  {
    id: 'clearance-complex',
    label: 'Customs clearance is too complicated',
    polarity: 'negative',
    cues: [
      /\b(?:complicat\w*|difficult|hard|confus\w*|troublesome|complex|strict|not easy)\b[^.!?]{0,40}\b(?:clearance|customs|procedures?|process)\b/i,
      /\b(?:clearance|customs|procedures?)\b[^.!?]{0,40}\b(?:complicat\w*|difficult|confus\w*|troublesome|complex|strict|too much hassle)\b/i,
      /\b(?:abandon\w*|gave up|give up)\b[^.!?]{0,40}\b(?:parcel|shipment|package)\b/i,
    ],
    examples: [
      'The customs clearance process is too complicated.',
      'Clearance procedures were so strict and confusing that I gave up on my parcel.',
      'It is hard to understand what customs needs from me.',
    ],
  },
  {
    id: 'documents',
    label: 'Too many documents or permits asked',
    polarity: 'negative',
    cues: [
      /\b(?:documents?|documentation|paperwork|permits?|licen[cs]es?|papers|forms?)\b[^.!?]{0,40}\b(?:requir\w*|need\w*|ask\w*|request\w*|many|lots?|more|again)\b/i,
      /\b(?:requir\w*|ask\w* for|request\w*|many|lots of|more)\b[^.!?]{0,25}\b(?:documents?|documentation|paperwork|permits?|licen[cs]es?|papers)\b/i,
    ],
    examples: [
      'They asked for too many supporting documents.',
      'I needed a permit and more paperwork before they released my parcel.',
      'Customs kept requesting additional documents.',
    ],
  },
  {
    id: 'clearance-slow',
    label: 'Parcel held in customs too long',
    polarity: 'negative',
    cues: [
      /\b(?:clearance|customs|held|hold|stuck|on hold)\b[^.!?]{0,40}\b(?:long|slow|delay\w*|days|weeks?|waiting|wait)\b/i,
      /\b(?:delay\w*|long time|waited)\b[^.!?]{0,30}\b(?:clearance|customs)\b/i,
    ],
    examples: [
      'My parcel was stuck in customs for many days.',
      'Clearance took too long.',
      'The shipment was on hold at customs for a week.',
    ],
  },
  {
    id: 'late',
    label: 'Delivery was late',
    polarity: 'negative',
    cues: [
      /\b(?:late|delay\w*|slow|took (?:too |so )?long|not on[ -]?time|behind schedule)\b[^.!?]{0,30}\b(?:deliver\w*|arriv\w*|parcel|shipment|package|transit)\b/i,
      /\b(?:deliver\w*|arriv\w*|parcel|shipment|package)\b[^.!?]{0,30}\b(?:late|delay\w*|slow|took (?:too |so )?long|not on[ -]?time)\b/i,
    ],
    examples: [
      'The delivery arrived late.',
      'My shipment was delayed for several days.',
      'It took too long for the package to arrive.',
    ],
  },
  {
    id: 'phone-only',
    label: 'Information only by phone, nothing in writing',
    polarity: 'negative',
    cues: [
      /\b(?:phone|call(?:ed|s)?|calling)\b[^.!?]{0,80}\b(?:in writing|written|writing|email|record|documentation for reference)\b/i,
      /\b(?:no|without|never)\b[^.!?]{0,15}\b(?:written|in writing|email confirmation)\b/i,
    ],
    examples: [
      'They only told me by phone and never sent anything in writing.',
      'I asked for written documentation but they kept calling me instead.',
      'There was no email confirming the amount to pay.',
    ],
  },
  {
    id: 'hard-to-reach',
    label: 'Hard to reach DHL or slow replies',
    polarity: 'negative',
    cues: [
      /\b(?:no|never|did ?n.?t|did not|not)\b[^.!?]{0,10}\b(?:repl\w*|respon\w*|answer\w*|call(?:ed)? back|get back)\b/i,
      /\b(?:could ?n.?t|could not|can.?t|cannot|hard to|difficult to|unable to)\b[^.!?]{0,10}\b(?:reach|contact|get through|talk to)\b/i,
      /\bslow\b[^.!?]{0,10}\b(?:repl\w*|respon\w*)\b/i,
    ],
    examples: [
      'Nobody answered when I called customer service.',
      'It was hard to contact DHL and they replied slowly.',
      'I sent emails but never got a response.',
    ],
  },
  {
    id: 'courier',
    label: 'Courier did not call or show up',
    polarity: 'negative',
    cues: [
      /\b(?:courier|driver|rider|delivery (?:man|guy|staff))\b[^.!?]{0,40}\b(?:did ?n.?t call|did not call|no call|never came|did ?n.?t come|did not come|rude|impolite|unfriendly|without calling)\b/i,
    ],
    examples: [
      'The courier did not call before coming.',
      'The driver never came to pick up my parcel.',
      'The delivery man was rude.',
    ],
  },
  {
    id: 'shipping-price',
    label: 'Shipping price is high',
    polarity: 'negative',
    cues: [
      /\b(?:shipping|delivery|service|freight|express)?\s*(?:prices?|rates?|costs?)\b[^.!?]{0,25}\b(?:high|expensive|too much|costly)\b/i,
      /\b(?:expensive|costly|pricey|overpriced)\b/i,
    ],
    examples: [
      'The shipping rate is too expensive.',
      'DHL prices are higher than other companies.',
      'The cost to send a parcel is high.',
    ],
  },
  {
    id: 'damaged',
    label: 'Parcel damaged or missing',
    polarity: 'negative',
    cues: [/\b(?:damag\w*|broken|crushed|missing|lost|torn|opened)\b/i],
    examples: ['My parcel arrived damaged.', 'An item was missing from the box.', 'The shipment was lost.'],
  },
  {
    id: 'tracking',
    label: 'Tracking not updated or wrong',
    polarity: 'negative',
    cues: [/\btrack\w*\b[^.!?]{0,30}\b(?:not|wrong|no update|never updated|incorrect|did ?n.?t)\b/i],
    examples: ['The tracking was not updated.', 'Tracking showed the wrong status.'],
  },

  // ---- What customers praise ----
  {
    id: 'fast',
    label: 'Fast delivery',
    polarity: 'positive',
    cues: [/\b(?:fast|quick\w*|speedy|prompt\w*|rapid\w*|express speed|very soon|early)\b/i],
    examples: ['The delivery was very fast.', 'I received my parcel quickly.', 'Shipping was speedy.'],
  },
  {
    id: 'on-time',
    label: 'Arrived on time',
    polarity: 'positive',
    cues: [/\b(?:on[ -]?time|in time|as scheduled|as promised|as expected)\b/i],
    examples: ['My shipment arrived on time.', 'Delivered exactly as promised.'],
  },
  {
    id: 'staff',
    label: 'Friendly, helpful staff',
    polarity: 'positive',
    cues: [/\b(?:friendly|helpful|polite|kind|courteous|professional|patient|caring|nice (?:staff|courier|people))\b/i],
    examples: ['The staff were friendly and helpful.', 'The courier was polite and professional.'],
  },
  {
    id: 'informed',
    label: 'Kept informed with clear updates',
    polarity: 'positive',
    cues: [/\b(?:inform\w*|updat\w*|notif\w*|explain\w*|clear (?:communication|information)|kept me|let me know|called (?:me )?(?:before|to confirm))\b/i],
    examples: ['They kept me informed about my shipment.', 'The team explained everything clearly.', 'I got updates at each step.'],
  },
  {
    id: 'clearance-smooth',
    label: 'Customs handled smoothly',
    polarity: 'positive',
    cues: [
      /\b(?:clearance|customs)\b[^.!?]{0,40}\b(?:smooth\w*|easy|fast|quick\w*|handled|well|good|helped)\b/i,
      /\b(?:smooth\w*|easy|fast|quick|handled)\b[^.!?]{0,20}\b(?:clearance|customs)\b/i,
    ],
    examples: ['Customs clearance was handled smoothly.', 'DHL helped me clear customs quickly.'],
  },
  {
    id: 'easy',
    label: 'Easy, hassle-free process',
    polarity: 'positive',
    cues: [/\b(?:easy|easily|smooth\w*|convenient|simple|hassle[ -]?free|no hassle|straightforward)\b/i],
    examples: ['The whole process was easy.', 'Very convenient and hassle-free.'],
  },
  {
    id: 'condition',
    label: 'Parcel arrived safe',
    polarity: 'positive',
    cues: [/\b(?:good|safe|perfect|great) condition\b|\bsafe(?:ly)?\b|\bintact\b|\bwell[ -]packed\b/i],
    examples: ['My parcel arrived safely and in good condition.', 'Everything arrived intact.'],
  },
  {
    id: 'value',
    label: 'Fair price',
    polarity: 'positive',
    cues: [/\b(?:reasonable|fair|affordable|good|cheap|low)\b[^.!?]{0,10}\b(?:prices?|rates?|costs?|fees?)\b|\bgood value\b/i],
    examples: ['The price was reasonable.', 'Good value for the service.'],
  },
  {
    id: 'reliable',
    label: 'Reliable, trusted service',
    polarity: 'positive',
    cues: [/\b(?:reliab\w*|trust\w*|dependable|always (?:good|reliable|on time)|never (?:fail|disappoint))\w*\b/i],
    examples: ['DHL is reliable and I trust them.', 'They never disappoint me.'],
  },
  {
    id: 'satisfied',
    label: 'Happy with the service overall',
    polarity: 'positive',
    generic: true,
    cues: [/\b(?:satisf\w*|happy|excellent|great|good|best|wonderful|amazing|impressed|recommend)\b/i],
    examples: ['I am very satisfied with the service.', 'Great service, I will use DHL again.'],
  },
];

const CONCERN_BY_ID = new Map(CONCERNS.map(c => [c.id, c]));

function matchesPolarity(s: SentimentType, polarity: ThemePolarity): boolean {
  if (polarity === 'any') return true;
  if (polarity === 'positive') return s === 'POSITIVE' || s === 'STRONGLY_POSITIVE';
  return s === 'NEGATIVE';
}

/** The text a response is judged on: its whole comment when we have it, else the topic phrase. */
export function responseText(r: ThemeSource): string {
  const phrase = r.phrase && r.phrase !== 'Invitation survey comment' ? r.phrase : '';
  return ((r.comment || '').trim() || phrase).trim();
}

export function responseKey(r: ThemeSource): string {
  return r.surveyId || r.id || responseText(r);
}

/** Concerns the rules find in one comment. "High duty and tax" wins over the plain "price is high". */
export function ruleConcerns(text: string, polarity: 'positive' | 'negative'): string[] {
  const found = CONCERNS.filter(c => c.polarity === polarity && c.cues.some(re => re.test(text))).map(c => c.id);
  if (found.includes('high-tax')) return found.filter(id => id !== 'shipping-price');
  return found;
}

/** concern ids per response key, found by the AI model (may be empty while it loads). */
export type AiMatches = Map<string, string[]>;

/**
 * Group responses by concern.
 *
 * A response may sit in more than one concern. The AI's matches add to what the
 * rules find. Specific concerns come first; the broad "happy overall" group is
 * shown only when there is room.
 */
export function concernGroups(
  records: ThemeSource[],
  polarity: ThemePolarity,
  ai?: AiMatches,
  limit = 4,
): ConcernGroup[] {
  const side = polarity === 'positive' ? 'positive' : 'negative';
  const members = new Map<string, Map<string, string>>(); // concern -> key -> text

  for (const r of records) {
    if (!matchesPolarity(r.sentiment, polarity)) continue;
    const text = responseText(r);
    if (!text) continue;
    const key = responseKey(r);
    const ids = new Set([...ruleConcerns(text, side), ...(ai?.get(key) || [])]);
    for (const id of ids) {
      if (CONCERN_BY_ID.get(id)?.polarity !== side) continue;
      let m = members.get(id);
      if (!m) members.set(id, (m = new Map()));
      const prev = m.get(key);
      if (!prev || text.length > prev.length) m.set(key, text);
    }
  }

  const ranked = [...members.entries()]
    .map(([id, m]) => ({ c: CONCERN_BY_ID.get(id)!, m }))
    .sort((a, b) => Number(!!a.c.generic) - Number(!!b.c.generic) || b.m.size - a.m.size || a.c.label.localeCompare(b.c.label));

  return ranked.slice(0, limit).map(({ c, m }) => ({
    id: c.id,
    phrase: c.label,
    count: m.size,
    examples: [...m.entries()].map(([surveyId, text]) => ({ surveyId, text })),
    cues: c.cues,
  }));
}
