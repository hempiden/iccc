// One address per page, so a link can be copied and sent to a teammate.
//
//   /dashboard                      Overview (all sections) + survey list
//   /dashboard/trends|transactions|drivers
//   /cases  /cases/board            Dashboard, scrolled to the survey list (list or board view)
//   /survey/369164595               One survey (?row=<record id> when the survey has several topic rows)
//   /analytics  /analytics/summary|slide|upload
//   /upload                         Upload the survey export
//   /present                        Presentation mode (same filters as the dashboard)
//   /admin/users|database|sharepoint|otp   Superadmin panel
//
// Dashboard filters ride along as query values: ?facility=PNHSVC&transaction=...&status=New&nps=Detractor

export type OverviewSection = 'all' | 'trends' | 'transactions' | 'drivers';
export type AnalyticsTab = 'top_bottom' | 'summary' | 'iccc' | 'upload';
export type AdminTab = 'otp' | 'sharepoint' | 'users' | 'database';
export type CaseView = 'list' | 'board';

export interface DashboardFilters {
  facility?: string;
  transaction?: string;
  status?: 'New' | 'In Progress' | 'Completed';
  nps?: 'Promoter' | 'Passive' | 'Detractor';
}

export type Route =
  | { page: 'dashboard'; section: OverviewSection; filters: DashboardFilters }
  | { page: 'cases'; view: CaseView; filters: DashboardFilters }
  | { page: 'survey'; surveyId: string; row?: string }
  | { page: 'analytics'; tab: AnalyticsTab }
  | { page: 'upload' }
  | { page: 'present'; filters: DashboardFilters }
  | { page: 'admin'; tab: AdminTab };

const SECTIONS: OverviewSection[] = ['trends', 'transactions', 'drivers'];
const ANALYTICS_SLUGS: Record<string, AnalyticsTab> = { topics: 'top_bottom', summary: 'summary', slide: 'iccc', upload: 'upload' };
const ANALYTICS_PATHS: Record<AnalyticsTab, string> = { top_bottom: '', summary: 'summary', iccc: 'slide', upload: 'upload' };
const ADMIN_TABS: AdminTab[] = ['users', 'database', 'sharepoint', 'otp'];
const STATUSES = ['New', 'In Progress', 'Completed'] as const;
const NPS = ['Promoter', 'Passive', 'Detractor'] as const;

export const HOME = { page: 'dashboard', section: 'all', filters: {} } as const satisfies Route;

function readFilters(q: URLSearchParams): DashboardFilters {
  const f: DashboardFilters = {};
  const facility = q.get('facility')?.trim();
  if (facility) f.facility = facility;
  const transaction = q.get('transaction')?.trim();
  if (transaction) f.transaction = transaction;
  const status = q.get('status');
  if (status && (STATUSES as readonly string[]).includes(status)) f.status = status as DashboardFilters['status'];
  const nps = q.get('nps');
  if (nps && (NPS as readonly string[]).includes(nps)) f.nps = nps as DashboardFilters['nps'];
  return f;
}

function safeDecode(part: string): string {
  try { return decodeURIComponent(part); } catch { return part; }
}

