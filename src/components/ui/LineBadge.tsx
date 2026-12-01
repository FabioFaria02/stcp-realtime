import clsx from 'clsx';
import type { RouteRec } from '../../data/types';

export function LineBadge({ route, short, size = 'md', className }: { route?: RouteRec; short?: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const label = route?.short ?? short ?? '?';
  return (
    <span
      className={clsx(
        'tabular inline-flex shrink-0 items-center justify-center rounded-lg font-bold tracking-tight',
        route?.agency === 'metro' && '!rounded-full',
        size === 'sm' && 'h-6 min-w-9 px-1.5 text-[12px]',
        size === 'md' && 'h-8 min-w-12 px-2 text-[15px]',
        size === 'lg' && 'h-11 min-w-16 rounded-xl px-3 text-xl',
        className,
      )}
      style={{ background: route?.color ?? '#E73324', color: route?.text ?? '#fff' }}
    >
      {route?.agency === 'metro' && <span className="mr-0.5 text-[0.75em] opacity-80">M</span>}
      {label}
    </span>
  );
}
