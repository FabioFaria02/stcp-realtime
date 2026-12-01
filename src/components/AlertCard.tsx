import { Link } from 'react-router-dom';
import { TriangleAlert, ChevronRight } from 'lucide-react';
import type { ServiceAlert } from '../api/alerts';
import { useRoutes } from '../data/static';
import { LineBadge } from './ui/LineBadge';

export function AlertCard({ a, compact }: { a: ServiceAlert; compact?: boolean }) {
  const { data: routes } = useRoutes();
  return (
    <Link to={`/alerts/${encodeURIComponent(a.id)}`} className="flex items-start gap-3 px-4 py-3 transition hover:bg-surface-2">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
        <TriangleAlert size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] leading-snug font-semibold">{a.title}</span>
        {a.date && <span className="block text-[12px] text-muted">{a.date}</span>}
        {!compact && a.lines.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1">
            {a.lines.slice(0, 12).map((l) => (
              <LineBadge key={l} route={routes?.byShort.get(l)} short={l} size="sm" className="!h-5 !min-w-7 !rounded-md !text-[11px]" />
            ))}
            {a.lines.length > 12 && <span className="text-[11px] text-muted">+{a.lines.length - 12}</span>}
          </span>
        )}
      </span>
      <ChevronRight size={16} className="mt-2 text-faint" />
    </Link>
  );
}
