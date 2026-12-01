import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Home as HomeIcon, Briefcase, MapPin, ArrowUpDown, CircleDot, Flag, Footprints, MapPinned, ChevronRight, ChevronLeft, Clock, AlertTriangle, CalendarClock } from 'lucide-react';
import clsx from 'clsx';
import { useRoutes, useShapes, useStops, useTimetable } from '../data/static';
import { reverseGeocode } from '../api/geocode';
import { useRealtime } from '../api/realtime';
import { useGeo } from '../hooks/useGeolocation';
import { useNow } from '../hooks/useNow';
import { useServiceDay } from '../hooks/useServiceDay';
import { useMapOverlay } from '../hooks/useMapOverlay';
import { useMapStore, type ShapeOverlay } from '../stores/map';
import { useRecents } from '../stores/recents';
import { usePlaces } from '../stores/places';
import { useUi } from '../stores/ui';
import { usePlanner } from '../planner/usePlanner';
import type { Itinerary, Leg, Place } from '../planner/raptor';
import { addDays, lisbonClock, serviceSecondsToDate } from '../domain/serviceDay';
import { clock, formatDistance, formatDuration, relativeLabel } from '../domain/format';
import { nearestOnPath } from '../domain/geo';
import { tripKey } from '../domain/tripKey';
import { SearchResults } from '../components/SearchResults';
import { BackButton, Banner, Chip, Empty, IconButton, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';
import { LiveIcon } from '../components/ui/LiveIcon';

type Field = 'from' | 'to';

function parsePlace(v: string | null, label: string | null): Place | null {
  if (!v) return null;
  const [lat, lon] = v.split(',').map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, name: label || 'Local no mapa' };
}

const fmtPlace = (p: Place) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;

function durationMin(it: Itinerary) {
  return Math.max(1, Math.round((it.end - it.start) / 60));
}

function LegChain({ it, routes }: { it: Itinerary; routes: ReturnType<typeof useRoutes>['data'] }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {it.legs.map((l, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <ChevronRight size={14} className="text-faint" />}
          {l.kind === 'walk' ? (
            <span className="inline-flex items-center text-[12px] text-muted">
              <Footprints size={15} />
              {Math.max(1, Math.round((l.end - l.start) / 60))}
            </span>
          ) : (
            <LineBadge route={routes?.byId.get(l.route)} short={l.route} size="sm" />
          )}
        </span>
      ))}
    </div>
  );
}

function FirstBusLive({ leg, ymd }: { leg: Extract<Leg, { kind: 'bus' }>; ymd: string }) {
  const rt = useRealtime(leg.fromStop, { enabled: !leg.tripKey.startsWith('M:') });
  const a = rt.data?.arrivals.find((x) => tripKey(x.tripId) === leg.tripKey);
  if (!a) return null;
  const sched = serviceSecondsToDate(ymd, leg.start).getTime();
  const delay = Math.round((new Date(a.eta).getTime() - sched) / 60000);
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-live">
      <LiveIcon size={10} /> {clock(new Date(a.eta))}
      {Math.abs(delay) >= 1 && <span className={delay > 0 ? 'text-late' : 'text-warn'}>({delay > 0 ? `+${delay}` : delay} min)</span>}
    </span>
  );
}

