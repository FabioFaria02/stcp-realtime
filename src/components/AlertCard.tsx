import { Link } from 'react-router-dom';
import { TriangleAlert, ChevronRight, EyeOff, Eye, Route, MapPinOff, Ban, Clock, Sparkles, CheckCircle2 } from 'lucide-react';
import type { AlertWithMeta } from '../api/alerts';
import type { AlertCategory } from '../domain/alerts';
import { ALERT_CATEGORY_LABEL } from '../domain/alerts';
import { useRoutes } from '../data/static';
import { useAlertPrefs } from '../stores/alertPrefs';
import { toast } from '../stores/toasts';
import { LineBadge } from './ui/LineBadge';

const ICON: Record<AlertCategory, typeof TriangleAlert> = {
  percurso: Route,
  paragem: MapPinOff,
  suprimido: Ban,
  horario: Clock,
  novidade: Sparkles,
  normal: CheckCircle2,
  outro: TriangleAlert,
};

export function AlertCard({ a, compact, hidden }: { a: AlertWithMeta; compact?: boolean; hidden?: boolean }) {
  const { data: routes } = useRoutes();
  const { hide, unhide } = useAlertPrefs();
  const Icon = ICON[a.category] ?? TriangleAlert;
  const tone = a.category === 'normal' || a.category === 'novidade' ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' : a.category === 'suprimido' ? 'bg-red-500/12 text-red-600 dark:text-red-300' : 'bg-amber-500/15 text-amber-600 dark:text-amber-300';
  return (
    <div className="flex items-start gap-1 pr-1 transition hover:bg-surface-2">
      <Link to={`/alerts/${encodeURIComponent(a.id)}`} className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-4">
        <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${tone}`}>
          <Icon size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] leading-snug font-semibold">{a.title}</span>
          <span className="block text-[12px] text-muted">
            {[ALERT_CATEGORY_LABEL[a.category], a.date].filter(Boolean).join(' · ')}
          </span>
          {!compact && a.lines.length > 0 && (
            <span className="mt-1.5 flex flex-wrap gap-1">
              {a.lines.slice(0, 12).map((l) => (
                <LineBadge key={l} route={routes?.byShort.get(l)} short={l} size="sm" className="!h-5 !min-w-7 !rounded-md !text-[11px]" />
              ))}
              {a.lines.length > 12 && <span className="text-[11px] text-muted">+{a.lines.length - 12}</span>}
            </span>
          )}
        </span>
        <ChevronRight size={16} className="mt-2 shrink-0 text-faint" />
      </Link>
      <button
        aria-label={hidden ? 'Mostrar este aviso' : 'Ocultar este aviso'}
        title={hidden ? 'Mostrar' : 'Ocultar'}
        onClick={() => {
          if (hidden) unhide(a.id);
          else {
            hide(a.id);
            toast({ title: 'Aviso ocultado', body: 'Pode voltar a vê-lo em Avisos → Ocultados.' }, 3500);
          }
        }}
        className="mt-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-faint hover:bg-surface-3 hover:text-fg"
      >
        {hidden ? <Eye size={17} /> : <EyeOff size={17} />}
      </button>
    </div>
  );
}
