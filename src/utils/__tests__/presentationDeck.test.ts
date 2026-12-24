import { describe, it, expect, vi } from 'vitest';
import JSZip from 'jszip';
import type { VoCRecord } from '../../types';

let saved: { bytes: ArrayBuffer; name: string } | null = null;
vi.mock('../pptxFile', async (orig) => {
  const real = await orig<typeof import('../pptxFile')>();
  return {
    ...real,
    savePresentation: async (pres: { write: (o: object) => Promise<ArrayBuffer> }, name: string) => {
      saved = { bytes: await pres.write({ outputType: 'arraybuffer' }), name };
    },
  };
});

const rec = (id: string, score: number, date: string): VoCRecord => ({
  id, surveyId: id, comment: 'Courier late', likelihood: score, responseDate: date, creationDate: date,
  interaction: 'PNHSVC', transactionName: 'Delivery by Courier', status: 'Completed', owner: 'A',
  actionDetailsRaw: '', timeline: [{ timestamp: date, action: '-Called customer' }],
} as unknown as VoCRecord);

describe('presentation deck download', () => {
  it('has the presentation-mode pages plus one slide per ticked case', async () => {
    const { exportPresentationDeck } = await import('../presentationDeck');
    const records = [rec('1', 2, '2026-12-01'), rec('2', 9, '2026-12-08'), rec('3', 7, '2026-12-15')];
    await exportPresentationDeck({ records, cases: [records[0], records[2]] });
    expect(saved?.name).toMatch(/2Cases/);
    const zip = await JSZip.loadAsync(saved!.bytes);
    const slides = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    // summary, transactions, drivers, facility (no topics given) + 2 cases
    expect(slides).toHaveLength(6);
  }, 30000);
});
