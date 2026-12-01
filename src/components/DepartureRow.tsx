import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import type { Departure } from '../domain/departures';
import { clock, relativeLabel } from '../domain/format';
import { LineBadge } from './ui/LineBadge';
import { LiveIcon } from './ui/LiveIcon';
import { useSettings } from '../stores/settings';

export function tripHref(d: Departure, stopId?: string): string {
  const p = new URLSearchParams();
  if (d.tripId) p.set('tid', d.tripId);
  if (d.serviceYmd) p.set('day', d.serviceYmd);
  if (stopId) p.set('stop', stopId);
  return `/trip/${encodeURIComponent(d.tripKey)}?${p}`;
}

export function delayText(d: Departure): { text: string; tone: 'ok' | 'late' | 'early' | 'muted' } {
  if (!d.live) return { text: `${d.route?.agency === 'metro' ? 'Horário' : 'Programado'} · ${clock(d.time)}`, tone: 'muted' };
  if (d.delayMin == null || Math.abs(d.delayMin) < 1) return { text: `A horas · ${clock(d.time)}`, tone: 'ok' };
  if (d.delayMin > 0) return { text: `${d.delayMin} min atrasado · ${clock(d.time)}`, tone: 'late' };
  return { text: `${-d.delayMin} min adiantado · ${clock(d.time)}`, tone: 'early' };
}

export function TimeBlock({ d, now, compact }: { d: Departure; now: number; compact?: boolean }) {
  const fmt = useSettings((s) => s.timeFormat);
  const rel = fmt === 'clock' ? { value: clock(d.time), unit: '' } : relativeLabel(d.time, now);
  return (
    <div className={clsx('flex shrink-0 flex-col items-end leading-none', d.live ? 'text-live' : 'text-fg')}>
      <div className="flex items-start gap-0.5">
        <span className={clsx('tabular font-bold tracking-tight', compact ? 'text-xl' : 'text-[26px]')}>{rel.value}</span>
        {d.live && <LiveIcon size={compact ? 10 : 12} className="mt-0.5" />}
      </div>
      {rel.unit && <span className={clsx('mt-0.5 text-[11px] font-medium', d.live ? 'text-live/80' : 'text-muted')}>{rel.unit}</span>}
    </div>
  );
}

export function DepartureRow({ d, now, stopId }: { d: Departure; now: number; stopId?: string }) {
  const sub = delayText(d);
  return (
    <Link
      to={tripHref(d, stopId)}
      className="flex min-h-[64px] items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2 active:bg-surface-2"
    >
      <LineBadge route={d.route} short={d.short} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">{d.headsign}</div>
        <div
          className={clsx(
            'truncate text-[13px]',
            sub.tone === 'ok' && 'text-live',
            sub.tone === 'late' && 'text-late',
            sub.tone === 'early' && 'text-warn',
            sub.tone === 'muted' && 'text-muted',
          )}
        >
          {sub.text}
        </div>
      </div>
      <TimeBlock d={d} now={now} />
    </Link>
  );
}

/** Linha agrupada: uma linha+destino com as próximas partidas (vista compacta). */
export function GroupedDepartureRow({ first, next, now, stopId }: { first: Departure; next: Departure[]; now: number; stopId?: string }) {
  return (
    <Link to={tripHref(first, stopId)} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2 active:bg-surface-2">
      <LineBadge route={first.route} short={first.short} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-medium">{first.headsign}</div>
        {next.length > 0 && (
          <div className="tabular truncate text-[12px] text-muted">
            depois{' '}
            {next
              .map((n) => {
                const r = relativeLabel(n.time, now);
                return r.unit ? `${r.value} min` : r.value === 'Agora' ? 'agora' : r.value;
              })
              .join(' · ')}
          </div>
        )}
      </div>
      <TimeBlock d={first} now={now} compact />
      <ChevronRight size={16} className="-mr-1 text-faint" />
    </Link>
  );
}