/** Reads an address. Unknown addresses fall back to the dashboard (`known` is false then). */
export function parseRoute(pathname: string, search = ''): { route: Route; known: boolean } {
  const parts = pathname.split('/').filter(Boolean).map(safeDecode);
  const q = new URLSearchParams(search);
  const [first = '', second = ''] = parts;

  // Links made before this change: /?id=369164595 or ?caseId=...
  const legacyId = q.get('id') || q.get('caseId');
  if (!first && legacyId) return { route: { page: 'survey', surveyId: legacyId }, known: true };

  switch (first.toLowerCase()) {
    case '':
      return { route: { page: 'dashboard', section: 'all', filters: readFilters(q) }, known: true };
    case 'dashboard': {
      const s = second.toLowerCase() as OverviewSection;
      if (!second) return { route: { page: 'dashboard', section: 'all', filters: readFilters(q) }, known: parts.length === 1 };
      if (SECTIONS.includes(s) && parts.length === 2) return { route: { page: 'dashboard', section: s, filters: readFilters(q) }, known: true };
      break;
    }
    case 'cases': {
      const v = second.toLowerCase();
      if (!second || v === 'list') return { route: { page: 'cases', view: 'list', filters: readFilters(q) }, known: parts.length <= 2 };
      if (v === 'board' && parts.length === 2) return { route: { page: 'cases', view: 'board', filters: readFilters(q) }, known: true };
      break;
    }
    case 'survey':
    case 'surveys':
      if (second && parts.length === 2) {
        const row = q.get('row') || undefined;
        return { route: { page: 'survey', surveyId: second, row }, known: true };
      }
      break;
    case 'analytics': {
      if (!second) return { route: { page: 'analytics', tab: 'top_bottom' }, known: true };
      const tab = ANALYTICS_SLUGS[second.toLowerCase()];
      if (tab && parts.length === 2) return { route: { page: 'analytics', tab }, known: true };
      break;
    }
    case 'upload':
      if (parts.length === 1) return { route: { page: 'upload' }, known: true };
      break;
    case 'present':
    case 'presentation':
      if (parts.length === 1) return { route: { page: 'present', filters: readFilters(q) }, known: true };
      break;
    case 'admin': {
      const tab = (second || 'users').toLowerCase() as AdminTab;
      if (ADMIN_TABS.includes(tab) && parts.length <= 2) return { route: { page: 'admin', tab }, known: true };
      break;
    }
  }
  return { route: { page: 'dashboard', section: 'all', filters: {} }, known: false };
}

function filterQuery(f: DashboardFilters): string {
  const q = new URLSearchParams();
  if (f.facility && f.facility !== 'All') q.set('facility', f.facility);
  if (f.transaction && f.transaction !== 'All') q.set('transaction', f.transaction);
  if (f.status) q.set('status', f.status);
  if (f.nps) q.set('nps', f.nps);
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Builds the address of a route (path + query). */
export function routePath(route: Route): string {
  switch (route.page) {
    case 'dashboard':
      return (route.section === 'all' ? '/dashboard' : `/dashboard/${route.section}`) + filterQuery(route.filters);
    case 'cases':
      return (route.view === 'board' ? '/cases/board' : '/cases') + filterQuery(route.filters);
    case 'survey':
      return `/survey/${encodeURIComponent(route.surveyId)}` + (route.row ? `?row=${encodeURIComponent(route.row)}` : '');
    case 'analytics': {
      const p = ANALYTICS_PATHS[route.tab];
      return p ? `/analytics/${p}` : '/analytics';
    }
    case 'upload':
      return '/upload';
    case 'present':
      return '/present' + filterQuery(route.filters);
    case 'admin':
      return `/admin/${route.tab}`;
  }
}

/** Short page name for the browser tab, so open tabs can be told apart. */
export function routeTitle(route: Route): string {
  const app = 'Voice of Customer';
  switch (route.page) {
    case 'dashboard': {
      const names: Record<OverviewSection, string> = { all: 'Dashboard', trends: 'Trends', transactions: 'Transactions', drivers: 'Key drivers' };
      return `${names[route.section]} · ${app}`;
    }
    case 'cases':
      return `${route.view === 'board' ? 'Survey board' : 'Survey list'} · ${app}`;
    case 'survey':
      return `Survey #${route.surveyId} · ${app}`;
    case 'analytics': {
      const names: Record<AnalyticsTab, string> = { top_bottom: 'Text analytics', summary: 'Topic summary', iccc: 'ICCC+ slide', upload: 'Text analytics upload' };
      return `${names[route.tab]} · ${app}`;
    }
    case 'upload':
      return `Upload · ${app}`;
    case 'present':
      return `Presentation · ${app}`;
    case 'admin':
      return `Admin · ${app}`;
  }
}
