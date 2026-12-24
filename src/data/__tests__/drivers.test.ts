import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readDriverScores, driverRow, driverGroupStats, driverResponses } from '../drivers';
import DriverScores from '../../components/DriverScores';
import type { VoCRecord } from '../../types';

const rec = (id: string, drivers?: Record<string, number>, extra: Partial<VoCRecord> = {}): VoCRecord => ({
  id,
  surveyId: id,
  likelihood: 9,
  category: 'Promoter',
  comment: 'ok',
  actionDetailsRaw: '',
  timeline: [],
  owner: 'Unassigned',
  status: 'New',
  drivers,
  ...extra,
});

describe('readDriverScores', () => {
  it('reads 0–10 scores whatever the header spacing, text numbers included', () => {
    const out = readDriverScores({ 'Agent knowledge': '9', 'agent  Politeness': 10, Website: '', 'On-time pick up': 'n/a', 'Speed of clearance': 11 });
    expect(out).toEqual({ 'Agent knowledge': 9, 'Agent politeness': 10 });
  });
  it('gives nothing when the row has no driver answers', () => {
    expect(readDriverScores({ 'Survey ID': '1', Website: ' ' })).toBeUndefined();
  });
});

describe('driver figures', () => {
  const records = [
    rec('1', { 'Agent knowledge': 9 }),
    rec('1_Courier', { 'Agent knowledge': 9 }, { surveyId: '1_Courier' }), // same survey, other topic row
    rec('2', { 'Agent knowledge': 10 }),
    rec('3', { 'Agent knowledge': 1 }),
    rec('4', { 'Agent knowledge': 8 }),
    rec('5'),
  ];

  it('counts each survey once and splits 0–6 / 7–8 / 9–10', () => {
    const r = driverRow('Agent knowledge', records);
    expect(r.n).toBe(4);
    expect(r.average).toBe(7);
    expect(r.lowPct).toBe(25);
    expect(r.midPct).toBe(25);
    expect(r.highPct).toBe(50);
  });

  it('keeps only groups and drivers that have answers', () => {
    const people = driverGroupStats(records).find(g => g.group.id === 'people')!;
    expect(people.answered).toBe(4);
    expect(people.sections[0].rows.map(r => r.name)).toEqual(['Agent knowledge']);
    expect(driverGroupStats(records).find(g => g.group.id === 'customs')!.sections).toEqual([]);
  });

  it('lists the low scorers', () => {
    expect(driverResponses(records, 'Agent knowledge', 'low').map(r => r.id)).toEqual(['3']);
  });

  it('renders the People card and the empty state', () => {
    const html = renderToStaticMarkup(React.createElement(DriverScores, { records }));
    expect(html).toContain('People drivers');
    expect(html).toContain('Agent knowledge');
    expect(html).toContain('7.0');
    const empty = renderToStaticMarkup(React.createElement(DriverScores, { records: [rec('9')] }));
    expect(empty).toContain('No driver scores in this data yet');
  });
});
