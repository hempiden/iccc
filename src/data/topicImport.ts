import { SentimentType, TopicSentimentRecord, VoCRecord } from '../types';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** "364019023.0" (a number read from Excel) and "364019023" are the same survey. */
export function cleanSurveyId(value: unknown): string {
  const s = String(value ?? '').trim();
  return /^\d+\.0+$/.test(s) ? s.replace(/\.0+$/, '') : s;
}

/** The topic export has a Phrase column and a Topic/Theme column; the survey export has neither. */
export function isTopicFile(headers: string[]): boolean {
  const h = headers.map(norm);
  return h.some(x => x === 'phrase') && h.some(x => x === 'topictheme' || x === 'topic' || x === 'theme');
}

function pick(row: Record<string, unknown>, names: string[]): string {
  const keys = Object.keys(row);
  for (const name of names) {
    const k = keys.find(key => norm(key) === norm(name));
    if (k !== undefined && row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
      return String(row[k]).trim();
    }
  }
  return '';
}

function toSentiment(raw: string): SentimentType {
  const s = raw.toUpperCase();
  if (s.includes('NEG')) return 'NEGATIVE';
  if (s.includes('MIX')) return 'MIXED_OPINION';
  if (s.includes('STRONG')) return 'STRONGLY_POSITIVE';
  if (s.includes('POS')) return 'POSITIVE';
  return 'NEUTRAL';
}

function splitTheme(theme: string): { parentTopic: string; subTopic: string } {
  const sep = theme.includes(' - ') ? ' - ' : theme.includes(':') ? ':' : null;
  let parentTopic = sep ? theme.split(sep)[0].trim() : theme.trim();
  const subTopic = sep ? theme.split(sep).slice(1).join(sep).trim() : 'General';
  if (parentTopic.toLowerCase().includes('courier')) parentTopic = 'People';
  if (parentTopic.toLowerCase().includes('customer service')) parentTopic = 'Support';
  return { parentTopic, subTopic };
}

/**
 * Reads the topic export (one row per phrase). Rows without a survey ID,
 * phrase, topic or score are skipped. Nothing is invented: the date comes from the
 * file or, later, from the matching survey; otherwise it stays empty.
 */
export function topicRowsToRecords(rows: Record<string, unknown>[]): { records: TopicSentimentRecord[]; skipped: number } {
  const seen = new Set<string>();
  const records: TopicSentimentRecord[] = [];
  let skipped = 0;
  for (const row of rows) {
    const surveyId = cleanSurveyId(pick(row, ['Survey ID', 'SurveyID']));
    const phrase = pick(row, ['Phrase']);
    const theme = pick(row, ['Topic/Theme', 'Topic', 'Theme']);
    const scoreText = pick(row, ['Main Score incl. Social', 'Main Score', 'Score', 'Likelihood to Recommend']);
    const score = scoreText === '' ? NaN : Number(scoreText);
    if (!surveyId || !phrase || !theme || !Number.isFinite(score)) {
      skipped++;
      continue;
    }
    const key = `${surveyId}|${theme.toLowerCase()}|${phrase.toLowerCase().replace(/\s+/g, ' ')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    records.push({
      id: `ts-${key}`,
      surveyId,
      commentField: pick(row, ['Comment Field']) || 'Invitation survey comment',
      comment: pick(row, ['Comment']) || phrase,
      phrase,
      topicTheme: theme,
      ...splitTheme(theme),
      sentiment: toSentiment(pick(row, ['Sentiment'])),
      mainScore: score,
      countryUnit: pick(row, ['Country', 'Country name', 'Unit']) || '',
      responseDate: pick(row, ['Response Date', 'Responsedate', 'Local Response Date']) || undefined,
    });
  }
  return { records, skipped };
}

/** Adds new phrases to the ones already here (same survey + topic + phrase = same record). */
export function mergeTopicRecords(existing: TopicSentimentRecord[], incoming: TopicSentimentRecord[]): TopicSentimentRecord[] {
  const map = new Map<string, TopicSentimentRecord>();
  const keyOf = (r: TopicSentimentRecord) =>
    `${cleanSurveyId(r.surveyId)}|${(r.topicTheme || '').toLowerCase()}|${(r.phrase || '').toLowerCase().replace(/\s+/g, ' ')}`;
  existing.forEach(r => map.set(keyOf(r), r));
  incoming.forEach(r => map.set(keyOf(r), r));
  return Array.from(map.values());
}

/** How many uploaded surveys have a case in the survey data. */
export function countLinked(records: TopicSentimentRecord[], surveys: VoCRecord[]): { surveys: number; linked: number } {
  const caseIds = new Set<string>();
  surveys.forEach(s => {
    caseIds.add(cleanSurveyId(s.id));
    if (s.surveyId) caseIds.add(cleanSurveyId(s.surveyId));
  });
  const ids = new Set(records.map(r => cleanSurveyId(r.surveyId)));
  let linked = 0;
  ids.forEach(id => { if (caseIds.has(id)) linked++; });
  return { surveys: ids.size, linked };
}
