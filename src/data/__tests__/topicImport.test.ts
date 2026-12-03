import { describe, expect, it } from 'vitest';
import { VoCRecord } from '../../types';
import { cleanSurveyId, countLinked, isTopicFile, mergeTopicRecords, topicRowsToRecords } from '../topicImport';

const row = (o: Record<string, unknown>) => ({
  'Survey ID': 364019023.0, 'Comment Field': 'Invitation survey comment', Comment: 'Customs clearance handled well',
  Phrase: 'Customs clearance handled well', 'Topic/Theme': 'Support - Resolution Efficiency', Sentiment: 'POSITIVE',
  'Main Score incl. Social': 9, ...o,
});

describe('topic import', () => {
  it('tells the topic file from the survey file by its columns', () => {
    expect(isTopicFile(['Survey ID', 'Comment', 'Phrase', 'Topic/Theme', 'Sentiment'])).toBe(true);
    expect(isTopicFile(['Survey ID', 'Primary Customer Comment', 'Likelihood to Recommend'])).toBe(false);
  });

  it('reads a row and keeps the survey ID without ".0"', () => {
    const { records } = topicRowsToRecords([row({ 'Survey ID': '364019023.0' })]);
    expect(records[0].surveyId).toBe('364019023');
    expect(records[0].parentTopic).toBe('Support');
    expect(records[0].subTopic).toBe('Resolution Efficiency');
    expect(records[0].mainScore).toBe(9);
  });

  it('never invents a date', () => {
    expect(topicRowsToRecords([row({})]).records[0].responseDate).toBeUndefined();
  });

  it('skips incomplete rows and duplicate phrases', () => {
    const { records, skipped } = topicRowsToRecords([row({}), row({}), row({ Phrase: '' }), row({ Phrase: 'y', 'Main Score incl. Social': '' })]);
    expect(records).toHaveLength(1);
    expect(skipped).toBe(2);
  });

  it('merges uploads without doubling phrases', () => {
    const a = topicRowsToRecords([row({})]).records;
    const b = topicRowsToRecords([row({}), row({ Phrase: 'Fast', 'Topic/Theme': 'Delivery - Timeliness' })]).records;
    expect(mergeTopicRecords(a, b)).toHaveLength(2);
  });

  it('counts surveys that have a case', () => {
    const { records } = topicRowsToRecords([row({}), row({ 'Survey ID': 1, Phrase: 'x' })]);
    const cases = [{ id: '364019023' } as VoCRecord];
    expect(countLinked(records, cases)).toEqual({ surveys: 2, linked: 1 });
    expect(cleanSurveyId(' 12.0 ')).toBe('12');
  });
});
