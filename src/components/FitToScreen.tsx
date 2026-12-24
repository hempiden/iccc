import React, { useLayoutEffect, useRef, useState } from 'react';

/** Width every slide is laid out at before it is scaled to the screen. */
export const SLIDE_WIDTH = 1280;

/**
 * Lays a slide out at a fixed width, then shrinks (or slightly grows) it so the
 * whole slide fits the space it is given, with no scrolling. Uses CSS `zoom`
 * rather than `transform` so pop-ups and hover boxes inside keep working.
 */
const FitToScreen: React.FC<{ children: React.ReactNode; maxScale?: number; scroll?: boolean }> = ({ children, maxScale = 1.3, scroll = false }) => {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content) return;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const zoom = parseFloat(getComputedStyle(content).zoom || '1') || 1;
        // Size of the slide at 100%, whatever zoom is applied now.
        const naturalH = content.getBoundingClientRect().height / zoom;
        const { clientWidth: w, clientHeight: h } = box;
        if (!naturalH || !w || !h) return;
        // scroll: fill the width at a readable size and let the page scroll down.
        const next = scroll ? Math.max(1, Math.min(w / SLIDE_WIDTH, maxScale)) : Math.min(w / SLIDE_WIDTH, h / naturalH, maxScale);
        setScale(prev => (Math.abs(prev - next) < 0.005 ? prev : next));
      });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    ro.observe(content);
    fit();
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, [maxScale, scroll]);

  return (
    <div ref={outer} className={scroll ? 'h-full w-full overflow-auto py-4' : 'h-full w-full overflow-hidden flex items-center justify-center'}>
      <div ref={inner} style={{ width: SLIDE_WIDTH, zoom: scale }} className={scroll ? 'mx-auto' : 'shrink-0'}>
        {children}
      </div>
    </div>
  );
};

export default FitToScreen;
