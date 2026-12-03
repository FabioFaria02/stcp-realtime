import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Bus, Crosshair, AlertTriangle, Share2 } from 'lucide-react';
import clsx from 'clsx';
import { useRoutes, useShapes, useStops, useTimetable } from '../data/static';
import { useRealtime, useVehicles } from '../api/realtime';
import { useNow } from '../hooks/useNow';
import { useMetroVehicles } from '../hooks/useLiveVehicles';
import { useServiceDay } from '../hooks/useServiceDay';
import { useMapOverlay } from '../hooks/useMapOverlay';
import { useMapStore } from '../stores/map';
import { useUi } from '../stores/ui';
import { tripKey } from '../domain/tripKey';
import { estimateProgress, projectTimes } from '../domain/eta';
import { lisbonClock, serviceSecondsToDate, servicesForDate } from '../domain/serviceDay';
import { ago, clock, secToClock } from '../domain/format';
import { BackButton, Empty, IconButton, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';
import { LiveIcon } from '../components/ui/LiveIcon';
import { AlertButton } from '../components/AlertButton';
import { toast } from '../stores/toasts';

export function TripPage() {
  const { key: rawKey = '' } = useParams();
  const key = decodeURIComponent(rawKey);
  const [params] = useSearchParams();
  const tid = params.get('tid');
  const originStop = params.get('stop');
  const { data: tt } = useTimetable();
  const { data: stops } = useStops();
  const { data: routes } = useRoutes();
  const { data: shapes } = useShapes();
  const day = useServiceDay();
  const vehicles = useVehicles(!key.startsWith('M:'));
  const rt = useRealtime(originStop ?? undefined, { enabled: !key.startsWith('M:') });
  const now = useNow(5_000);
  const [follow, setFollow] = useState(true);
  const setSnap = useUi((s) => s.setSnap);
  useEffect(() => setSnap('half'), [setSnap]);

  const serviceYmd = params.get('day') ?? day?.ymd ?? lisbonClock().ymd;
  const services = useMemo(() => {
    if (!tt) return undefined;
    if (day && serviceYmd === day.ymd) return day.today.services;
    if (day && serviceYmd === day.yesterdayYmd) return day.yesterday.services;
    return servicesForDate(tt.tt, serviceYmd).services;
  }, [tt, day, serviceYmd]);

  const row = useMemo(() => (tt ? tt.findTrip(key, services) : undefined), [tt, key, services]);
  const pattern = row && tt ? tt.pattern(row) : undefined;
  const route = pattern ? routes?.byId.get(pattern.route) : routes?.byId.get(key.split('_')[0]);
  const times = useMemo(() => (row && tt ? tt.times(row) : []), [row, tt]);
  const patternStops = useMemo(() => (pattern && stops ? pattern.stops.map((id) => stops.byId.get(id)) : []), [pattern, stops]);

  const isMetro = route?.agency === 'metro';
  const metroVehicles = useMetroVehicles(isMetro);
  const vehicle = isMetro ? metroVehicles.find((v) => v.tripId === key) : vehicles.data?.vehicles.find((v) => tripKey(v.tripId) === key || v.tripId === tid);
  const nowSec = (now - serviceSecondsToDate(serviceYmd, 0).getTime()) / 1000;

  // Atraso: preferir a previsão da STCP na paragem de origem; senão inferir pela posição GPS
  const progress = useMemo(() => {
    if (!vehicle || !patternStops.length || patternStops.some((s) => !s)) return null;
    return estimateProgress(patternStops as { lat: number; lon: number }[], times, vehicle, nowSec);
  }, [vehicle, patternStops, times, nowSec]);

  const rtArrival = rt.data?.arrivals.find((a) => tripKey(a.tripId) === key);
  const originIdx = originStop && pattern ? pattern.stops.indexOf(originStop) : -1;
  let delay = progress?.delay ?? 0;
  let official = false;
  if (rtArrival && originIdx >= 0 && (!progress || progress.pos <= originIdx + 0.5)) {
    delay = (new Date(rtArrival.eta).getTime() - serviceSecondsToDate(serviceYmd, times[originIdx]).getTime()) / 1000;
    official = true;
  }
  const live = (!!vehicle && !isMetro) || !!rtArrival;
  const pos = progress?.pos ?? (live ? -1 : times.findIndex((t) => t > nowSec) - 0.5);
  const simulated = isMetro && !!vehicle;
  const projected = projectTimes(times, live ? delay : 0, Math.ceil(Math.max(0, pos)), !official);
  // Para o rótulo, preferir o atraso calculado pela própria STCP
  const delayMin = official && rtArrival?.delay != null ? Math.round(rtArrival.delay) : Math.round((official ? delay : Math.max(delay, -60)) / 60);
  const finished = !vehicle && times.length > 0 && nowSec > times[times.length - 1] + 120;

  useMapOverlay(
    (set) => {
      if (!pattern) {
        set({ vehicles: { tripKeys: [key] } });
        return;
      }
      set({
        shapes: shapes ? [{ id: 'trip', coords: (shapes.get(pattern.shape) ?? []).map(([a, b]) => [b, a] as [number, number]), color: route?.color ?? '#E73324', width: 5 }] : [],
        stops: patternStops.flatMap((s, i) =>
          s ? [{ id: s.id, lat: s.lat, lon: s.lon, color: route?.color, faded: i < pos, big: s.id === originStop }] : [],
        ),
        vehicles: { tripKeys: [key] },
        follow: follow && vehicle ? key : null,
      });
    },
    [pattern, shapes, patternStops, route, Math.floor(pos), follow, !!vehicle, originStop],
  );

  // Enquadrar a viagem na primeira vez
  const framed = useRef(false);
  useEffect(() => {
    if (framed.current || !patternStops.length) return;
    framed.current = true;
    if (vehicle) useMapStore.getState().fly(vehicle.lat, vehicle.lon, 15);
    else useMapStore.getState().fit(patternStops.filter((s) => !!s).map((s) => [s!.lon, s!.lat]));
  }, [patternStops, vehicle]);

  // Manter a paragem actual visível na lista
  const listRef = useRef<HTMLOListElement>(null);
  const scrolledTo = useRef(-1);
  useEffect(() => {
    const target = originIdx >= 0 && pos < originIdx ? Math.max(0, Math.floor(pos)) : Math.max(0, Math.floor(pos));
    if (target === scrolledTo.current || !listRef.current) return;
    scrolledTo.current = target;
    listRef.current.children[Math.max(0, target - 1)]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [pos, originIdx]);

  const shareTrip = async () => {
    if (!pattern) return;
    const lineName = route?.short ?? pattern.route;
    const target = originIdx >= 0 ? originIdx : pattern.stops.length - 1;
    const when = clock(serviceSecondsToDate(serviceYmd, projected[target] ?? times[target]));
    const where = stops?.byId.get(pattern.stops[target])?.name ?? pattern.headsign;
    const text = `${route?.agency === 'metro' ? 'Metro' : 'Autocarro'} ${lineName} → ${pattern.headsign}: ${originIdx >= 0 ? 'passa em' : 'chega a'} ${where} às ${when}${live ? ' (tempo real)' : ''}.`;
    try {
      if (navigator.share) await navigator.share({ title: `${lineName} → ${pattern.headsign}`, text, url: window.location.href });
      else {
        await navigator.clipboard.writeText(`${text} ${window.location.href}`);
        toast({ title: 'Ligação copiada', body: text, tone: 'success' });
      }
    } catch {
      /* cancelado */
    }
  };

  if (!tt || !stops || !routes) return <SkeletonRows n={8} />;

  if (!row || !pattern)
    return (
      <div>
        <div className="px-3 pt-1">
          <BackButton />
        </div>
        <Empty icon={<AlertTriangle />} title="Viagem sem horário publicado">
          {vehicle ? 'O autocarro aparece no mapa, mas esta viagem não consta do horário GTFS atual.' : 'Não foi possível encontrar esta viagem.'}
        </Empty>
      </div>
    );

  return (
    <div className="pb-8">
      <header data-sheet-drag className="sticky top-0 z-10 bg-surface px-3 pt-1 pb-3">
        <div className="flex items-center gap-2">
          <BackButton />
          <LineBadge route={route} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-medium text-muted">Para</div>
            <h1 className="truncate text-[19px] leading-tight font-bold">{pattern.headsign}</h1>
          </div>
          <IconButton label="Partilhar esta viagem" onClick={shareTrip}>
            <Share2 size={20} className="text-muted" />
          </IconButton>
          {vehicle && (
            <IconButton
              label={follow ? 'Deixar de seguir o autocarro' : 'Seguir o autocarro no mapa'}
              aria-pressed={follow}
              className={clsx(follow && 'bg-accent-soft text-accent')}
              onClick={() => setFollow(!follow)}
            >
              <Crosshair size={21} />
            </IconButton>
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-1 text-[13px]">
          {live ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-live-soft px-2.5 py-1 font-semibold text-live">
              <LiveIcon size={11} /> Ao vivo
            </span>
          ) : (
            <span className="rounded-full bg-surface-2 px-2.5 py-1 font-semibold text-muted">
              {finished ? 'Viagem terminada' : simulated ? 'Em circulação · posição estimada' : 'Programado'}
            </span>
          )}
          {live && (
            <span className={clsx('rounded-full px-2.5 py-1 font-semibold', delayMin > 1 ? 'bg-red-500/10 text-late' : delayMin < -1 ? 'bg-amber-500/12 text-warn' : 'bg-surface-2 text-fg')}>
              {Math.abs(delayMin) <= 1 ? 'A horas' : delayMin > 0 ? `+${delayMin} min` : `${delayMin} min`}
            </span>
          )}
          {vehicle?.fleet && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-muted">
              <Bus size={13} /> {vehicle.fleet}
            </span>
          )}
          {vehicle?.speed != null && <span className="text-muted">{Math.round(vehicle.speed)} km/h</span>}
          {vehicle?.ts && <span className="text-faint">GPS {ago(vehicle.ts, now)}</span>}
        </div>
        {originStop && originIdx >= 0 && !finished && (live ? pos < originIdx : times[originIdx] > nowSec) && stops.byId.get(originStop) && (
          <div className="mt-3 pl-1">
            <AlertButton
              alert={{
                stopId: originStop,
                stopName: stops.byId.get(originStop)!.name,
                tripKey: key,
                routeId: pattern.route,
                short: route?.short ?? pattern.route,
                headsign: pattern.headsign,
                eta: serviceSecondsToDate(serviceYmd, projected[originIdx]).toISOString(),
                live: !isMetro,
              }}
            />
          </div>
        )}
      </header>

      <ol ref={listRef} className="relative px-4" aria-label="Paragens da viagem">
        {pattern.stops.map((sid, i) => {
          const s = stops.byId.get(sid);
          const past = live ? i < pos : times[i] < nowSec - 60;
          const isBusHere = live && pos >= i - 0.5 && pos < i + 0.5;
          const busBetween = live && pos > i && pos < i + 1 && !isBusHere;
          const t = serviceSecondsToDate(serviceYmd, projected[i]);
          const changed = live && !past && Math.abs(projected[i] - times[i]) >= 60;
          const isOrigin = sid === originStop;
          const color = route?.color ?? '#E73324';
          const last = i === pattern.stops.length - 1;
          return (
            <li key={`${sid}-${i}`} className={clsx('relative flex min-h-[52px] items-stretch gap-3 scroll-mt-28', past && 'opacity-45')}>
              <div className="relative flex w-6 shrink-0 justify-center">
                <div className="absolute top-0 bottom-0 w-[5px] rounded-full" style={{ background: color, top: i === 0 ? '50%' : 0, bottom: last ? '50%' : 0, opacity: past ? 0.5 : 1 }} />
                <div
                  className={clsx('relative z-[1] mt-[19px] rounded-full border-[3px] bg-surface', isOrigin ? 'h-[18px] w-[18px] -mt-[1px] translate-y-[16px]' : 'h-3.5 w-3.5')}
                  style={{ borderColor: color }}
                />
                {(isBusHere || busBetween) && (
                  <div
                    className="absolute z-[2] grid h-7 w-7 place-items-center rounded-full border-2 border-white text-white shadow-md"
                    style={{ background: color, top: busBetween ? 'calc(100% - 8px)' : 12 }}
                    aria-label="Posição atual do autocarro"
                  >
                    <Bus size={14} />
                  </div>
                )}
              </div>
              <Link to={`/stop/${encodeURIComponent(sid)}`} className="flex min-w-0 flex-1 items-center gap-2 border-b border-line py-2.5">
                <span className={clsx('min-w-0 flex-1 truncate text-[15px]', isOrigin ? 'font-bold' : 'font-medium')}>
                  {s?.name ?? sid}
                  {isOrigin && <span className="ml-2 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent">a sua paragem</span>}
                </span>
                <span className="flex shrink-0 flex-col items-end leading-tight">
                  <span className={clsx('tabular text-[15px] font-semibold', live && !past ? 'text-live' : '')}>{clock(t)}</span>
                  {changed && <span className="tabular text-[11px] text-faint line-through">{secToClock(times[i])}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="px-6 pt-4 text-center text-[12px] text-faint">
        Horas previstas = horário oficial + atraso atual. Valores indicativos.
      </p>
    </div>
  );
}
