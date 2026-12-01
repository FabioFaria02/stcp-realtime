import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import clsx from 'clsx';
import type { StopRec } from '../data/types';
import { useStopDepartures } from '../hooks/useStopDepartures';
import { groupByLine } from '../domain/departures';
import { formatDistance } from '../domain/format';
import { useFavorites } from '../stores/favorites';
import { GroupedDepartureRow } from './DepartureRow';
import { Skeleton } from './ui/Bits';

export function towardsLabel(s: StopRec): string {
  return s.towards.length ? `sentido ${s.towards.slice(0, 2).join(' / ')}` : '';
}

export function StopCard({ stop, dist, now, maxGroups = 3 }: { stop: StopRec; dist?: number; now: number; maxGroups?: number }) {
  const { departures, loading, realtime } = useStopDepartures(stop.id, { horizonMin: 90 });
  const fav = useFavorites((s) => s.stops.includes(stop.id));
  const custom = useFavorites((s) => s.names[stop.id]);
  const toggle = useFavorites((s) => s.toggleStop);
  const groups = groupByLine(departures).slice(0, maxGroups);

  return (
    <article className="mx-3 mb-3 overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="flex items-start gap-2 px-4 pt-3.5 pb-1">
        <Link to={`/stop/${encodeURIComponent(stop.id)}`} className="min-w-0 flex-1">
          <h3 className="truncate text-[16px] font-bold">
            {stop.agency === 'metro' && <span className="mr-1.5 rounded-md bg-blue-900 px-1.5 py-0.5 align-[2px] text-[11px] font-bold text-white">METRO</span>}
            {custom ?? stop.name}
          </h3>
          <p className="truncate text-[12.5px] text-muted">
            {[dist != null ? formatDistance(dist) : null, custom ? stop.name : null, stop.agency === 'stcp' ? stop.id : null, towardsLabel(stop)].filter(Boolean).join(' · ')}
          </p>
        </Link>
        <button
          className="-mt-1 -mr-2 grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2"
          aria-label={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
          aria-pressed={fav}
          onClick={() => toggle(stop.id)}
        >
          <Star size={20} className={clsx(fav ? 'fill-amber-400 text-amber-400' : 'text-faint')} />
        </button>
      </div>
      {loading && !departures.length ? (
        <div className="space-y-2 px-4 pt-1 pb-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : groups.length ? (
        <div className="pb-1.5">
          {groups.map((g) => (
            <GroupedDepartureRow key={g.key} first={g.first} next={g.next} now={now} stopId={stop.id} />
          ))}
        </div>
      ) : (
        <p className="px-4 pb-3.5 text-sm text-muted">{realtime.isError ? 'Sem dados em tempo real.' : 'Sem partidas nas próximas horas.'}</p>
      )}
    </article>
  );
}
