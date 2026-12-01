import { useMemo } from 'react';
import { Clock, MapPin, Bus, LocateFixed, X } from 'lucide-react';
import { useRoutes, useStops } from '../data/static';
import { searchRoutes } from '../data/search';
import { useGeocode, type Place } from '../api/geocode';
import { useRecents } from '../stores/recents';
import type { RouteRec, StopRec } from '../data/types';
import { LineBadge } from './ui/LineBadge';
import { SectionTitle } from './ui/Bits';
import { towardsLabel } from './StopCard';
import { useSettings } from '../stores/settings';
import { usePlaces } from '../stores/places';
import { Home as HomeIcon, Briefcase, Star } from 'lucide-react';

export interface SearchHandlers {
  onStop: (s: StopRec) => void;
  onLine?: (r: RouteRec) => void;
  onPlace: (p: Place) => void;
  onMyLocation?: () => void;
}

function Row({ icon, title, sub, onClick }: { icon: React.ReactNode; title: React.ReactNode; sub?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-surface-2 active:bg-surface-2">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{title}</span>
        {sub && <span className="block truncate text-[12.5px] text-muted">{sub}</span>}
      </span>
    </button>
  );
}

function StopRoutes({ s, routes }: { s: StopRec; routes?: Map<string, RouteRec> }) {
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {s.routes.slice(0, 8).map((id) => (
        <LineBadge key={id} route={routes?.get(id)} short={id} size="sm" className="!h-5 !min-w-7 !rounded-md !text-[11px]" />
      ))}
    </span>
  );
}

export function SearchResults({ query, handlers, showLines = true }: { query: string; handlers: SearchHandlers; showLines?: boolean }) {
  const { data: stops } = useStops();
  const { data: routes } = useRoutes();
  const places = useGeocode(query);
  const recents = useRecents();
  const q = query.trim();

  const stopHits = useMemo(() => (stops && q ? stops.search.search(q, 30) : []), [stops, q]);
  const hideNight = useSettings((s) => s.hideNight);
  const saved = usePlaces((s) => s.places);
  const lineHits = useMemo(
    () => (routes && q && showLines ? searchRoutes(routes.list.filter((r) => !hideNight || !r.night), q).slice(0, 6) : []),
    [routes, q, showLines, hideNight],
  );

  if (!q) {
    return (
      <div className="pb-6">
        {handlers.onMyLocation && <Row icon={<LocateFixed size={18} className="text-sky-500" />} title="A minha localização" onClick={handlers.onMyLocation} />}
        {saved.map((p) => (
          <Row
            key={p.id}
            icon={p.kind === 'home' ? <HomeIcon size={18} className="text-accent" /> : p.kind === 'work' ? <Briefcase size={18} className="text-accent" /> : <Star size={18} className="text-accent" />}
            title={p.label}
            sub={p.address}
            onClick={() => handlers.onPlace({ id: p.id, label: p.label, sub: p.address, lat: p.lat, lon: p.lon })}
          />
        ))}
        {recents.items.length > 0 && (
          <>
            <SectionTitle
              action={
                <button className="text-[13px] font-medium text-accent" onClick={recents.clear}>
                  Limpar
                </button>
              }
            >
              Recentes
            </SectionTitle>
            {recents.items.map((r, i) => {
              if (r.kind === 'stop') {
                const s = stops?.byId.get(r.id);
                return s ? <Row key={i} icon={<Clock size={18} />} title={s.name} sub={`${s.id} · ${towardsLabel(s)}`} onClick={() => handlers.onStop(s)} /> : null;
              }
              if (r.kind === 'line') {
                const rt = routes?.byId.get(r.id);
                return rt && handlers.onLine ? (
                  <Row key={i} icon={<LineBadge route={rt} size="sm" />} title={rt.long} onClick={() => handlers.onLine!(rt)} />
                ) : null;
              }
              return (
                <Row
                  key={i}
                  icon={<Clock size={18} />}
                  title={r.label}
                  sub={r.sub}
                  onClick={() => handlers.onPlace({ id: r.label, label: r.label, sub: r.sub ?? '', lat: r.lat, lon: r.lon })}
                />
              );
            })}
          </>
        )}
        {!recents.items.length && <p className="px-6 py-8 text-center text-sm text-muted">Pesquise pelo nome ou código da paragem (ex.: “Bolhão”, “CF2”), pelo número da linha (ex.: “200”) ou por uma morada.</p>}
      </div>
    );
  }

  return (
    <div className="pb-8">
      {lineHits.length > 0 && handlers.onLine && (
        <>
          <SectionTitle>Linhas</SectionTitle>
          {lineHits.map((r) => (
            <button key={r.id} onClick={() => handlers.onLine!(r)} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2">
              <LineBadge route={r} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{r.long}</span>
            </button>
          ))}
        </>
      )}
      {stopHits.length > 0 && (
        <>
          <SectionTitle>Paragens</SectionTitle>
          {stopHits.map((s) => (
            <button key={s.id} onClick={() => handlers.onStop(s)} className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
              <span
                className={
                  s.agency === 'metro'
                    ? 'mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-900 text-[15px] font-black text-white'
                    : 'mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent'
                }
              >
                {s.agency === 'metro' ? 'M' : <Bus size={18} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-[15px] font-semibold">{s.name}</span>
                  <span className="shrink-0 text-[12px] font-medium text-faint">{s.agency === 'metro' ? 'Metro' : s.id}</span>
                </span>
                {s.towards.length > 0 && <span className="block truncate text-[12.5px] text-muted">{towardsLabel(s)}</span>}
                <StopRoutes s={s} routes={routes?.byId} />
              </span>
            </button>
          ))}
        </>
      )}
      {(places.data?.length ?? 0) > 0 && (
        <>
          <SectionTitle>Locais e moradas</SectionTitle>
          {places.data!.map((p) => (
            <Row key={p.id} icon={<MapPin size={18} />} title={p.label} sub={p.sub} onClick={() => handlers.onPlace(p)} />
          ))}
        </>
      )}
      {!stopHits.length && !lineHits.length && !places.data?.length && !places.isFetching && (
        <div className="px-6 py-10 text-center text-sm text-muted">
          <X className="mx-auto mb-2" />
          Sem resultados para “{q}”.
        </div>
      )}
    </div>
  );
}
