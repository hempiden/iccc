import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { cleanXmlText, cleanPptx } from '../pptxFile';

describe('PowerPoint file cleaning', () => {
  it('drops characters XML cannot hold and keeps Khmer and emoji', () => {
    expect(cleanXmlText('line\u000bbreak\u0002!')).toBe('line break!');
    expect(cleanXmlText('សួស្តី 👍')).toBe('សួស្តី 👍');
    expect(cleanXmlText('half \uD83D surrogate')).toBe('half  surrogate');
  });

  it('cleans every XML part of a deck', async () => {
    const { default: PptxGenJS } = await import('pptxgenjs');
    const pres = new PptxGenJS();
    const slide = pres.addSlide();
    slide.addText('Courier was late\u000bagain\u0002', { x: 1, y: 1, w: 5, h: 1 });
    slide.addNotes('Survey 1: "bad\u0001 service"');
    const raw = (await pres.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
    const zip = await JSZip.loadAsync(await cleanPptx(raw));
    for (const name of Object.keys(zip.files).filter(n => n.endsWith('.xml'))) {
      // eslint-disable-next-line no-control-regex
      expect(await zip.file(name)!.async('string')).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
    }
    expect(await zip.file('ppt/slides/slide1.xml')!.async('string')).toContain('Courier was late again');
  });
});
