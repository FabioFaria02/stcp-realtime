import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Bus, LocateFixed, WifiOff } from 'lucide-react';
import clsx from 'clsx';
import { MapView } from './components/map/MapView';
import { Sheet } from './components/Sheet';
import { SkeletonRows } from './components/ui/Bits';
import { useUi } from './stores/ui';
import { useSettings } from './stores/settings';
import { useMapStore } from './stores/map';
import { useGeo } from './hooks/useGeolocation';

function useDesktop() {
  const setDesktop = useUi((s) => s.setDesktop);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 860px)');
    const on = () => setDesktop(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [setDesktop]);
}

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true);
    const b = () => setOn(false);
    window.addEventListener('online', a);
    window.addEventListener('offline', b);
    return () => {
      window.removeEventListener('online', a);
      window.removeEventListener('offline', b);
    };
  }, []);
  return on;
}

function FloatingControls() {
  const { sheetPx, desktop, snap } = useUi();
  const { showAllBuses, setShowAllBuses } = useSettings();
  const geo = useGeo();
  const fly = useMapStore((s) => s.fly);
  const hidden = !desktop && snap === 'full';

  const locate = () => {
    geo.start();
    if (geo.lat != null && geo.lon != null) fly(geo.lat, geo.lon, 16);
    else {
      const unsub = useGeo.subscribe((s) => {
        if (s.status === 'ok' && s.lat != null && s.lon != null) {
          fly(s.lat, s.lon, 16);
          unsub();
        } else if (s.status === 'denied' || s.status === 'unavailable') unsub();
      });
    }
  };

  const btn =
    'grid h-12 w-12 place-items-center rounded-2xl border border-line bg-surface text-fg shadow-card transition active:scale-95';
  return (
    <div
      className={clsx('absolute right-3 z-10 flex flex-col gap-2 transition-all duration-300', hidden && 'pointer-events-none opacity-0')}
      style={{ bottom: desktop ? 24 : sheetPx + 12 }}
    >
      <button
        className={clsx(btn, showAllBuses && '!border-transparent !bg-accent !text-white')}
        aria-pressed={showAllBuses}
        aria-label={showAllBuses ? 'Esconder autocarros ao vivo' : 'Mostrar todos os autocarros ao vivo'}
        title="Autocarros ao vivo"
        onClick={() => setShowAllBuses(!showAllBuses)}
      >
        <Bus size={22} />
      </button>
      <button className={btn} aria-label="Centrar na minha localização" title="A minha localização" onClick={locate}>
        <LocateFixed size={22} className={geo.status === 'ok' ? 'text-sky-500' : ''} />
      </button>
    </div>
  );
}

export function AppShell() {
  useDesktop();
  const online = useOnline();
  const loc = useLocation();
  const scrollKey = loc.pathname;

  return (
    <div className="fixed inset-0 overflow-hidden bg-bg">
      <MapView />
      <FloatingControls />
      {!online && (
        <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-fg px-4 py-2 text-sm font-medium text-bg shadow-card">
          <WifiOff size={16} /> Sem ligação · a mostrar horários programados
        </div>
      )}
      <Sheet>
        <Suspense fallback={<SkeletonRows n={5} />}>
          <div key={scrollKey} className="min-h-full">
            <Outlet />
          </div>
        </Suspense>
      </Sheet>
    </div>
  );
}
