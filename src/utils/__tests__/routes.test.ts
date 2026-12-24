import { describe, it, expect } from 'vitest';
import { parseRoute, routePath, routeTitle, Route } from '../routes';

describe('page addresses', () => {
  it('round-trips every page', () => {
    const routes: Route[] = [
      { page: 'dashboard', section: 'all', filters: {} },
      { page: 'dashboard', section: 'drivers', filters: { facility: 'PNHSVC', status: 'New', nps: 'Detractor' } },
      { page: 'cases', view: 'list', filters: {} },
      { page: 'cases', view: 'board', filters: { transaction: 'Pickup & Delivery' } },
      { page: 'survey', surveyId: '369164595' },
      { page: 'survey', surveyId: '369164595', row: '369164595_Price' },
      { page: 'analytics', tab: 'top_bottom' },
      { page: 'analytics', tab: 'summary' },
      { page: 'analytics', tab: 'iccc' },
      { page: 'upload' },
      { page: 'admin', tab: 'database' },
    ];
    for (const r of routes) {
      const path = routePath(r);
      const [pathname, query = ''] = path.split('?');
      const back = parseRoute(pathname, query ? `?${query}` : '');
      expect(back.known).toBe(true);
      expect(back.route).toEqual(r);
    }
  });

  it('writes readable addresses', () => {
    expect(routePath({ page: 'survey', surveyId: '369164595' })).toBe('/survey/369164595');
    expect(routePath({ page: 'analytics', tab: 'iccc' })).toBe('/analytics/slide');
    expect(routePath({ page: 'cases', view: 'board', filters: { facility: 'All' } })).toBe('/cases/board');
    expect(routePath({ page: 'dashboard', section: 'trends', filters: { facility: 'PNHGTW' } })).toBe('/dashboard/trends?facility=PNHGTW');
  });

  it('keeps old ?id= links working', () => {
    expect(parseRoute('/', '?id=290628401').route).toEqual({ page: 'survey', surveyId: '290628401' });
    expect(parseRoute('/', '?caseId=290628401').route).toEqual({ page: 'survey', surveyId: '290628401' });
  });

  it('sends unknown addresses to the dashboard', () => {
    expect(parseRoute('/nope').known).toBe(false);
    expect(parseRoute('/dashboard/nope').route).toEqual({ page: 'dashboard', section: 'all', filters: {} });
    expect(parseRoute('/', '?status=Weird').route).toEqual({ page: 'dashboard', section: 'all', filters: {} });
  });

  it('names browser tabs by page', () => {
    expect(routeTitle({ page: 'survey', surveyId: '1' })).toBe('Survey #1 · Voice of Customer');
    expect(routeTitle({ page: 'cases', view: 'board', filters: {} })).toBe('Survey board · Voice of Customer');
  });

  it('has a presentation address that keeps the filters', () => {
    expect(parseRoute('/present', '?facility=PNHSVC').route).toEqual({ page: 'present', filters: { facility: 'PNHSVC' } });
    expect(routePath({ page: 'present', filters: { facility: 'PNHSVC' } })).toBe('/present?facility=PNHSVC');
    expect(parseRoute('/presentation').route.page).toBe('present');
  });
});
