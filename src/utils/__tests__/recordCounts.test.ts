import { describe, it, expect } from 'vitest';
import { countRecords, aggregateTopicAnalytics } from '../textAnalyticsData';
import type { TopicSentimentRecord, SentimentType } from '../../types';

let n = 0;
const phrase = (surveyId: string, topicTheme: string, sentiment: SentimentType, mainScore = 9, responseDate?: string): TopicSentimentRecord => {
  const [parentTopic, subTopic] = topicTheme.split(' - ');
  return {
    id: `p${n++}`, surveyId, commentField: 'c', comment: 'c', phrase: 'p', topicTheme,
    parentTopic, subTopic: subTopic ?? 'General', sentiment, mainScore, countryUnit: 'Cambodia', responseDate,
  };
};

describe('record (response) counting, like Medallia', () => {
  it('counts a response once, in every sentiment it carries', () => {
    const c = countRecords([
      phrase('A', 'Brand - Overall', 'POSITIVE'),
      phrase('A', 'Delivery - Speed', 'STRONGLY_POSITIVE'),
      phrase('A', 'Price - Value', 'NEGATIVE'),
      phrase('B', 'Brand - Overall', 'NEUTRAL'),
    ]);
    expect(c).toEqual({ records: 2, pos: 1, neg: 1, neu: 1, mix: 0 });
  });

  it('gives percentages of responses, so they can add up past 100%', () => {
    const a = aggregateTopicAnalytics([
      phrase('A', 'Brand - Overall', 'POSITIVE'),
      phrase('A', 'Brand - Overall', 'POSITIVE'),
      phrase('A', 'Price - Value', 'NEGATIVE', 9),
      phrase('B', 'Brand - Overall', 'POSITIVE', 10),
    ]);
    expect(a.totalRecords).toBe(2);
    expect(a.overallPosPercent).toBe(100);
    expect(a.overallNegPercent).toBe(50);
    const brand = a.parentTopics.find(t => t.name === 'Brand')!;
    expect(brand.volume).toBe(2);
    expect(brand.percentOfResponses).toBe(100);
  });

  it('compares volume with the benchmark period instead of inventing it', () => {
    const now = [phrase('A', 'Brand - Overall', 'POSITIVE'), phrase('B', 'Brand - Overall', 'POSITIVE')];
    const before = [phrase('Z', 'Brand - Overall', 'POSITIVE')];
    expect(aggregateTopicAnalytics(now, false, before).parentTopics.find(t => t.name === 'Brand')!.volumeChange).toBe('+100.0%');
    expect(aggregateTopicAnalytics(now).parentTopics.find(t => t.name === 'Brand')!.volumeChange).toBe('—');
  });
});
