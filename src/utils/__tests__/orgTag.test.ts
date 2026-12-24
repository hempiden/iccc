import { describe, it, expect } from 'vitest';
import { withoutOrgTag, recordWithoutOrgTag } from '../orgTag';

describe('withoutOrgTag', () => {
  it('drops (DHL KH) from names and log lines', () => {
    expect(withoutOrgTag('Meun Meas (DHL KH)')).toBe('Meun Meas');
    expect(withoutOrgTag('Assigned to Thida Sovann (DHL KH) by sreynich Kong (dhl kh) (a@b.com)'))
      .toBe('Assigned to Thida Sovann by sreynich Kong (a@b.com)');
  });
  it('cleans a record and leaves a clean one untouched', () => {
    const r: any = { id: 1, owner: 'Meun Meas (DHL KH)', timeline: [{ timestamp: 't', action: 'Called', pic: 'Meun Meas (DHL KH)' }] };
    const out = recordWithoutOrgTag(r);
    expect(out.owner).toBe('Meun Meas');
    expect(out.timeline![0].pic).toBe('Meun Meas');
    const clean: any = { id: 2, owner: 'A', timeline: [] };
    expect(recordWithoutOrgTag(clean)).toBe(clean);
  });
});
