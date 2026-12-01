import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRightLeft, Bus, Star, AlertTriangle, CalendarClock } from 'lucide-react';
import clsx from 'clsx';
import { routeOf, useRoutes, useShapes, useStops, useTimetable } from '../data/static';
import { useLiveVehicles } from '../hooks/useLiveVehicles';
import { alertsForLines, useServiceAlerts } from '../api/alerts';
import { AlertCard } from '../components/AlertCard';
import { useMapOverlay } from '../hooks/useMapOverlay';
import { useServiceDay } from '../hooks/useServiceDay';
import { useMapStore } from '../stores/map';
import { useFavorites } from '../stores/favorites';
import { useRecents } from '../stores/recents';
import { useUi } from '../stores/ui';
import { estimateProgress } from '../domain/eta';
import { addDays, DAY_TYPE_LABEL, lisbonClock, servicesForDate } from '../domain/serviceDay';
import { tripKey } from '../domain/tripKey';
import { BackButton, Banner, Chip, Empty, IconButton, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';

type Tab = 'stops' | 'schedule';

function dayOptions(today: string) {
  const fmt = new Intl.DateTimeFormat('pt-PT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, i) => {
    const ymd = addDays(today, i);
    const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)));
    return { ymd, label: i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : fmt.format(d).replace('.', '') };
  });
}

