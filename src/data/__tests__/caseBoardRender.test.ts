import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CaseKanban from '../../components/CaseKanban';

describe('survey board render', () => {
  it('shows every column with its surveys', () => {
    const html = renderToStaticMarkup(React.createElement(CaseKanban, {
      records: [
        { id: '1', surveyId: '370104013', likelihood: 3, category: 'Detractor', comment: 'ID check', actionDetailsRaw: '', timeline: [], owner: 'Meun Meas', status: 'New', customerName: 'KIM CHHUN' } as any,
        { id: '2', surveyId: '369164595', likelihood: 1, category: 'Detractor', comment: 'fees', actionDetailsRaw: '', timeline: [], owner: '', status: 'Completed', stage: 'escalated' } as any,
      ],
      canEdit: true,
      onUpdateRecord: () => {},
      onOpenRecord: () => {},
    }));
    for (const label of ['New surveys', 'Assigned', 'Escalated', 'Facility alerted', 'In action', 'Closed', 'Summary updated']) {
      expect(html).toContain(label);
    }
    expect(html).toContain('KIM CHHUN');
    expect(html).toContain('Assigned, 1 survey');
    expect(html).toContain('Escalated, 1 survey');
  });
});