export default function PlannerPage() {
  const [params, setParams] = useSearchParams();
  const from = useMemo(() => parsePlace(params.get('from'), params.get('fromLabel')), [params]);
  const to = useMemo(() => parsePlace(params.get('to'), params.get('toLabel')), [params]);
  const [editing, setEditing] = useState<Field | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const geo = useGeo();
  const now = useNow(30_000);
  const day = useServiceDay();
  const { data: routes } = useRoutes();
  const { data: stops } = useStops();
  const { data: shapes } = useShapes();
  const { data: tt } = useTimetable();
  const pushRecent = useRecents((s) => s.push);
  const savedPlaces = usePlaces((s) => s.places);
  const setSnap = useUi((s) => s.setSnap);

  const clockNow = lisbonClock(new Date(now));
  const ymd = params.get('d') ?? clockNow.ymd;
  const timeParam = params.get('t');
  const dep = timeParam ? +timeParam.slice(0, 2) * 3600 + +timeParam.slice(3, 5) * 60 : ymd === clockNow.ymd ? clockNow.sec : 6 * 3600;
  const isToday = ymd === clockNow.ymd;

  const update = (patch: Record<string, string | null>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(patch)) v == null ? p.delete(k) : p.set(k, v);
        return p;
      },
      { replace: true },
    );

  const setPlace = (field: Field, p: Place) => {
    update({ [field]: fmtPlace(p), [`${field}Label`]: p.name });
    setEditing(null);
    setQuery('');
    setSelected(null);
    useMapStore.getState().set({ pick: null });
  };

  // Origem por omissão: localização actual
  useEffect(() => {
    if (!from && !params.get('from')) geo.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!from && geo.status === 'ok' && geo.lat != null && geo.lon != null) setPlace('from', { lat: geo.lat, lon: geo.lon, name: 'A minha localização' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.status]);

  useEffect(() => {
    setSnap(editing || !to ? 'full' : selected != null ? 'half' : 'half');
  }, [editing, to, selected, setSnap]);

  const { loading, res } = usePlanner({
    from,
    to,
    ymd,
    dep: Math.floor(dep / 60) * 60,
    dayType: isToday ? day?.today.dayType : null,
  });
  const its = res?.itineraries ?? [];
  const sel = selected != null ? its[selected] : null;

  // Mapa
  useMapOverlay(
    (set) => {
      const pins = [
        ...(from ? [{ id: 'from', lat: from.lat, lon: from.lon, kind: 'origin' as const, label: from.name }] : []),
        ...(to ? [{ id: 'to', lat: to.lat, lon: to.lon, kind: 'destination' as const, label: to.name }] : []),
      ];
      const show = sel ?? its[0];
      const legShapes: ShapeOverlay[] = [];
      if (show && tt && shapes && stops) {
        show.legs.forEach((l, i) => {
          if (l.kind === 'walk') {
            legShapes.push({ id: `w${i}`, coords: [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]], color: '#64748b', dashed: true });
          } else {
            const p = tt.tt.patterns[l.pi];
            const path = shapes.get(p.shape) ?? [];
            const a = stops.byId.get(l.fromStop);
            const b = stops.byId.get(l.toStop);
            let coords = path;
            if (a && b && path.length > 2) {
              const ia = nearestOnPath(path, a.lat, a.lon).seg;
              const ib = nearestOnPath(path.slice(ia), b.lat, b.lon).seg + ia + 1;
              coords = path.slice(ia, ib + 1);
            }
            legShapes.push({ id: `b${i}`, coords: coords.map(([la, lo]) => [lo, la]), color: routes?.byId.get(l.route)?.color ?? '#E73324', width: 5, faded: !sel && false });
          }
        });
      }
      const legStops = show
        ? show.legs.flatMap((l) => (l.kind === 'bus' ? [l.fromStop, l.toStop] : [])).flatMap((id) => {
            const s = stops?.byId.get(id);
            return s ? [{ id: s.id, lat: s.lat, lon: s.lon, color: '#0f1420' }] : [];
          })
        : [];
      set({
        pins,
        shapes: legShapes,
        stops: legStops,
        vehicles: show ? { tripKeys: show.legs.flatMap((l) => (l.kind === 'bus' ? [l.tripKey] : [])) } : null,
      });
    },
    [from, to, sel, its, tt, shapes, stops, routes],
  );

  const shown = sel ?? its[0];
  useEffect(() => {
    const pts: [number, number][] = [];
    if (from) pts.push([from.lon, from.lat]);
    if (to) pts.push([to.lon, to.lat]);
    if (shown && stops)
      for (const l of shown.legs)
        if (l.kind === 'bus')
          for (const id of l.stops) {
            const s = stops.byId.get(id);
            if (s) pts.push([s.lon, s.lat]);
          }
    if (pts.length) useMapStore.getState().fit(pts, 15.5);
  }, [from, to, shown, stops]);

  const pickOnMap = (field: Field) => {
    setEditing(null);
    setSnap('peek');
    useMapStore.getState().set({
      pick: async (p) => {
        const name = (await reverseGeocode(p.lat, p.lon)) ?? 'Local no mapa';
        setPlace(field, { ...p, name });
      },
    });
  };
  const picking = useMapStore((s) => !!s.pick);

  // ---------- Modo de edição (pesquisa de origem/destino)
  if (editing) {
    return (
      <div>
        <div data-sheet-drag className="sticky top-0 z-10 flex items-center gap-1 bg-surface px-3 pt-1 pb-2">
          <IconButton label="Voltar" className="-ml-2" onClick={() => setEditing(null)}>
            <ChevronLeft size={26} />
          </IconButton>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={editing === 'from' ? 'De onde?' : 'Para onde?'}
            className="h-12 min-w-0 flex-1 rounded-2xl bg-surface-2 px-4 text-[16px] outline-none placeholder:text-faint"
            aria-label={editing === 'from' ? 'Origem' : 'Destino'}
          />
        </div>
        <button onClick={() => pickOnMap(editing)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2 text-muted">
            <MapPinned size={18} />
          </span>
          <span className="font-medium">Escolher no mapa</span>
        </button>
        <SearchResults
          query={query}
          showLines={false}
          handlers={{
            onMyLocation: () => {
              geo.start();
              if (geo.lat != null && geo.lon != null) setPlace(editing, { lat: geo.lat, lon: geo.lon, name: 'A minha localização' });
            },
            onStop: (s) => {
              pushRecent({ kind: 'stop', id: s.id });
              setPlace(editing, { lat: s.lat, lon: s.lon, name: s.name });
            },
            onPlace: (p) => {
              pushRecent({ kind: 'place', label: p.label, sub: p.sub, lat: p.lat, lon: p.lon });
              setPlace(editing, { lat: p.lat, lon: p.lon, name: p.label });
            },
          }}
        />
      </div>
    );
  }

  const fieldBtn = (field: Field, p: Place | null) => (
    <button onClick={() => setEditing(field)} className="flex h-12 w-full items-center gap-3 rounded-2xl bg-surface-2 px-3 text-left">
      {field === 'from' ? <CircleDot size={18} className="shrink-0 text-emerald-600" /> : <Flag size={18} className="shrink-0 text-accent" />}
      <span className={clsx('truncate text-[15px]', p ? 'font-medium' : 'text-faint')}>{p?.name ?? (field === 'from' ? 'Origem' : 'Para onde?')}</span>
    </button>
  );

  return (
    <div className="pb-8">
      <div data-sheet-drag className="px-3 pt-1 pb-2">
        <div className="flex items-center gap-1">
          <BackButton />
          <h1 className="text-[22px] font-bold">Planear viagem</h1>
        </div>
        {picking && (
          <div className="mt-2 flex items-center justify-between rounded-2xl bg-sky-500/10 px-4 py-3 text-sm font-medium text-sky-700 dark:text-sky-300">
            Toque no mapa para escolher o local
            <button className="font-semibold" onClick={() => useMapStore.getState().set({ pick: null })}>
              Cancelar
            </button>
          </div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <div className="flex-1 space-y-2">
            {fieldBtn('from', from)}
            {fieldBtn('to', to)}
          </div>
          <IconButton
            label="Trocar origem e destino"
            className="bg-surface-2"
            onClick={() => {
              update({
                from: to ? fmtPlace(to) : null,
                fromLabel: to?.name ?? null,
                to: from ? fmtPlace(from) : null,
                toLabel: from?.name ?? null,
              });
              setSelected(null);
            }}
          >
            <ArrowUpDown size={20} />
          </IconButton>
        </div>
        <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto" data-no-drag>
          <Chip active={!timeParam && isToday} onClick={() => update({ t: null, d: null })}>
            <Clock size={15} /> Agora
          </Chip>
          <label className={clsx('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium', timeParam ? 'border-transparent bg-fg text-bg' : 'border-line')}>
            Partir às
            <input
              type="time"
              value={timeParam ?? `${String(Math.floor(dep / 3600) % 24).padStart(2, '0')}:${String(Math.floor((dep % 3600) / 60)).padStart(2, '0')}`}
              onChange={(e) => update({ t: e.target.value || null })}
              className="bg-transparent outline-none"
              aria-label="Hora de partida"
            />
          </label>
          <Chip active={ymd === addDays(clockNow.ymd, 1)} onClick={() => update({ d: ymd === addDays(clockNow.ymd, 1) ? null : addDays(clockNow.ymd, 1), t: timeParam ?? '08:00' })}>
            Amanhã
          </Chip>
        </div>
      </div>

      {!to || !from ? (
        <>
          {savedPlaces.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-2" data-no-drag>
              {savedPlaces.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPlace('to', { lat: p.lat, lon: p.lon, name: p.label })}
                  className="flex shrink-0 items-center gap-2 rounded-full border border-line py-1.5 pr-3.5 pl-1.5 text-[13.5px] font-semibold"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-accent">
                    {p.kind === 'home' ? <HomeIcon size={15} /> : p.kind === 'work' ? <Briefcase size={15} /> : <MapPin size={15} />}
                  </span>
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <Empty icon={<Flag />} title="Para onde quer ir?">
            Escolha uma morada, um local ou uma paragem. Calculamos o melhor percurso com autocarros da STCP e Metro.
          </Empty>
        </>
      ) : loading && !its.length ? (
        <SkeletonRows n={4} />
      ) : res?.error ? (
        <Banner tone="error">Não foi possível calcular o percurso: {res.error}</Banner>
      ) : sel ? (
        <ItineraryDetail it={sel} ymd={ymd} onBack={() => setSelected(null)} />
      ) : (
        <>
          {res?.estimated && (
            <Banner>
              <CalendarClock size={15} className="mr-1.5 -mt-0.5 inline" />
              Percursos calculados com o último horário oficial conhecido.
            </Banner>
          )}
          {its.length === 0 && !res?.walk && (
            <Empty icon={<AlertTriangle />} title="Sem percursos encontrados">
              Tente outra hora ou um ponto mais perto de uma paragem.
            </Empty>
          )}
          <div className="space-y-2 px-3 pt-1">
            {its.map((it, i) => {
              const firstBus = it.legs.find((l) => l.kind === 'bus') as Extract<Leg, { kind: 'bus' }> | undefined;
              const leave = serviceSecondsToDate(ymd, it.start);
              const rel = relativeLabel(leave, now);
              return (
                <button key={i} onClick={() => setSelected(i)} className="w-full rounded-3xl border border-line bg-surface p-4 text-left transition hover:bg-surface-2 active:scale-[.995]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="tabular text-[18px] font-bold">
                        {clock(leave)} – {clock(serviceSecondsToDate(ymd, it.end))}
                      </div>
                      <div className="mt-0.5 text-[13px] text-muted">
                        {it.transfers === 0 ? 'Direto' : `${it.transfers} ${it.transfers === 1 ? 'transbordo' : 'transbordos'}`} · {formatDistance(it.walkMeters)} a pé
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="tabular text-[18px] font-bold">{formatDuration(durationMin(it))}</div>
                      {isToday && <div className="text-[12px] text-muted">sair {rel.unit ? `em ${rel.value} min` : rel.value === 'Agora' ? 'agora' : `às ${rel.value}`}</div>}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <LegChain it={it} routes={routes} />
                    {isToday && firstBus && <FirstBusLive leg={firstBus} ymd={ymd} />}
                  </div>
                </button>
              );
            })}
            {res?.walk && (
              <div className="flex items-center gap-3 rounded-3xl border border-dashed border-line p-4 text-sm text-muted">
                <Footprints size={20} />A pé: {formatDuration(durationMin(res.walk))} · {formatDistance(res.walk.walkMeters)}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ItineraryDetail({ it, ymd, onBack }: { it: Itinerary; ymd: string; onBack: () => void }) {
  const { data: routes } = useRoutes();
  const { data: stops } = useStops();
  const t = (s: number) => clock(serviceSecondsToDate(ymd, s));
  return (
    <div className="px-3">
      <button onClick={onBack} className="mb-2 inline-flex items-center gap-1 px-1 text-sm font-semibold text-accent">
        <ChevronLeft size={16} /> Todas as opções
      </button>
      <div className="mb-3 rounded-2xl bg-surface-2 px-4 py-3">
        <span className="tabular text-[18px] font-bold">
          {t(it.start)} – {t(it.end)}
        </span>
        <span className="ml-2 text-sm text-muted">{formatDuration(durationMin(it))}</span>
      </div>
      <ol className="space-y-1">
        {it.legs.map((l, i) => {
          if (l.kind === 'walk') {
            return (
              <li key={i} className="flex gap-3 px-1 py-2">
                <div className="grid w-12 shrink-0 place-items-center text-muted">
                  <Footprints size={20} />
                </div>
                <div className="text-sm">
                  <div className="font-medium">
                    Andar {formatDistance(l.meters)} · {Math.max(1, Math.round((l.end - l.start) / 60))} min
                  </div>
                  <div className="text-muted">até {i === it.legs.length - 1 ? l.to.name : `${l.to.name}${l.toStop ? ` (${l.toStop})` : ''}`}</div>
                </div>
              </li>
            );
          }
          const r = routes?.byId.get(l.route);
          return (
            <li key={i} className="overflow-hidden rounded-2xl border border-line">
              <Link
                to={`/trip/${encodeURIComponent(l.tripKey)}?day=${ymd}&stop=${encodeURIComponent(l.fromStop)}`}
                className="flex items-center gap-3 p-3 hover:bg-surface-2"
              >
                <LineBadge route={r} short={l.route} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">→ {l.headsign}</div>
                  <div className="text-[12px] text-muted">
                    {l.stops.length - 1} paragens · {Math.round((l.end - l.start) / 60)} min
                  </div>
                </div>
                <ChevronRight size={18} className="text-faint" />
              </Link>
              <div className="border-t border-line px-4 py-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="truncate">
                    <span className="text-muted">Entrar em </span>
                    <span className="font-semibold">{stops?.byId.get(l.fromStop)?.name}</span> <span className="text-faint">{l.fromStop}</span>
                  </span>
                  <span className="tabular font-semibold">{t(l.start)}</span>
                </div>
                <div className="mt-1 flex justify-between gap-2">
                  <span className="truncate">
                    <span className="text-muted">Sair em </span>
                    <span className="font-semibold">{stops?.byId.get(l.toStop)?.name}</span> <span className="text-faint">{l.toStop}</span>
                  </span>
                  <span className="tabular font-semibold">{t(l.end)}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