export default function LinePage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: routes } = useRoutes();
  const { data: stops } = useStops();
  const { data: shapes } = useShapes();
  const { data: tt } = useTimetable();
  const route = routeOf(routes, decodeURIComponent(id));
  const { vehicles: allVehicles } = useLiveVehicles(true);
  const { data: serviceAlerts } = useServiceAlerts();
  const day = useServiceDay();
  const fav = useFavorites((s) => (route ? s.lines.includes(route.id) : false));
  const toggleFav = useFavorites((s) => s.toggleLine);
  const pushRecent = useRecents((s) => s.push);
  const setSnap = useUi((s) => s.setSnap);

  const paramStop = params.get('stop');
  const initialDir = useMemo(() => {
    if (!route) return 0;
    const d = params.get('dir');
    if (d != null) return +d;
    if (paramStop) return route.dirs.find((x) => x.stops.includes(paramStop))?.dir ?? route.dirs[0].dir;
    return route.dirs[0].dir;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);
  const [dir, setDir] = useState(initialDir);
  useEffect(() => setDir(initialDir), [initialDir]);
  const tab: Tab = params.get('tab') === 'schedule' ? 'schedule' : 'stops';
  const setTab = (t: Tab) => setParams((p) => (p.set('tab', t), p), { replace: true });

  const today = day?.ymd ?? lisbonClock().ymd;
  const [date, setDate] = useState(today);
  const dirRec = route?.dirs.find((d) => d.dir === dir) ?? route?.dirs[0];
  const [schedStop, setSchedStop] = useState<string | null>(paramStop);
  const selectedStop = schedStop && dirRec?.stops.includes(schedStop) ? schedStop : dirRec?.stops[0];

  useEffect(() => {
    setSnap('half');
    if (route) pushRecent({ kind: 'line', id: route.id });
  }, [route, setSnap, pushRecent]);

  // Mapa: percurso do sentido seleccionado + paragens + autocarros
  useMapOverlay(
    (set) => {
      if (!route || !dirRec || !stops) return;
      set({
        shapes: shapes
          ? route.dirs.map((d) => ({
              id: `${route.id}-${d.dir}`,
              coords: (shapes.get(d.shape) ?? []).map(([a, b]) => [b, a] as [number, number]),
              color: route.color,
              faded: d.dir !== dirRec.dir,
              width: d.dir === dirRec.dir ? 5 : 3,
            }))
          : [],
        stops: dirRec.stops.flatMap((sid) => {
          const s = stops.byId.get(sid);
          return s ? [{ id: s.id, lat: s.lat, lon: s.lon, color: route.color, big: sid === selectedStop && tab === 'schedule' }] : [];
        }),
        vehicles: { routes: [route.id] },
      });
    },
    [route, dirRec, stops, shapes, selectedStop, tab],
  );

  useEffect(() => {
    if (!dirRec || !stops) return;
    useMapStore.getState().fit(dirRec.stops.map((sid) => stops.byId.get(sid)).filter((s) => !!s).map((s) => [s!.lon, s!.lat]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirRec?.shape, !!stops]);

  // Autocarros ao vivo posicionados entre paragens
  const liveBuses = useMemo(() => {
    if (!route || !dirRec || !stops) return [];
    const pts = dirRec.stops.map((sid) => stops.byId.get(sid)).filter((s) => !!s) as { lat: number; lon: number }[];
    const zeros = pts.map(() => 0);
    return allVehicles
      .filter((v) => v.route === route.id && v.dir === dirRec.dir)
      .map((v) => ({ v, p: estimateProgress(pts, zeros, v, 0) }))
      .filter((x) => x.p.offRoute < 400);
  }, [route, dirRec, stops, allVehicles]);

  // Horário da paragem seleccionada no dia escolhido
  const schedule = useMemo(() => {
    if (!tt || !route || !dirRec || !selectedStop) return null;
    const svc = date === today && day ? day.today : servicesForDate(tt.tt, date);
    const deps = tt
      .departures(selectedStop, svc.services, 0, 30 * 3600)
      .filter((d) => d.pattern.route === route.id && d.pattern.dir === dirRec.dir);
    const byHour = new Map<number, { min: string; key: string; headsign: string }[]>();
    for (const d of deps) {
      const h = Math.floor(d.sec / 3600);
      if (!byHour.has(h)) byHour.set(h, []);
      byHour.get(h)!.push({ min: String(Math.floor((d.sec % 3600) / 60)).padStart(2, '0'), key: d.row[0], headsign: d.pattern.headsign });
    }
    const variants = [...new Set(deps.map((d) => d.pattern.headsign))];
    return { byHour, count: deps.length, svc, variants };
  }, [tt, route, dirRec, selectedStop, date, today, day]);

  if (!routes || !stops) return <SkeletonRows n={8} />;
  if (!route || !dirRec)
    return (
      <div>
        <div className="px-3 pt-1">
          <BackButton />
        </div>
        <Empty icon={<AlertTriangle />} title="Linha não encontrada" />
      </div>
    );

  const nowSec = day?.sec ?? 0;
  const currentHour = Math.floor(nowSec / 3600);

  return (
    <div className="pb-8">
      <header data-sheet-drag className="sticky top-0 z-10 bg-surface px-3 pt-1 pb-2">
        <div className="flex items-center gap-2">
          <BackButton fallback="/lines" />
          <LineBadge route={route} size="lg" />
          <h1 className="min-w-0 flex-1 text-[16px] leading-snug font-bold">{route.long}</h1>
          <IconButton label={fav ? 'Remover linha dos favoritos' : 'Adicionar linha aos favoritos'} aria-pressed={fav} onClick={() => toggleFav(route.id)}>
            <Star size={22} className={clsx(fav ? 'fill-amber-400 text-amber-400' : 'text-muted')} />
          </IconButton>
        </div>

        {route.dirs.length > 1 ? (
          <button
            className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 py-2.5 text-left active:scale-[.99]"
            onClick={() => setDir(route.dirs.find((d) => d.dir !== dirRec.dir)!.dir)}
            aria-label="Trocar sentido"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-muted">Sentido</span>
              <span className="block truncate font-semibold">→ {dirRec.headsign}</span>
            </span>
            <ArrowRightLeft size={20} className="text-accent" />
          </button>
        ) : (
          <div className="mt-2 rounded-2xl bg-surface-2 px-4 py-2.5 font-semibold">→ {dirRec.headsign}</div>
        )}

        <div className="mt-2 grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1" role="tablist">
          {(['stops', 'schedule'] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={clsx('h-9 rounded-xl text-sm font-semibold transition', tab === t ? 'bg-surface shadow-sm' : 'text-muted')}
            >
              {t === 'stops' ? `${route.agency === 'metro' ? 'Estações' : 'Paragens'} · ${liveBuses.length} ${route.agency === 'metro' ? 'em circulação' : 'ao vivo'}` : 'Horário'}
            </button>
          ))}
        </div>
      </header>

      {route.agency === 'stcp' &&
        alertsForLines(serviceAlerts, [route.short]).length > 0 && (
          <div className="mx-3 mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-amber-500/30 bg-amber-500/[.04]">
            {alertsForLines(serviceAlerts, [route.short])
              .slice(0, 3)
              .map((a) => (
                <AlertCard key={a.id} a={a} compact />
              ))}
          </div>
        )}

      {tab === 'stops' ? (
        <ol className="px-4 pt-2">
          {dirRec.stops.map((sid, i) => {
            const s = stops.byId.get(sid);
            const here = liveBuses.filter((b) => Math.round(b.p.pos) === i);
            const last = i === dirRec.stops.length - 1;
            return (
              <li key={`${sid}-${i}`} className="relative flex min-h-[50px] gap-3">
                <div className="relative flex w-6 shrink-0 justify-center">
                  <div className="absolute w-[5px] rounded-full" style={{ background: route.color, top: i === 0 ? '50%' : 0, bottom: last ? '50%' : 0 }} />
                  <div className="relative z-[1] mt-[18px] h-3.5 w-3.5 rounded-full border-[3px] bg-surface" style={{ borderColor: route.color }} />
                  {here.length > 0 && (
                    <Link
                      to={`/trip/${encodeURIComponent(tripKey(here[0].v.tripId))}?tid=${encodeURIComponent(here[0].v.tripId)}`}
                      className="absolute top-[11px] z-[2] grid h-7 w-7 place-items-center rounded-full border-2 border-white text-white shadow-md"
                      style={{ background: route.color }}
                      aria-label={`Autocarro ${here[0].v.fleet ?? ''} perto de ${s?.name ?? sid}`}
                    >
                      <Bus size={14} />
                    </Link>
                  )}
                </div>
                <Link to={`/stop/${encodeURIComponent(sid)}`} className="flex min-w-0 flex-1 items-center justify-between gap-2 border-b border-line py-2.5">
                  <span className="truncate text-[15px] font-medium">{s?.name ?? sid}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {here.length > 1 && <span className="text-[11px] font-semibold text-live">{here.length} autocarros</span>}
                    {s && s.routes.length > 1 && (
                      <span className="hidden gap-0.5 sm:flex">
                        {s.routes
                          .filter((r) => r !== route.id)
                          .slice(0, 4)
                          .map((r) => (
                            <LineBadge key={r} route={routes.byId.get(r)} size="sm" className="!h-5 !min-w-7 !text-[10px]" />
                          ))}
                      </span>
                    )}
                    {route.agency === 'stcp' && <span className="text-[11px] text-faint">{sid}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="pt-2">
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2" data-no-drag>
            {dayOptions(today).map((o) => (
              <Chip key={o.ymd} active={date === o.ymd} onClick={() => setDate(o.ymd)}>
                {o.label}
              </Chip>
            ))}
          </div>
          <label className="mx-4 mt-1 block">
            <span className="text-[12px] font-medium text-muted">Paragem</span>
            <select
              value={selectedStop}
              onChange={(e) => setSchedStop(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-[15px] font-medium"
            >
              {dirRec.stops.slice(0, -1).map((sid, i) => (
                <option key={`${sid}-${i}`} value={sid}>
                  {stops.byId.get(sid)?.name ?? sid}{route.agency === 'stcp' ? ` (${sid})` : ''}
                </option>
              ))}
            </select>
          </label>
          {schedule && (
            <p className="px-5 pt-3 text-[12.5px] text-muted">
              {DAY_TYPE_LABEL[schedule.svc.dayType]} · {schedule.count} partidas
            </p>
          )}
          {schedule?.svc.estimated && (
            <Banner>
              <CalendarClock size={15} className="mr-1.5 -mt-0.5 inline" />
              Horário estimado a partir do último horário oficial de {DAY_TYPE_LABEL[schedule.svc.dayType].toLowerCase()}.
            </Banner>
          )}
          {schedule && schedule.count > 0 ? (
            <div className="mx-4 mt-2 overflow-hidden rounded-2xl border border-line">
              {[...schedule.byHour.entries()].map(([h, mins]) => (
                <div key={h} className={clsx('flex gap-3 border-b border-line px-3 py-2 last:border-0', date === today && h === currentHour && 'bg-accent-soft')}>
                  <span className="tabular w-8 shrink-0 pt-0.5 text-[15px] font-bold">{String(h % 24).padStart(2, '0')}</span>
                  <span className="tabular flex flex-wrap gap-x-3 gap-y-1 text-[15px]">
                    {mins.map((m, k) => {
                      const sec = h * 3600 + +m.min * 60;
                      const past = date === today && sec < nowSec - 60;
                      return (
                        <span key={k} className={clsx(past && 'text-faint')} title={m.headsign}>
                          {m.min}
                          {schedule.variants.length > 1 && m.headsign !== dirRec.headsign && <sup className="text-[9px] text-accent">*</sup>}
                        </span>
                      );
                    })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty icon={<CalendarClock />} title="Sem partidas neste dia" />
          )}
          {schedule && schedule.variants.length > 1 && (
            <p className="px-5 pt-2 text-[12px] text-muted">
              <span className="text-accent">*</span> viagens com destino diferente de {dirRec.headsign} ({schedule.variants.filter((v) => v !== dirRec.headsign).join(', ')})
            </p>
          )}
          <p className="px-5 pt-3 text-[12px] text-faint">Horas a partir do horário oficial (GTFS).</p>
        </div>
      )}
    </div>
  );
}
