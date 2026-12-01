import { useMemo } from 'react';
import { Popup } from 'react-map-gl/maplibre';
import { Link } from 'react-router-dom';
import { Bus, Gauge, Clock, X, ChevronRight, CalendarClock } from 'lucide-react';
import clsx from 'clsx';
import type { LiveVehicle } from '../../domain/simulate';
import { useRoutes, useStops, useTimetable } from '../../data/static';
import { useServiceDay } from '../../hooks/useServiceDay';
import { useNow } from '../../hooks/useNow';
import { tripKey } from '../../domain/tripKey';
import { estimateProgress } from '../../domain/eta';
import { ago, secToClock } from '../../domain/format';
import { LineBadge } from '../ui/LineBadge';

/** Cartão de informação ao tocar num veículo no mapa. */
export function VehiclePopup({ v, onClose }: { v: LiveVehicle; onClose: () => void }) {
  const { data: routes } = useRoutes();
  const { data: tt } = useTimetable();
  const { data: stops } = useStops();
  const day = useServiceDay();
  const now = useNow(5_000);
  const route = routes?.byId.get(v.route);
  const key = tripKey(v.tripId);

  const info = useMemo(() => {
    if (!tt || !stops || !day) return null;
    const row = tt.findTrip(key, day.today.services) ?? tt.findTrip(key, day.yesterday.services);
    if (!row) return null;
    const p = tt.pattern(row);
    const pts = p.stops.map((id) => stops.byId.get(id));
    if (pts.some((x) => !x)) return { headsign: p.headsign, next: null, delay: null, eta: null };
    const times = tt.times(row);
    const prog = estimateProgress(pts as { lat: number; lon: number }[], times, v, day.sec);
    const nextIdx = Math.min(p.stops.length - 1, Math.ceil(prog.pos + 0.05));
    return {
      headsign: p.headsign,
      next: stops.byId.get(p.stops[nextIdx])?.name ?? null,
      delay: v.simulated ? null : Math.round(Math.max(prog.delay, -60) / 60),
      eta: secToClock(times[nextIdx] + (v.simulated ? 0 : Math.max(prog.delay, -60))),
    };
  }, [tt, stops, day, key, v]);

  const headsign = info?.headsign ?? route?.dirs.find((d) => d.dir === v.dir)?.headsign ?? '';

  return (
    <Popup latitude={v.lat} longitude={v.lon} anchor="bottom" offset={18} closeButton={false} closeOnClick={false} maxWidth="300px" className="vehicle-popup">
      <div className="w-[260px] text-fg">
        <div className="flex items-center gap-2">
          <LineBadge route={route} short={v.route} />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-muted">{route?.agency === 'metro' ? 'Metro para' : 'Para'}</div>
            <div className="truncate text-[15px] leading-tight font-bold">{headsign}</div>
          </div>
          <button aria-label="Fechar" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-2">
            <X size={17} />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
          {v.simulated ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 font-medium text-muted">
              <CalendarClock size={12} /> Posição estimada pelo horário
            </span>
          ) : (
            <>
              {info?.delay != null && (
                <span
                  className={clsx(
                    'rounded-full px-2 py-0.5 font-semibold',
                    info.delay > 1 ? 'bg-red-500/10 text-late' : info.delay < -1 ? 'bg-amber-500/12 text-warn' : 'bg-live-soft text-live',
                  )}
                >
                  {Math.abs(info.delay) <= 1 ? 'A horas' : info.delay > 0 ? `+${info.delay} min` : `${info.delay} min`}
                </span>
              )}
              {v.fleet && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-muted">
                  <Bus size={12} /> {v.fleet}
                </span>
              )}
              {v.speed != null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-muted">
                  <Gauge size={12} /> {Math.round(v.speed)} km/h
                </span>
              )}
              {v.ts && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-muted">
                  <Clock size={12} /> {ago(v.ts, now)}
                </span>
              )}
            </>
          )}
        </div>
        {info?.next && (
          <p className="mt-2 text-[13px] text-muted">
            Próxima: <span className="font-semibold text-fg">{info.next}</span>
            {info.eta && <span className="tabular"> · {info.eta}</span>}
          </p>
        )}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <Link
            to={`/trip/${encodeURIComponent(key)}?tid=${encodeURIComponent(v.tripId)}`}
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-accent text-[13px] font-semibold text-white"
          >
            Seguir <ChevronRight size={15} />
          </Link>
          <Link to={`/line/${encodeURIComponent(v.route)}?dir=${v.dir}`} onClick={onClose} className="inline-flex h-9 items-center justify-center rounded-xl bg-surface-2 text-[13px] font-semibold">
            Ver linha
          </Link>
        </div>
      </div>
    </Popup>
  );
}
