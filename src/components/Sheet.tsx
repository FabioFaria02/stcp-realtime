import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useLocation } from 'react-router-dom';
import { useUi, type Snap } from '../stores/ui';

const SNAP_FRACTION: Record<Snap, number> = { peek: 0.24, half: 0.55, full: 0.94 };
const ORDER: Snap[] = ['peek', 'half', 'full'];

function useViewportHeight() {
  const [h, setH] = useState(() => window.visualViewport?.height ?? window.innerHeight);
  useEffect(() => {
    const on = () => setH(window.visualViewport?.height ?? window.innerHeight);
    window.addEventListener('resize', on);
    window.visualViewport?.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.visualViewport?.removeEventListener('resize', on);
    };
  }, []);
  return h;
}

/**
 * Painel inferior arrastável (telemóvel) / painel lateral (desktop).
 * Arrasta-se pela pega ou por qualquer elemento com [data-sheet-drag].
 */
export function Sheet({ children }: { children: ReactNode }) {
  const { snap, setSnap, setSheetPx, desktop } = useUi();
  const vh = useViewportHeight();
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number; t: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const targetPx = Math.round(vh * SNAP_FRACTION[snap]);
  const height = drag ?? targetPx;

  useLayoutEffect(() => {
    setSheetPx(desktop ? 0 : targetPx);
  }, [targetPx, desktop, setSheetPx]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (desktop) return;
    const el = e.target as HTMLElement;
    if (!el.closest('[data-sheet-drag]')) return;
    if (el.closest('button, a, input, select, textarea, [data-no-drag]')) return;
    start.current = { y: e.clientY, h: height, t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dy = start.current.y - e.clientY;
    if (drag === null && Math.abs(dy) < 4) return;
    setDrag(Math.max(vh * 0.12, Math.min(vh * 0.96, start.current.h + dy)));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || drag === null) {
      setDrag(null);
      return;
    }
    const dy = s.y - e.clientY;
    const v = dy / Math.max(1, performance.now() - s.t); // px/ms
    let next: Snap;
    if (Math.abs(v) > 0.5) {
      const i = ORDER.indexOf(snap) + (v > 0 ? 1 : -1);
      next = ORDER[Math.max(0, Math.min(2, i))];
    } else {
      next = ORDER.reduce((best, k) => (Math.abs(vh * SNAP_FRACTION[k] - drag) < Math.abs(vh * SNAP_FRACTION[best] - drag) ? k : best), snap);
    }
    setDrag(null);
    setSnap(next);
  };

  if (desktop) {
    return (
      <aside className="absolute top-3 bottom-3 left-3 z-20 flex w-[420px] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
        <div ref={scroller} className="scroll-thin flex-1 overflow-y-auto">
          <div className="ui-scale">{children}</div>
        </div>
      </aside>
    );
  }

  return (
    <section
      aria-label="Painel de informação"
      className={clsx(
        'absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[28px] border-t border-line bg-surface shadow-sheet',
        drag === null && 'transition-[height] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]',
      )}
      style={{ height, paddingBottom: 'env(safe-area-inset-bottom)' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div data-sheet-drag className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-1.5 active:cursor-grabbing">
        <button
          aria-label={snap === 'full' ? 'Reduzir painel' : 'Expandir painel'}
          className="h-1.5 w-10 rounded-full bg-surface-3"
          onClick={() => setSnap(snap === 'full' ? 'half' : 'full')}
        />
      </div>
      <div ref={scroller} className={clsx('scroll-thin min-h-0 flex-1 overscroll-contain', snap === 'peek' ? 'overflow-hidden' : 'overflow-y-auto')}>
        <div className="ui-scale">{children}</div>
      </div>
    </section>
  );
}
