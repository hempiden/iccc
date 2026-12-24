import { describe, it, expect } from 'vitest';
import { surveyOfFacility } from '../parser';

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
