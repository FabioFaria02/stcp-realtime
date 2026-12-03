import { useState } from 'react';
import { TriangleAlert, ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import type { AlertWithMeta } from '../api/alerts';
import { AlertCard } from './AlertCard';

/** Avisos compactos (uma linha), expansíveis — para páginas de paragem e de linha. */
export function AlertsStrip({ alerts }: { alerts: AlertWithMeta[] }) {
  const [open, setOpen] = useState(false);
  if (!alerts.length) return null;
  return (
    <div className="mx-3 my-2 overflow-hidden rounded-2xl border border-amber-500/30 bg-amber-500/[.05]">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left">
        <TriangleAlert size={17} className="shrink-0 text-amber-600 dark:text-amber-300" />
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">
          {alerts.length === 1 ? alerts[0].title : `${alerts.length} avisos · ${alerts[0].title}`}
        </span>
        <ChevronDown size={17} className={clsx('shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="divide-y divide-line border-t border-amber-500/20">
          {alerts.map((a) => (
            <AlertCard key={a.id} a={a} compact />
          ))}
        </div>
      )}
    </div>
  );
}
