import { describe, it, expect } from 'vitest';
import { surveyOfFacility, facilityOf } from '../parser';

describe('surveyOfFacility', () => {
  it('reads the survey from the Interaction Facility', () => {
    expect(surveyOfFacility('PNHSVC')).toBe('SVC');
    expect(surveyOfFacility('pnhasc')).toBe('ASC');
    expect(surveyOfFacility(' PNHGTW ')).toBe('GTW');
  });
  it('never guesses when the facility is missing or unknown', () => {
    expect(surveyOfFacility(undefined)).toBeNull();
    expect(surveyOfFacility('')).toBeNull();
    expect(surveyOfFacility('PNHXYZ')).toBeNull();
  });
});


describe('facilityOf', () => {
  it('keeps Phnom Penh facilities and groups the rest as Other', () => {
    expect(facilityOf({ interaction: 'PNHSVC' })).toBe('PNHSVC');
    expect(facilityOf({ interaction: ' pnh ' })).toBe('PNH');
    expect(facilityOf({ interaction: 'PEKMOC' })).toBe('Other');
    expect(facilityOf({ interaction: 'TTNTTN' })).toBe('Other');
    expect(facilityOf({ interaction: '' })).toBe('Other');
    expect(facilityOf({})).toBe('Other');
  });
});
