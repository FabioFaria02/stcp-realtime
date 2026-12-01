import { BellRing, CheckCircle2, Info, X } from 'lucide-react';
import clsx from 'clsx';
import { useToasts } from '../stores/toasts';

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex flex-col items-center gap-2 px-3" aria-live="polite">
      {toasts.map((t) => {
        const Icon = t.tone === 'alert' ? BellRing : t.tone === 'success' ? CheckCircle2 : Info;
        return (
          <div
            key={t.id}
            role={t.tone === 'alert' ? 'alert' : 'status'}
            className={clsx(
              'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border px-4 py-3 shadow-card',
              t.tone === 'alert' ? 'border-transparent bg-accent text-white' : 'border-line bg-surface text-fg',
            )}
          >
            <Icon size={20} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold">{t.title}</div>
              {t.body && <div className={clsx('text-[13px]', t.tone === 'alert' ? 'text-white/85' : 'text-muted')}>{t.body}</div>}
            </div>
            <button aria-label="Fechar" onClick={() => dismiss(t.id)} className="-mr-1 grid h-7 w-7 place-items-center rounded-full opacity-80 hover:opacity-100">
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
