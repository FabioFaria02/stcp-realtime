import { useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import clsx from 'clsx';
import { ensureNotificationPermission, useAlerts, type ArrivalAlert } from '../stores/alerts';
import { toast } from '../stores/toasts';

const OPTIONS = [1, 3, 5, 10, 15];

/** Botão "Avisar-me" para uma chegada numa paragem. */
export function AlertButton({ alert }: { alert: Omit<ArrivalAlert, 'id' | 'createdAt' | 'minutesBefore'> }) {
  const { alerts, add, remove } = useAlerts();
  const existing = alerts.find((a) => a.stopId === alert.stopId && a.tripKey === alert.tripKey);
  const [open, setOpen] = useState(false);

  const choose = async (m: number) => {
    setOpen(false);
    const ok = await ensureNotificationPermission();
    add({ ...alert, minutesBefore: m });
    toast(
      {
        title: `Aviso ativado · ${m} min antes`,
        body: ok
          ? `${alert.short} em ${alert.stopName}. Mantenha a app aberta (pode ficar em segundo plano).`
          : 'Sem permissão para notificações: o aviso aparece dentro da app.',
        tone: 'success',
      },
      6000,
    );
  };

  return (
    <div className="relative" data-no-drag>
      <button
        onClick={() => (existing ? remove(existing.id) : setOpen(!open))}
        aria-label={existing ? 'Cancelar aviso de chegada' : 'Avisar-me quando estiver a chegar'}
        aria-expanded={open}
        className={clsx(
          'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition active:scale-95',
          existing ? 'bg-accent text-white' : 'bg-surface-2 text-fg',
        )}
      >
        {existing ? <BellRing size={15} /> : <Bell size={15} />}
        {existing ? `Aviso ${existing.minutesBefore} min antes` : 'Avisar-me'}
      </button>
      {open && (
        <div className="absolute top-11 left-0 z-20 w-56 rounded-2xl border border-line bg-surface p-2 shadow-card">
          <p className="px-2 pt-1 pb-2 text-[12px] text-muted">Avisar quando faltarem…</p>
          <div className="grid grid-cols-5 gap-1">
            {OPTIONS.map((m) => (
              <button key={m} onClick={() => choose(m)} className="h-10 rounded-xl bg-surface-2 text-[14px] font-semibold hover:bg-accent-soft hover:text-accent">
                {m}
              </button>
            ))}
          </div>
          <p className="px-2 pt-2 text-[11px] text-faint">minutos</p>
        </div>
      )}
    </div>
  );
}
