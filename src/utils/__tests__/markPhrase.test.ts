import { describe, expect, it } from 'vitest';
import { markPhrase } from '../../components/ThemeChip';

const marked = (text: string, phrase: string) => markPhrase(text, phrase).filter(p => p.mark).map(p => p.text);

describe('markPhrase', () => {
  it('marks the whole phrase where it appears', () => {
    expect(marked('Customs clearance was handled quickly', 'customs clearance handled')).toEqual(['Customs clearance was handled']);
    expect(marked('Shipment arrived on time, thanks', 'on time')).toEqual(['on time']);
    expect(marked('Smooth and fast clearance', 'smooth and fast')).toEqual(['Smooth and fast']);
  });

  it('falls back to the longer words when the phrase is split', () => {
    expect(marked('The price is very high', 'high price')).toEqual(['price', 'high']);
  });
});
