import React from 'react';

/** Shown for a moment while a screen's code is downloaded the first time it opens. */
export default function ScreenLoading() {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 p-10 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" aria-hidden="true" />
      <span>Loading…</span>
    </div>
  );
}
