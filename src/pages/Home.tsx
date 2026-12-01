import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Settings, Route as RouteIcon, Navigation, LocateFixed, Star, MapPinned } from 'lucide-react';
import { useStops, useRoutes } from '../data/static';
import { useFavorites } from '../stores/favorites';
import { useSettings } from '../stores/settings';
import { useGeo } from '../hooks/useGeolocation';
import { useNow } from '../hooks/useNow';
import { useMapOverlay } from '../hooks/useMapOverlay';
import { useMapStore } from '../stores/map';
import { StopCard } from '../components/StopCard';
import { Empty, SectionTitle, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';
import { useUi } from '../stores/ui';

function QuickAction({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      to={to}
      className="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-surface-2 px-2 py-3 text-[13px] font-semibold transition active:scale-[.97]"
    >
      <span className="text-accent">{icon}</span>
      {label}
    </Link>
  );
}

export function HomePage() {
  const { data: stops } = useStops();
  const { data: routes } = useRoutes();
  const favStops = useFavorites((s) => s.stops);
  const favLines = useFavorites((s) => s.lines);
  const radius = useSettings((s) => s.nearbyRadius);
  const geo = useGeo();
  const now = useNow(15_000);
  const setSnap = useUi((s) => s.setSnap);

  useEffect(() => {
    // Pedir localização automaticamente apenas se já houver permissão
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((p) => p.state === 'granted' && useGeo.getState().start())
      .catch(() => {});
    setSnap('half');
  }, [setSnap]);

  const nearby = useMemo(() => {
    if (!stops || geo.lat == null || geo.lon == null) return [];
    return stops.grid.near(geo.lat, geo.lon, radius).slice(0, 6);
  }, [stops, geo.lat, geo.lon, radius]);

  const favs = useMemo(() => (stops ? favStops.map((id) => stops.byId.get(id)).filter((s) => !!s) : []), [stops, favStops]);

  useMapOverlay(
    (set) =>
      set({
        stops: [
          ...nearby.map((n) => ({ id: n.item.id, lat: n.item.lat, lon: n.item.lon, color: '#0ea5e9' })),
          ...favs.map((s) => ({ id: s.id, lat: s.lat, lon: s.lon, color: '#f59e0b' })),
        ],
      }),
    [nearby, favs],
  );

  const nearbyKey = nearby.map((n) => n.item.id).join();
  useEffect(() => {
    if (geo.lat != null && geo.lon != null && nearby.length) {
      useMapStore.getState().fit([[geo.lon, geo.lat], ...nearby.slice(0, 4).map((n) => [n.item.lon, n.item.lat] as [number, number])], 16.5);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearbyKey]);

  return (
    <div className="pb-6">
      <div data-sheet-drag className="flex items-center gap-2 px-4 pt-1 pb-3">
        <Link
          to="/search"
          className="flex h-12 flex-1 items-center gap-3 rounded-2xl bg-surface-2 px-4 text-[15px] text-muted transition active:scale-[.99]"
          onClick={() => setSnap('full')}
        >
          <Search size={20} />
          Paragem, linha ou morada
        </Link>
        <Link to="/settings" aria-label="Definições" title="Definições" className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-2">
          <Settings size={20} />
        </Link>
      </div>

      <div className="flex gap-2 px-4">
        <QuickAction to="/plan" icon={<Navigation size={22} />} label="Planear" />
        <QuickAction to="/lines" icon={<RouteIcon size={22} />} label="Linhas" />
        <QuickAction to="/search" icon={<MapPinned size={22} />} label="Paragens" />
      </div>

      {favLines.length > 0 && routes && (
        <>
          <SectionTitle>Linhas favoritas</SectionTitle>
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
            {favLines
              .map((id) => routes.byId.get(id))
              .filter((r) => !!r)
              .map((r) => (
                <Link key={r.id} to={`/line/${r.id}`} className="flex shrink-0 items-center gap-2 rounded-2xl bg-surface-2 py-2 pr-3 pl-2">
                  <LineBadge route={r} size="sm" />
                  <span className="max-w-40 truncate text-sm font-medium">{r.long}</span>
                </Link>
              ))}
          </div>
        </>
      )}

      {favs.length > 0 && (
        <>
          <SectionTitle>
            <span className="inline-flex items-center gap-1.5">
              <Star size={13} className="fill-current" /> Favoritas
            </span>
          </SectionTitle>
          {favs.map((s) => (
            <StopCard key={s.id} stop={s} now={now} />
          ))}
        </>
      )}

      <SectionTitle>Perto de si</SectionTitle>
      {geo.status === 'ok' ? (
        !stops ? (
          <SkeletonRows n={3} />
        ) : nearby.length ? (
          nearby.map((n, i) => (i < 4 ? <StopCard key={n.item.id} stop={n.item} dist={n.dist} now={now} /> : null))
        ) : (
          <Empty title="Nenhuma paragem perto">Não há paragens STCP a menos de {radius} m. Pode alterar o raio nas definições.</Empty>
        )
      ) : geo.status === 'asking' ? (
        <SkeletonRows n={2} />
      ) : (
        <div className="mx-3 rounded-3xl border border-dashed border-line px-5 py-6 text-center">
          <LocateFixed className="mx-auto mb-2 text-accent" />
          <p className="font-semibold">Veja as partidas perto de si</p>
          <p className="mt-1 text-sm text-muted">
            {geo.status === 'denied'
              ? 'A localização está bloqueada. Ative-a nas definições do navegador.'
              : 'Use a localização para ver as paragens mais próximas com tempos em direto.'}
          </p>
          {geo.status !== 'denied' && (
            <button className="mt-4 h-11 rounded-full bg-accent px-5 text-sm font-semibold text-white active:scale-[.98]" onClick={geo.start}>
              Usar a minha localização
            </button>
          )}
        </div>
      )}

      {favs.length === 0 && (
        <p className="px-6 pt-4 text-center text-[13px] text-muted">
          Dica: toque na ⭐ de uma paragem para a fixar aqui com os tempos em direto.
        </p>
      )}
    </div>
  );
}
