import { useEffect, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Search, Settings, Route as RouteIcon, Navigation, LocateFixed, Star, Home as HomeIcon, Briefcase, MapPin, Plus, TriangleAlert, BellRing, X } from 'lucide-react';
import { useStops, useRoutes } from '../data/static';
import { useFavorites } from '../stores/favorites';
import { useSettings } from '../stores/settings';
import { usePlaces, placeHref, type SavedPlace } from '../stores/places';
import { useAlerts } from '../stores/alerts';
import { useVisibleAlerts } from '../api/alerts';
import { useAlertPrefs } from '../stores/alertPrefs';
import { useGeo } from '../hooks/useGeolocation';
import { useNow } from '../hooks/useNow';
import { useMapOverlay } from '../hooks/useMapOverlay';
import { useMapStore } from '../stores/map';
import { useUi } from '../stores/ui';
import { StopCard } from '../components/StopCard';
import { AlertCard } from '../components/AlertCard';
import { CommuteCard } from '../components/CommuteCard';
import { Empty, SectionTitle, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';
import { clock, relativeLabel } from '../domain/format';

function QuickAction({ to, icon, label, badge }: { to: string; icon: ReactNode; label: string; badge?: number }) {
  return (
    <Link
      to={to}
      className="relative flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-surface-2 px-2 py-3 text-[13px] font-semibold transition active:scale-[.97]"
    >
      <span className="text-accent">{icon}</span>
      {label}
      {!!badge && (
        <span className="absolute top-2 right-2 grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-white">{badge}</span>
      )}
    </Link>
  );
}

function PlaceChip({ kind, place }: { kind: 'home' | 'work' | 'other'; place?: SavedPlace }) {
  const Icon = kind === 'home' ? HomeIcon : kind === 'work' ? Briefcase : MapPin;
  const label = place?.label ?? (kind === 'home' ? 'Casa' : kind === 'work' ? 'Trabalho' : 'Local');
  return (
    <Link
      to={place ? placeHref(place) : `/place/${kind}`}
      className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface py-1.5 pr-3.5 pl-1.5 text-[13.5px] font-semibold transition active:scale-[.97]"
      title={place ? `Ir para ${place.label}: ${place.address}` : `Definir ${label}`}
    >
      <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-accent">
        <Icon size={15} />
      </span>
      {place ? label : <span className="text-muted">Definir {label.toLowerCase()}</span>}
    </Link>
  );
}

function ActiveAlerts({ now }: { now: number }) {
  const { alerts, remove } = useAlerts();
  if (!alerts.length) return null;
  return (
    <>
      <SectionTitle>
        <span className="inline-flex items-center gap-1.5">
          <BellRing size={13} /> Avisos de chegada
        </span>
      </SectionTitle>
      <div className="mx-3 divide-y divide-line overflow-hidden rounded-3xl border border-line">
        {alerts.map((a) => {
          const rel = relativeLabel(new Date(a.eta), now);
          return (
            <div key={a.id} className="flex items-center gap-3 px-4 py-2.5">
              <LineBadge short={a.short} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium">{a.headsign}</div>
                <div className="truncate text-[12px] text-muted">
                  {a.stopName} · {a.minutesBefore} min antes · chega {rel.unit ? `em ${rel.value} min` : clock(new Date(a.eta))}
                </div>
              </div>
              <button aria-label="Cancelar aviso" onClick={() => remove(a.id)} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface-2">
                <X size={17} />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function HomePage() {
  const { data: stops } = useStops();
  const { data: routes } = useRoutes();
  const favStops = useFavorites((s) => s.stops);
  const favLines = useFavorites((s) => s.lines);
  const { nearbyRadius: radius, startScreen } = useSettings();
  const places = usePlaces((s) => s.places);
  const { data: serviceAlerts } = useVisibleAlerts();
  const alertsHome = useAlertPrefs((s) => s.homeMode);
  const geo = useGeo();
  const now = useNow(15_000);
  const setSnap = useUi((s) => s.setSnap);

  useEffect(() => {
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((p) => p.state === 'granted' && useGeo.getState().start())
      .catch(() => {});
    setSnap(startScreen === 'map' ? 'peek' : 'half');
  }, [setSnap, startScreen]);

  const nearby = useMemo(() => {
    if (!stops || geo.lat == null || geo.lon == null) return [];
    return stops.grid.near(geo.lat, geo.lon, radius).slice(0, 6);
  }, [stops, geo.lat, geo.lon, radius]);

  const favs = useMemo(() => (stops ? favStops.map((id) => stops.byId.get(id)).filter((s) => !!s) : []), [stops, favStops]);

  // Avisos que afectam linhas favoritas ou linhas das paragens favoritas
  const myAlerts = useMemo(() => {
    if (!serviceAlerts || !routes || alertsHome === 'off') return [];
    if (alertsHome === 'all') return serviceAlerts;
    const ids = new Set([...favLines, ...favs.flatMap((s) => s.routes)]);
    const shorts = new Set([...ids].map((id) => routes.byId.get(id)?.short).filter(Boolean));
    return serviceAlerts.filter((a) => a.lines.some((l) => shorts.has(l)));
  }, [serviceAlerts, routes, favLines, favs, alertsHome]);

  useMapOverlay(
    (set) =>
      set({
        stops: [
          ...nearby.map((n) => ({ id: n.item.id, lat: n.item.lat, lon: n.item.lon, color: '#0ea5e9' })),
          ...favs.map((s) => ({ id: s.id, lat: s.lat, lon: s.lon, color: '#f59e0b' })),
        ],
        pins: places.map((p) => ({ id: p.id, lat: p.lat, lon: p.lon, kind: 'place' as const, label: p.label })),
      }),
    [nearby, favs, places],
  );

  const nearbyKey = nearby.map((n) => n.item.id).join();
  useEffect(() => {
    if (geo.lat != null && geo.lon != null && nearby.length) {
      useMapStore.getState().fit([[geo.lon, geo.lat], ...nearby.slice(0, 4).map((n) => [n.item.lon, n.item.lat] as [number, number])], 16.5);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearbyKey]);

  const home = places.find((p) => p.id === 'home');
  const work = places.find((p) => p.id === 'work');
  const others = places.filter((p) => p.kind === 'other');

  const favSection = favs.length > 0 && (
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
  );

  const nearbySection = (
    <>
      <SectionTitle>Perto de si</SectionTitle>
      {geo.status === 'ok' ? (
        !stops ? (
          <SkeletonRows n={3} />
        ) : nearby.length ? (
          nearby.slice(0, 4).map((n) => <StopCard key={n.item.id} stop={n.item} dist={n.dist} now={now} />)
        ) : (
          <Empty title="Nenhuma paragem perto">Não há paragens a menos de {radius} m. Pode alterar o raio nas definições.</Empty>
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
    </>
  );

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

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3" data-no-drag>
        <PlaceChip kind="home" place={home} />
        <PlaceChip kind="work" place={work} />
        {others.map((p) => (
          <PlaceChip key={p.id} kind="other" place={p} />
        ))}
        <Link to="/place/other" aria-label="Guardar outro local" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-dashed border-line text-muted">
          <Plus size={17} />
        </Link>
      </div>

      <div className="flex gap-2 px-4">
        <QuickAction to="/plan" icon={<Navigation size={22} />} label="Planear" />
        <QuickAction to="/lines" icon={<RouteIcon size={22} />} label="Linhas" />
        <QuickAction to="/alerts" icon={<TriangleAlert size={22} />} label="Avisos" badge={myAlerts.length || undefined} />
      </div>

      <CommuteCard />

      <ActiveAlerts now={now} />

      {myAlerts.length > 0 && (
        <>
          <SectionTitle
            action={
              <Link to="/alerts" className="text-[13px] font-semibold text-accent">
                Ver todos
              </Link>
            }
          >
            {alertsHome === 'all' ? 'Avisos da STCP' : 'Afeta as suas linhas'}
          </SectionTitle>
          <div className="mx-3 divide-y divide-line overflow-hidden rounded-3xl border border-amber-500/30 bg-amber-500/[.04]">
            {myAlerts.slice(0, 2).map((a) => (
              <AlertCard key={a.id} a={a} />
            ))}
          </div>
        </>
      )}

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

      {startScreen === 'nearby' ? (
        <>
          {nearbySection}
          {favSection}
        </>
      ) : (
        <>
          {favSection}
          {nearbySection}
        </>
      )}

      {favs.length === 0 && (
        <p className="px-6 pt-4 text-center text-[13px] text-muted">Dica: toque na ⭐ de uma paragem para a fixar aqui com os tempos em direto.</p>
      )}
    </div>
  );
}
